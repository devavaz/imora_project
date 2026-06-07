import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase/admin";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { gradeWithGemini } from "@/lib/grade";

export const dynamic = "force-dynamic";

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

  // Grading is an LLM call — keep it modestly rate-limited.
  const limited = checkRateLimit(callerKey(request, user.uid), {
    scope: "grade.post",
    limit: 20,
    windowMs: 5 * 60_000,
  });
  if (limited) return limited;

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

    const grade = await gradeWithGemini({
      module,
      taskType: typeof taskType === "string" ? taskType : undefined,
      prompt: typeof prompt === "string" ? prompt.slice(0, 4000) : undefined,
      text: text.slice(0, 8000),
    });

    return NextResponse.json({ grade });
  } catch (error) {
    const msg = (error as Error).message;
    // Missing key → 503 so the UI can show a clear "not configured" state.
    const status = msg.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
