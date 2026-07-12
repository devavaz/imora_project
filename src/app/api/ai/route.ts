import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

export const dynamic = "force-dynamic";

const SYSTEM_PROMPT = `You are Get9 AI, a friendly, encouraging, and highly certified IELTS tutor.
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

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();

  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "ai.chat",
    limit: 30,
    windowMs: 1 * 60_000,
  });
  if (limited) return limited;

  try {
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

    return NextResponse.json({ text });
  } catch (error) {
    return apiError(error, "AI request failed");
  }
}
