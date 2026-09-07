/**
 * One-off: exercise gradeWithGemini for speaking with local GEMINI_API_KEY.
 * Usage: node scripts/archive/debug/test-speaking-grade.mjs
 */
import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function loadEnv(path) {
  try {
    const text = readFileSync(path, "utf8");
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i < 0) continue;
      const k = t.slice(0, i).trim();
      let v = t.slice(i + 1).trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      ) {
        v = v.slice(1, -1);
      }
      if (process.env[k] === undefined || process.env[k] === "") {
        process.env[k] = v;
      }
    }
  } catch {
    // missing file ok
  }
}

loadEnv(resolve(root, ".env"));
loadEnv(resolve(root, ".env.local"));

const key = process.env.GEMINI_API_KEY;
const model =
  process.env.GEMINI_GRADE_MODEL ||
  process.env.GEMINI_MODEL ||
  "gemini-2.5-flash-lite";

if (!key) {
  console.error("✗ GEMINI_API_KEY not set in .env or .env.local");
  process.exit(1);
}

console.log("model:", model);
console.log("key: set (len=%d)", key.length);

const criteria = [
  "Fluency & Coherence",
  "Lexical Resource",
  "Grammatical Range & Accuracy",
  "Pronunciation",
];

const promptText = `IELTS examiner. Grade strictly on official band descriptors (0–9, 0.5 steps). Evidence-based, concise.

Module: speaking
Task: Speaking Part 2 (long turn)
Prompt:
Describe a person who has influenced you. You should say: who they are, how you know them, what they did, and explain why they influenced you.

Response:
"""
I would like to talk about my high school English teacher, Mrs. Karimova. I first met her when I was sixteen. She was very strict but also extremely encouraging. She spent extra time after class helping me prepare for debates, and she always gave me detailed feedback on my essays. Because of her, I became more confident speaking in public and eventually decided to study English at university. She taught me that making mistakes is part of learning, which changed my attitude completely.
"""

Criteria: ${criteria.join("; ")}.
Pronunciation: estimate from transcript only; say estimated.

JSON only (no markdown):
{"band":0,"criteria":[${criteria.map((c) => `{"name":"${c}","band":0,"comment":""}`).join(",")}],"summary":"","improvements":["","",""]}
Rules: comment ≤25 words each; summary ≤50 words; exactly 3 improvements, specific.`;

const t0 = Date.now();
const res = await fetch(
  `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.15,
        maxOutputTokens: 550,
        ...(model.includes("2.5")
          ? { thinkingConfig: { thinkingBudget: 0 } }
          : {}),
      },
    }),
  },
);

const elapsed = Date.now() - t0;
const bodyText = await res.text();

if (!res.ok) {
  console.error("✗ Gemini HTTP", res.status, "in", elapsed, "ms");
  console.error(bodyText.slice(0, 800));
  process.exit(1);
}

let data;
try {
  data = JSON.parse(bodyText);
} catch {
  console.error("✗ Non-JSON response:", bodyText.slice(0, 400));
  process.exit(1);
}

const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
console.log("✓ Gemini ok in", elapsed, "ms");
console.log("raw length:", raw.length);

let parsed;
try {
  parsed = JSON.parse(raw);
} catch {
  const a = raw.indexOf("{");
  const b = raw.lastIndexOf("}");
  if (a === -1 || b === -1) {
    console.error("✗ No JSON in model output:", raw.slice(0, 400));
    process.exit(1);
  }
  parsed = JSON.parse(raw.slice(a, b + 1));
}

console.log(JSON.stringify(parsed, null, 2));

if (typeof parsed.band !== "number" || !Array.isArray(parsed.criteria)) {
  console.error("✗ Unexpected grade shape");
  process.exit(1);
}
console.log("✓ Speaking grade structure valid · band", parsed.band);
