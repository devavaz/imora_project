import { NextResponse } from "next/server";
import { FieldValue } from "@/lib/db";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { isFirestoreQuotaError, isFirestoreTransientError } from "@/lib/firestore-errors";
import {
  GRADE_DURABLE_TTL_MS,
  gradeCacheKey,
  gradeInputFromBody,
  isValidGradeResult,
} from "@/lib/grade-cache";
import { assertGradeQuota, incrementGradeQuota } from "@/lib/grade-quota-server";
import { type GradeModule } from "@/lib/grade-quota";
import { gradeWithGemini, type GradeResult } from "@/lib/grade";
import { gradeMock, gradeMockEnabled } from "@/lib/grade-mock";
import { flagGrammarNodes } from "@/lib/grammar/flag-server";
import { runAfterResponse } from "@/lib/after-response";
import { recordGradedBand } from "@/lib/grade-band-receipt";
import { getUserIsPro } from "@/lib/pro/session";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import {
  apiBadRequest,
  apiError,
  apiUnauthorized,
  apiUnavailable,
} from "@/lib/api-error";

export const dynamic = "force-dynamic";

// Per-instance memory cache (fast path; lost on cold start — durable layer below).
const MEM_TTL_MS = 6 * 60 * 60 * 1000;
const MEM_MAX = 400;
const memCache = new Map<string, { grade: GradeResult; at: number }>();

function memGet(key: string): GradeResult | null {
  const hit = memCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > MEM_TTL_MS) {
    memCache.delete(key);
    return null;
  }
  return hit.grade;
}

function memSet(key: string, grade: GradeResult) {
  if (memCache.size >= MEM_MAX) {
    const oldest = memCache.keys().next().value;
    if (oldest) memCache.delete(oldest);
  }
  memCache.set(key, { grade, at: Date.now() });
}

async function durableGet(key: string): Promise<GradeResult | null> {
  try {
    const snap = await db.collection("grade_cache").doc(key).get();
    if (!snap.exists) return null;
    const d = snap.data() as { grade?: unknown; expiresAt?: number };
    if (typeof d.expiresAt === "number" && d.expiresAt < Date.now()) return null;
    if (!isValidGradeResult(d.grade)) return null;
    return d.grade;
  } catch (e) {
    if (isFirestoreQuotaError(e) || isFirestoreTransientError(e)) return null;
    console.warn("[grade] durableGet failed", e instanceof Error ? e.message : e);
    return null;
  }
}

async function durableSet(key: string, grade: GradeResult): Promise<void> {
  try {
    await db
      .collection("grade_cache")
      .doc(key)
      .set({
        grade,
        createdAt: Date.now(),
        expiresAt: Date.now() + GRADE_DURABLE_TTL_MS,
        updatedAt: FieldValue.serverTimestamp(),
      });
  } catch (e) {
    // Cache write is best-effort — never fail the grade response.
    if (!isFirestoreQuotaError(e)) {
      console.warn("[grade] durableSet failed", e instanceof Error ? e.message : e);
    }
  }
}

// POST /api/grade — Writing / Speaking via Gemini (cached + daily budget).
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  try {
    const body = await request.json();
    const moduleRaw = (body as { module?: string; text?: string }).module;

    if (moduleRaw !== "writing" && moduleRaw !== "speaking") {
      return apiBadRequest("Invalid module");
    }
    // Not `module`: assigning that name shadows the CommonJS binding webpack
    // wraps every module in (@next/next/no-assign-module-variable).
    const gradeModule: GradeModule = moduleRaw;
    if (typeof body.text !== "string" || body.text.trim().length < 20) {
      return NextResponse.json(
        { error: "Please provide a response of at least 20 characters." },
        { status: 400 },
      );
    }

    const input = gradeInputFromBody({
      module: gradeModule,
      taskType: body.taskType,
      prompt: body.prompt,
      text: body.text.trim(),
    });

    // 0) The AI is switched off (`GRADE_MOCK`). Answer with the stand-in
    //    examiner and stop here — before the caches, the quota and the
    //    grammar deck. A mock grade is a shape for the report to draw, not a
    //    result: cached, it would be served to the real grader's next caller
    //    under this essay's hash, and counted, it would bill a call nobody
    //    made. `mock: true` rides along so the panel can say so.
    if (gradeMockEnabled()) {
      const grade = gradeMock(input);
      // No receipt either. A receipt is what entitles a practice session to
      // claim a band, and a sample band is not a measurement of anything — the
      // clients skip the session write on this path for the same reason.
      return NextResponse.json({
        grade,
        cached: false,
        mock: true,
        remaining: -1,
        module: gradeModule,
      });
    }

    const key = gradeCacheKey(input);

    // 1) Memory cache — free, same instance
    const mem = memGet(key);
    if (mem) {
      // A cache hit still entitles this reader to submit — see
      // `lib/grade-band-receipt.ts`. Every path that hands back a band leaves
      // the receipt, or a legitimate resubmission silently loses its XP.
      runAfterResponse("grade band receipt", () =>
        recordGradedBand(user.uid, gradeModule, mem.band),
      );
      return NextResponse.json({ grade: mem, cached: true, source: "memory" });
    }

    // 2) Durable cache — 1 cheap Firestore read, saves a full Gemini call
    const durable = await durableGet(key);
    if (durable) {
      memSet(key, durable);
      runAfterResponse("grade band receipt", () =>
        recordGradedBand(user.uid, gradeModule, durable.band),
      );
      return NextResponse.json({ grade: durable, cached: true, source: "durable" });
    }

    const isPro = await getUserIsPro(user.uid);

    // 3) Burst rate limit (per 5 min) — Pro gets more headroom
    const limited = await checkRateLimit(callerKey(request, user.uid), {
      scope: "grade.post",
      limit: isPro ? 20 : 6,
      windowMs: 5 * 60_000,
      // Shared, and not redundant with the quota below it. `assertGradeQuota`
      // reads without locking and `incrementGradeQuota` only runs *after*
      // Gemini answers, so concurrent submits can all pass the check against
      // the same stale count. This burst limit is what bounds that window, and
      // per-instance it would widen with every extra instance.
      shared: true,
    });
    if (limited) return limited;

    // 4) Billable budget per module (Free 50/month, Pro 6/day) — check only,
    //    count after a successful Gemini call.
    const quota = await assertGradeQuota(user.uid, isPro, gradeModule);
    if (!quota.ok) return quota.response;

    // 5) Gemini (the expensive part)
    const grade = await gradeWithGemini(input);
    memSet(key, grade);
    runAfterResponse("grade band receipt", () =>
      recordGradedBand(user.uid, gradeModule, grade.band),
    );
    // Anchored, not a bare `void`: this write is what stops the next identical
    // essay paying Gemini all over again, and an unanchored one raced the
    // function freeze — the cache miss it caused is invisible except on the bill.
    runAfterResponse("grade cache write", () => durableSet(key, grade));
    // Seed the grammar review deck with what the examiner actually saw. Fresh
    // grades only: a cache hit means this reader already had the essay graded
    // and was flagged then. Fire-and-forget — the grade must not wait on it,
    // and `flagGrammarNodes` swallows its own failures.
    if (grade.grammarTags?.length) {
      runAfterResponse("grammar node flagging", () =>
        flagGrammarNodes(user.uid, grade.grammarTags!),
      );
    }
    const used = await incrementGradeQuota(user.uid, gradeModule, quota.period);
    const remaining = used < 0 ? -1 : Math.max(0, quota.limit - used);

    return NextResponse.json({
      grade,
      cached: false,
      remaining,
      // `remainingToday` kept for older clients (now the period's remaining).
      remainingToday: remaining,
      period: quota.period,
      module: gradeModule,
    });
  } catch (error) {
    const msg = (error as Error).message ?? "";
    if (msg.includes("not configured")) {
      return apiUnavailable("Grading is not configured");
    }
    return apiError(error, "Could not grade response");
  }
}
