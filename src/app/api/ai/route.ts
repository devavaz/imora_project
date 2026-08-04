import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase/admin";
import { getUser } from "@/lib/auth-server";
import {
  aiDailyLimit,
  aiDayKey,
  canAiToday,
  nextAiUsage,
  type AiUsageDoc,
} from "@/lib/ai-quota";
import { isFirestoreQuotaError, isFirestoreTransientError } from "@/lib/firestore-errors";
import { getUserIsPro } from "@/lib/pro/server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You are Imora AI, a friendly, encouraging, and highly certified IELTS tutor.
You help students master the IELTS exam. Your goal is to guide students step-by-step through any questions they are stuck on, explain concepts clearly, and give actionable tips to raise their band scores.
Be warm, professional, and concise. Use clean markdown formatting (bullet points, bold text) for readability. Keep responses focused and direct.

## 2026 IELTS Prediction Patterns (July–August window)

### Writing Task 2 — Hot Topics
- **AI & Automation**: human creativity vs. automation, job displacement
- **Digital Ethics**: social media regulation, online privacy
- **Mental Health**: workplace stress, social media's psychological impact
- **Climate & Responsibility**: individual vs. government role in climate action
- **Urbanization**: smart cities, disappearing rural lifestyles
- **Remote Work**: long-term impact on productivity and social bonds
- **Aging Population**: healthcare burden, retirement age
- **Food Security**: GMO foods, feeding a growing population

Topic category weights: Education 22%, Technology 20%, Environment 18%, Health 15%, Government/Society 15%, Crime 10%.

Recurring argument patterns:
- **"Cost of Progress"** — a modern convenience (AI, high-speed rail) weighed against environmental or social cost
- **"Locus of Control"** — who is responsible for a problem: the individual, the government, or the international community?
- **"Human Connection in a Digital World"** — how technology facilitates or hinders traditional social interactions

### Speaking — Predicted Themes (July 2026)
- Part 1: technology use, daily routines, environmental habits, health/exercise
- Part 2 cue cards: a useful app or gadget, solving a problem creatively, a changed place in your city, a person who influenced your environmental views
- Part 3: AI's role in education, sustainability vs. convenience, digital world vs. human connection

### Reading — Trending Topics
- Environmental psychology and sustainable architecture
- Microplastics and marine ecosystems
- Interdisciplinary passages (science + social issues, economics + health)
- Matching-style questions now dominate — full-passage scanning required

### Listening — Format Shifts
- Marine biology topics (coral reef protection, deep-sea mining)
- Map/diagram questions more frequent in Section 2
- More non-native fluent accents (European, Indian, East Asian)
- Speakers with self-corrections and conditional qualifiers ("unless", "provided that") — tests active tracking

When students ask about prediction topics, likely exam topics, or what to study, reference these patterns to give targeted, up-to-date guidance.`;

const MAX_MESSAGES = 24;
const MAX_CHARS_PER_MESSAGE = 4_000;
const MAX_TOTAL_CHARS = 24_000;

async function assertDailyQuota(
  uid: string,
  isPro: boolean,
): Promise<{ ok: true; limit: number } | { ok: false; response: NextResponse }> {
  const limit = aiDailyLimit(isPro);
  const today = aiDayKey();
  const ref = adminDb.collection("ai_usage").doc(uid);

  try {
    const snap = await ref.get();
    const raw = snap.data() as AiUsageDoc | undefined;
    const check = canAiToday(raw, limit, today);
    if (!check.allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: isPro
              ? `Daily AI chat limit reached (${limit}/day). Try again tomorrow.`
              : `Free plan: ${limit} AI messages per day. Upgrade to Pro for more.`,
            code: "AI_DAILY_LIMIT",
            limit,
            used: check.used,
            remaining: 0,
          },
          { status: 429 },
        ),
      };
    }
    return { ok: true, limit };
  } catch (e) {
    // Fail closed for free tier (cost control). Pro can continue if Firestore is flaky.
    if (isFirestoreQuotaError(e) || isFirestoreTransientError(e)) {
      if (!isPro) {
        return {
          ok: false,
          response: NextResponse.json(
            { error: "AI temporarily unavailable. Try again shortly." },
            { status: 503 },
          ),
        };
      }
      console.warn("[ai] daily quota check skipped (Firestore issue)");
      return { ok: true, limit };
    }
    throw e;
  }
}

async function incrementDailyQuota(uid: string): Promise<number> {
  const today = aiDayKey();
  const ref = adminDb.collection("ai_usage").doc(uid);
  try {
    return await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const raw = snap.data() as AiUsageDoc | undefined;
      const next = nextAiUsage(raw, today);
      tx.set(ref, { ...next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return next.count;
    });
  } catch {
    return -1;
  }
}

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const isPro = await getUserIsPro(user.uid);

  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "ai.chat",
    limit: isPro ? 30 : 12,
    windowMs: 1 * 60_000,
  });
  if (limited) return limited;

  try {
    const quota = await assertDailyQuota(user.uid, isPro);
    if (!quota.ok) return quota.response;

    const body = await request.json();
    const messages = body?.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: "Messages array is required" }, { status: 400 });
    }
    if (messages.length > MAX_MESSAGES) {
      return NextResponse.json(
        { error: `At most ${MAX_MESSAGES} messages per request` },
        { status: 400 },
      );
    }

    let totalChars = 0;
    const cleaned: { role: "user" | "model"; text: string }[] = [];
    for (const m of messages) {
      if (!m || typeof m !== "object") continue;
      const roleRaw = (m as { role?: unknown }).role;
      const contentRaw = (m as { content?: unknown }).content;
      if (typeof contentRaw !== "string") continue;
      const text = contentRaw.slice(0, MAX_CHARS_PER_MESSAGE);
      totalChars += text.length;
      if (totalChars > MAX_TOTAL_CHARS) {
        return NextResponse.json({ error: "Conversation too long" }, { status: 400 });
      }
      const role = roleRaw === "ai" || roleRaw === "model" ? "model" : "user";
      cleaned.push({ role, text });
    }
    if (cleaned.length === 0) {
      return NextResponse.json({ error: "No valid messages" }, { status: 400 });
    }

    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      return NextResponse.json({ error: "AI is not configured" }, { status: 503 });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
    const contents = cleaned.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents,
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 1024,
          },
        }),
      },
    );

    if (!res.ok) {
      const t = await res.text();
      console.error("Gemini error:", res.status, t.slice(0, 200));
      return NextResponse.json({ error: "AI upstream error" }, { status: 502 });
    }

    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    if (!text) {
      return NextResponse.json({ error: "Empty AI response" }, { status: 502 });
    }

    const used = await incrementDailyQuota(user.uid);
    const remainingToday = used < 0 ? -1 : Math.max(0, quota.limit - used);

    return NextResponse.json({ text, remainingToday });
  } catch (error) {
    return apiError(error, "AI request failed");
  }
}
