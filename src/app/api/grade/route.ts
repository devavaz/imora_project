import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHash } from "crypto";
import { adminAuth } from "@/lib/firebase/admin";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { gradeWithGemini, type GradeResult } from "@/lib/grade";

export const dynamic = "force-dynamic";

// In-memory result cache: the same response text graded twice (double-click,
// retry after a UI error, re-submit of an unchanged essay) must not bill a
// second Gemini call. Keyed by content hash, capped + TTL'd; per-instance.
const GRADE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const GRADE_CACHE_MAX = 500;
const gradeCache = new Map<string, { grade: GradeResult; at: number }>();

function cacheGet(key: string): GradeResult | null {
  const hit = gradeCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > GRADE_CACHE_TTL_MS) {
    gradeCache.delete(key);
    return null;
  }
  return hit.grade;
}

function cacheSet(key: string, grade: GradeResult) {
  if (gradeCache.size >= GRADE_CACHE_MAX) {
    const oldest = gradeCache.keys().next().value;
    if (oldest) gradeCache.delete(oldest);
  }
  gradeCache.set(key, { grade, at: Date.now() });
}

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    return await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }
}

// POST /api/grade — grade a Writing/Speaking response with Gemini.
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { module, taskType, prompt, text } = await request.json();

    if (module !== "writing" && module !== "speaking") {
      return NextResponse.json({ error: "Invalid module" }, { status: 400 });
    }
    if (typeof text !== "string" || text.trim().length < 20) {
      return NextResponse.json(
        { error: "Please provide a response of at least 20 characters." },
        { status: 400 },
      );
    }

    const input = {
      module: module as "writing" | "speaking",
      taskType: typeof taskType === "string" ? taskType : undefined,
      prompt: typeof prompt === "string" ? prompt.slice(0, 4000) : undefined,
      text: text.slice(0, 8000),
    };

    // Serve identical re-grades from cache before they touch the rate limit
    // or the Gemini bill.
    const key = createHash("sha256")
      .update(`${input.module}|${input.taskType ?? ""}|${input.prompt ?? ""}|${input.text}`)
      .digest("hex");
    const cached = cacheGet(key);
    if (cached) return NextResponse.json({ grade: cached, cached: true });

    // Grading is an LLM call — keep it modestly rate-limited.
    const limited = checkRateLimit(callerKey(request, user.uid), {
      scope: "grade.post",
      limit: 20,
      windowMs: 5 * 60_000,
    });
    if (limited) return limited;

    const grade = await gradeWithGemini(input);
    cacheSet(key, grade);

    return NextResponse.json({ grade });
  } catch (error) {
    const msg = (error as Error).message;
    // Missing key → 503 so the UI can show a clear "not configured" state.
    const status = msg.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
