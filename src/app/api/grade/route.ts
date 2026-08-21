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
import {
  canGradeInPeriod,
  gradePeriodForTier,
  gradePeriodKey,
  gradeTierLimit,
  nextGradeUsageIn,
  type GradeModule,
  type GradePeriod,
  type GradeUsageDoc,
} from "@/lib/grade-quota";
import { gradeWithGemini, type GradeResult } from "@/lib/grade";
import { getUserIsPro } from "@/lib/pro/server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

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

async function assertGradeQuota(
  uid: string,
  isPro: boolean,
  module: GradeModule,
): Promise<
  | { ok: true; limit: number; period: GradePeriod }
  | { ok: false; response: NextResponse }
> {
  const period = gradePeriodForTier(isPro);
  const limit = gradeTierLimit(isPro);
  const label = module === "speaking" ? "speaking" : "writing";
  const window = period === "day" ? "day" : "month";
  const when = period === "day" ? "tomorrow" : "next month";

  if (limit <= 0) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `AI ${label} grading is currently unavailable.`,
          code: "GRADE_LIMIT",
          module,
          period,
          limit: 0,
          used: 0,
          remaining: 0,
        },
        { status: 429 },
      ),
    };
  }

  const key = gradePeriodKey(period);
  const ref = db.collection("grade_usage").doc(uid);

  try {
    const snap = await ref.get();
    const raw = snap.data() as GradeUsageDoc | undefined;
    const check = canGradeInPeriod(raw, limit, period, key, module);
    if (!check.allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: `AI ${label} grade limit reached (${limit}/${window}). Try again ${when}.`,
            code: "GRADE_LIMIT",
            module,
            period,
            limit,
            used: check.used,
            remaining: 0,
          },
          { status: 429 },
        ),
      };
    }
    return { ok: true, limit, period };
  } catch (e) {
    if (isFirestoreQuotaError(e) || isFirestoreTransientError(e)) {
      console.warn("[grade] quota check failed closed (store issue)");
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Grading is temporarily unavailable. Try again in a moment." },
          { status: 503 },
        ),
      };
    }
    throw e;
  }
}

/** Count a successful Gemini call against the module's budget for its period. */
async function incrementGradeQuota(
  uid: string,
  module: GradeModule,
  period: GradePeriod,
): Promise<number> {
  const key = gradePeriodKey(period);
  const ref = db.collection("grade_usage").doc(uid);
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const raw = snap.data() as GradeUsageDoc | undefined;
      const next = nextGradeUsageIn(raw, period, key, module);
      tx.set(ref, { ...next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      if (period === "day") {
        return module === "speaking" ? (next.speaking ?? 0) : (next.writing ?? 0);
      }
      return module === "speaking" ? (next.speakingMonth ?? 0) : (next.writingMonth ?? 0);
    });
  } catch {
    return -1;
  }
}

// POST /api/grade — Writing / Speaking via Gemini (cached + daily budget).
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const moduleRaw = (body as { module?: string; text?: string }).module;

    if (moduleRaw !== "writing" && moduleRaw !== "speaking") {
      return NextResponse.json({ error: "Invalid module" }, { status: 400 });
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

    const key = gradeCacheKey(input);

    // 1) Memory cache — free, same instance
    const mem = memGet(key);
    if (mem) {
      return NextResponse.json({ grade: mem, cached: true, source: "memory" });
    }

    // 2) Durable cache — 1 cheap Firestore read, saves a full Gemini call
    const durable = await durableGet(key);
    if (durable) {
      memSet(key, durable);
      return NextResponse.json({ grade: durable, cached: true, source: "durable" });
    }

    const isPro = await getUserIsPro(user.uid);

    // 3) Burst rate limit (per 5 min) — Pro gets more headroom
    const limited = await checkRateLimit(callerKey(request, user.uid), {
      scope: "grade.post",
      limit: isPro ? 20 : 6,
      windowMs: 5 * 60_000,
    });
    if (limited) return limited;

    // 4) Billable budget per module (Free 50/month, Pro 6/day) — check only,
    //    count after a successful Gemini call.
    const quota = await assertGradeQuota(user.uid, isPro, gradeModule);
    if (!quota.ok) return quota.response;

    // 5) Gemini (the expensive part)
    const grade = await gradeWithGemini(input);
    memSet(key, grade);
    void durableSet(key, grade);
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
      return NextResponse.json({ error: "Grading is not configured" }, { status: 503 });
    }
    console.error("[grade] failed:", error);
    return NextResponse.json({ error: "Could not grade response" }, { status: 500 });
  }
}
