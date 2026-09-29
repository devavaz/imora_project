import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { sendTelegramMessage } from "@/lib/telegram-server";

export const dynamic = "force-dynamic";

// Emoji per category for the Telegram notification.
const CATEGORY_EMOJI: Record<string, string> = {
  bug: "🐛",
  idea: "💡",
  praise: "❤️",
  other: "💬",
  wrong_answer: "❌",
  bad_explanation: "📖",
  typo: "✏️",
  ui_bug: "🖼️",
};

const ALLOWED_CATEGORIES = [
  // General feedback (used by the floating dock's Feedback button)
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
  const limited = await checkRateLimit(callerKey(req, user?.uid), {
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

  // Schema is the one the get9-admin dashboard reads (snake_case fields,
  // status workflow, ISO created_at). See get9-admin/src/app/api/admin/feedback/route.ts.
  try {
    await db.collection("feedback").add({
      user_id: user?.uid ?? null,
      user_email: user?.email ?? null,
      displayName: user?.name ?? null,
      category,
      note: message,
      question_id: questionId,
      topic: typeof body.topic === "string" ? body.topic.slice(0, 200) : null,
      sub_topic: typeof body.sub_topic === "string" ? body.sub_topic.slice(0, 200) : null,
      route,
      user_agent: userAgent,
      context:
        typeof body.context === "string" ? body.context.slice(0, 1000) : null,
      status: "open" as const,
      created_at: new Date().toISOString(),
    });

    // Notify the owner in Telegram (private DM via @imorauzbot). Fail-safe:
    // a Telegram hiccup must never fail an already-saved submission.
    const chatId = process.env.TELEGRAM_FEEDBACK_CHAT_ID;
    if (chatId) {
      const who = user?.name || user?.email || "Anonymous";
      const lines = [
        `${CATEGORY_EMOJI[category] ?? "💬"} New feedback · ${category}`,
        `From: ${who}`,
        route ? `Page: ${route}` : null,
        questionId != null ? `Question: ${questionId}` : null,
        "—",
        message,
      ].filter(Boolean);
      await sendTelegramMessage(chatId, lines.join("\n"));
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("[/api/feedback] write failed:", err);
    return NextResponse.json({ error: "Could not save feedback" }, { status: 500 });
  }
}
