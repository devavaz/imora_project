import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = [
  // General feedback (used by the floating FeedbackButton)
  "bug",
  "idea",
  "praise",
  "other",
  // Question-specific (used by the practice "Flag for review" path)
  "wrong_answer",
  "bad_explanation",
  "typo",
  "ui_bug",
] as const;
type FeedbackCategory = (typeof ALLOWED_CATEGORIES)[number];

interface FeedbackBody {
  category?: FeedbackCategory;
  message?: string;
  url?: string;
  question_id?: number | string | null;
  topic?: string | null;
  sub_topic?: string | null;
  context?: string | null;
}

const MAX_LEN = 2000;

export async function POST(req: Request) {
  const user = await getUser();

  // 5 submissions per 10 minutes per user (or per IP if anonymous).
  const limited = checkRateLimit(callerKey(req, user?.uid), {
    scope: "feedback",
    limit: 5,
    windowMs: 10 * 60_000,
  });
  if (limited) return limited;

  let body: FeedbackBody;
  try {
    body = (await req.json()) as FeedbackBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const message = (body.message ?? "").toString().trim();
  if (!message) {
    return NextResponse.json({ error: "Message required" }, { status: 400 });
  }
  if (message.length > MAX_LEN) {
    return NextResponse.json(
      { error: `Message too long (max ${MAX_LEN} chars)` },
      { status: 400 },
    );
  }

  const category: FeedbackCategory = (ALLOWED_CATEGORIES as readonly string[]).includes(
    body.category ?? "",
  )
    ? (body.category as FeedbackCategory)
    : "other";

  const route = typeof body.url === "string" ? body.url.slice(0, 500) : null;
  const userAgent = req.headers.get("user-agent")?.slice(0, 300) ?? null;

  // Coerce question_id to a number when possible (admin reader expects number | null).
  const rawQid = body.question_id;
  const questionId =
    typeof rawQid === "number" && Number.isFinite(rawQid)
      ? rawQid
      : typeof rawQid === "string" && /^\d+$/.test(rawQid)
        ? Number(rawQid)
        : null;

  // Schema is the one the imora-admin dashboard reads (snake_case fields,
  // status workflow, ISO created_at). See imora-admin/src/app/api/admin/feedback/route.ts.
  try {
    await adminDb.collection("feedback").add({
      user_id: user?.uid ?? null,
      user_email: user?.email ?? null,
      displayName: user?.name ?? null,
      category,
      note: message,
      question_id: questionId,
      topic: typeof body.topic === "string" ? body.topic : null,
      sub_topic: typeof body.sub_topic === "string" ? body.sub_topic : null,
      route,
      user_agent: userAgent,
      context:
        typeof body.context === "string" ? body.context.slice(0, 1000) : null,
      status: "open" as const,
      created_at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("[/api/feedback] write failed:", err);
    return NextResponse.json({ error: "Could not save feedback" }, { status: 500 });
  }
}
