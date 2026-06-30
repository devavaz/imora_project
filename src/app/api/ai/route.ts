import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { adminAuth } from "@/lib/firebase/admin";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";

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

const SYSTEM_PROMPT = `You are Get9 AI, a friendly, encouraging, and highly certified IELTS tutor.
You help students master the IELTS exam. Your goal is to guide students step-by-step through any questions they are stuck on, explain concepts clearly, and give actionable tips to raise their band scores.
Be warm, professional, and concise. Use clean markdown formatting (bullet points, bold text) for readability. Keep responses focused and direct.`;

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Moderate rate limit for chat calls.
  const limited = checkRateLimit(callerKey(request, user.uid), {
    scope: "ai.chat",
    limit: 30,
    windowMs: 1 * 60_000,
  });
  if (limited) return limited;

  try {
    const { messages } = await request.json();
    if (!Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: "Messages array is required" }, { status: 400 });
    }

    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error("GEMINI_API_KEY not configured");

    const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";

    // Map the messages to Gemini contents format.
    // React state: { role: 'user' | 'ai', content: string }
    // Gemini: { role: 'user' | 'model', parts: [{ text: string }] }
    const contents = messages.map((m: { role: string; content: string }) => ({
      role: m.role === "ai" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
      throw new Error(`Gemini ${res.status}: ${t.slice(0, 200)}`);
    }

    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

    if (!text) {
      throw new Error("Gemini returned an empty response.");
    }

    return NextResponse.json({ text });
  } catch (error) {
    const msg = (error as Error).message;
    const status = msg.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
