/**
 * Seed `practice_questions` (and `practice_passages` for Reading) using
 * Gemini 2.5 Flash-Lite. No grading pass — items go straight to Firestore.
 *
 * Usage:
 *   npx tsx scripts/seed-practice.ts                            # seed full taxonomy with defaults
 *   npx tsx scripts/seed-practice.ts --topic=Math               # only Math
 *   npx tsx scripts/seed-practice.ts --topic=Math --subtopic="Linear functions"
 *   npx tsx scripts/seed-practice.ts --difficulty=Easy --count=10
 *   npx tsx scripts/seed-practice.ts --type=grid-in             # only student-produced response (Math)
 *   npx tsx scripts/seed-practice.ts --type=mixed               # default for Math: ~half MCQ, half grid-in
 *   npx tsx scripts/seed-practice.ts --dry-run                  # don't write to Firestore
 *
 * Env (.env.local):
 *   GEMINI_API_KEY=...
 *   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
 *   FIREBASE_CLIENT_EMAIL=...
 *   FIREBASE_PRIVATE_KEY=...
 */

import { readFileSync } from "fs";
import { resolve } from "path";
import { createHash } from "crypto";

/* ─── Load .env.local ─────────────────────────────────────────────────────── */
function loadEnv() {
  try {
    const raw = readFileSync(resolve(process.cwd(), ".env.local"), "utf-8");
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("=");
      if (i === -1) continue;
      const key = t.slice(0, i).trim();
      let val = t.slice(i + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    /* file missing — fall through to existing env */
  }
}
loadEnv();

import * as admin from "firebase-admin";

/* ─── Firebase admin init ─────────────────────────────────────────────────── */
if (!admin.apps.length) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    console.error("Missing Firebase admin env vars (NEXT_PUBLIC_FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY).");
    process.exit(1);
  }
  admin.initializeApp({ credential: admin.credential.cert({ projectId, clientEmail, privateKey }) });
}
const db = admin.firestore();

/* ─── Taxonomy ────────────────────────────────────────────────────────────── */
type Topic = "English Reading" | "Writing" | "Math";
type Difficulty = "Easy" | "Medium" | "Hard";
type QuestionType = "mcq" | "grid-in";
type TypeMode = QuestionType | "mixed";

const TAXONOMY: Record<Topic, string[]> = {
  "English Reading": [
    "Cross-Text Connections",
    "Text Structure and Purpose",
    "Words in Context",
    "Craft and Structure",
    "Central Ideas and Details",
    "Command of Evidence",
    "Inferences",
  ],
  Writing: [
    "Rhetorical Synthesis",
    "Transitions",
    "Expression of Ideas",
    "Sentence Combining",
    "Concision",
    "Pronoun Clarity",
    "Boundaries",
    "Form, Structure, and Sense",
    "Subject-Verb Agreement",
  ],
  Math: [
    "Linear equations in one variable",
    "Linear functions",
    "Linear equations in two variables",
    "Systems of two linear equations in two variables",
    "Linear inequalities in one or two variables",
    "Equivalent expressions",
    "Nonlinear equations in one variable and systems of equations in two variables",
    "Nonlinear functions",
    "Ratios, rates, proportional relationships, and units",
    "Percentages",
    "One-variable data: Distributions and measures of center and spread",
    "Two-variable data: Models and scatterplots",
    "Area and volume",
    "Lines, angles, and triangles",
    "Right triangles and trigonometry",
    "Circles",
  ],
};

const DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard"];

/* ─── Gemini prompts & schemas ────────────────────────────────────────────── */
const SYSTEM_PROMPT_MCQ = `You are a senior Digital SAT item writer with 10+ years of experience authoring questions for the College Board.

Hard rules:
1. Every item is 4-choice multiple choice (labels A, B, C, D). Exactly one correct.
2. Distractors must reflect real student misconceptions. Never absurd, trivially wrong, or "all/none of the above".
3. Difficulty calibration is strict:
   - Easy = 1-step reasoning, explicit information.
   - Medium = 2-step reasoning, moderate synthesis or algebra.
   - Hard = multi-step reasoning, subtle distinctions, non-obvious insight.
4. Math items: self-contained, no passage. Use plain ASCII math (x^2, sqrt(2), pi). No LaTeX.
5. Writing items: present a short sentence or 2-3 sentence stem. No standalone passage.
6. Reading items: every batch shares a single 3-6 sentence passage you author. All questions in the batch reference that passage.
7. Explanations are 1-3 sentences and explicitly name why the correct answer is right AND why a tempting distractor is wrong.
8. Vary contexts (science, history, social science, humanities) within a batch.
9. The question must clearly assess the requested subtopic skill, not a tangentially related one.
10. Output ONLY valid JSON conforming to the schema. No prose, no markdown.`;

const SYSTEM_PROMPT_GRID_IN = `You are a senior Digital SAT item writer with 10+ years of experience authoring student-produced response (grid-in) Math questions.

Hard rules:
1. Every item is a Math grid-in. The student types a numeric answer — there are NO answer choices.
2. The answer must be a single numeric value: a positive or negative integer, a decimal, or a simple fraction (e.g. 3/8, 5/2).
3. The "correct" field is the canonical numeric answer as a string ("12", "0.5", "3/8", "-2"). Do NOT include units, "$", "%", or extra text.
4. The "acceptedAnswers" array lists alternate equivalent forms students might type. Examples:
     correct "0.5"      → acceptedAnswers ["1/2", ".5"]
     correct "1/4"      → acceptedAnswers ["0.25", ".25"]
     correct "12"       → acceptedAnswers []   (only one form)
   Do NOT include the canonical form again.
5. Difficulty calibration is strict:
   - Easy = 1–2 step computation; numeric arithmetic.
   - Medium = 3-step reasoning, moderate algebra/geometry.
   - Hard = multi-step reasoning, system of equations, careful set-up.
6. Use plain ASCII math (x^2, sqrt(2), pi). No LaTeX.
7. The stem MUST make the expected answer form unambiguous. If the answer is a percent, say "Enter as a number, e.g. 15 for 15%." If a length, name the unit in the stem so the typed answer is unitless.
8. Avoid trick wording. The skill being assessed should be plain.
9. Explanations are 1–3 sentences and walk the algebra/arithmetic step.
10. Output ONLY valid JSON conforming to the schema. No prose, no markdown.`;

const QUESTION_ITEM_SCHEMA_MCQ = {
  type: "OBJECT",
  properties: {
    question: { type: "STRING", description: "The question stem." },
    choices: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          label: { type: "STRING" },
          text: { type: "STRING" },
        },
        required: ["label", "text"],
      },
    },
    correct: { type: "STRING", description: "One of A, B, C, D." },
    explanation: { type: "STRING" },
    skill: { type: "STRING", description: "Short skill tag." },
    difficulty: { type: "STRING", description: "Easy, Medium, or Hard." },
  },
  required: ["question", "choices", "correct", "explanation", "skill", "difficulty"],
};

const QUESTION_ITEM_SCHEMA_GRID_IN = {
  type: "OBJECT",
  properties: {
    question: { type: "STRING", description: "The question stem." },
    correct: {
      type: "STRING",
      description:
        "Canonical numeric answer string. Plain integer, decimal, or simple fraction (no units).",
    },
    acceptedAnswers: {
      type: "ARRAY",
      description: "Equivalent forms a student might type (omit canonical).",
      items: { type: "STRING" },
    },
    explanation: { type: "STRING" },
    skill: { type: "STRING", description: "Short skill tag." },
    difficulty: { type: "STRING", description: "Easy, Medium, or Hard." },
  },
  required: ["question", "correct", "explanation", "skill", "difficulty"],
};

const STANDALONE_SCHEMA = {
  type: "OBJECT",
  properties: { questions: { type: "ARRAY", items: QUESTION_ITEM_SCHEMA_MCQ } },
  required: ["questions"],
};

const GRID_IN_SCHEMA = {
  type: "OBJECT",
  properties: { questions: { type: "ARRAY", items: QUESTION_ITEM_SCHEMA_GRID_IN } },
  required: ["questions"],
};

const READING_SCHEMA = {
  type: "OBJECT",
  properties: {
    passage: {
      type: "OBJECT",
      properties: {
        title: { type: "STRING" },
        type: { type: "STRING", description: "e.g. Science, History, Social Science, Humanities." },
        content: { type: "STRING", description: "3-6 sentences. Plain text." },
      },
      required: ["title", "type", "content"],
    },
    questions: { type: "ARRAY", items: QUESTION_ITEM_SCHEMA_MCQ },
  },
  required: ["passage", "questions"],
};

/* ─── Gemini call ─────────────────────────────────────────────────────────── */
const MODEL = "gemini-2.5-flash-lite";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

interface GeminiUsage {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
}

async function callGemini(
  userPrompt: string,
  schema: object,
  systemPrompt: string,
): Promise<{ text: string; usage: GeminiUsage }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in env.");
  }

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.9,
      responseMimeType: "application/json",
      responseSchema: schema,
      maxOutputTokens: 16384,
    },
  };

  const res = await fetch(`${ENDPOINT}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini ${res.status}: ${errText.slice(0, 400)}`);
  }

  const data: any = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error(`Gemini returned no text. Response: ${JSON.stringify(data).slice(0, 400)}`);
  }
  return { text, usage: data.usageMetadata ?? {} };
}

/* ─── Question / Passage shapes (must match src/app/practice/questions/data.ts) ─ */
interface Choice {
  label: string;
  text: string;
}
interface Question {
  id: number;
  passageId: number;
  topic: Topic;
  type?: QuestionType;
  question: string;
  choices: Choice[];
  correct: string;
  acceptedAnswers?: string[];
  explanation: string;
  skill: string;
  subTopic: string;
  difficulty: Difficulty;
  stemHash: string;
}
interface Passage {
  id: number;
  title: string;
  type: string;
  content: string;
}

interface RawMcqQuestion {
  question: string;
  choices: Choice[];
  correct: string;
  explanation: string;
  skill: string;
  difficulty: Difficulty;
}

interface RawGridInQuestion {
  question: string;
  correct: string;
  acceptedAnswers?: string[];
  explanation: string;
  skill: string;
  difficulty: Difficulty;
}

function validateMcqRaw(raw: any): raw is RawMcqQuestion {
  if (!raw || typeof raw !== "object") return false;
  if (typeof raw.question !== "string" || raw.question.trim().length < 10) return false;
  if (!Array.isArray(raw.choices) || raw.choices.length !== 4) return false;
  const labels = new Set(raw.choices.map((c: any) => c?.label));
  if (!["A", "B", "C", "D"].every((l) => labels.has(l))) return false;
  if (raw.choices.some((c: any) => typeof c?.text !== "string" || c.text.trim().length === 0)) return false;
  if (!["A", "B", "C", "D"].includes(raw.correct)) return false;
  if (typeof raw.explanation !== "string" || raw.explanation.trim().length < 5) return false;
  if (typeof raw.skill !== "string" || raw.skill.trim().length === 0) return false;
  if (!["Easy", "Medium", "Hard"].includes(raw.difficulty)) return false;
  return true;
}

// Same numeric parser as the runtime app — keep them aligned.
function parseNumericLocal(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const frac = /^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/.exec(trimmed);
  if (frac) {
    const num = parseFloat(frac[1]);
    const den = parseFloat(frac[2]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
    return num / den;
  }
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  const n = parseFloat(trimmed);
  return Number.isFinite(n) ? n : null;
}

function validateGridInRaw(raw: any): raw is RawGridInQuestion {
  if (!raw || typeof raw !== "object") return false;
  if (typeof raw.question !== "string" || raw.question.trim().length < 10) return false;
  if (typeof raw.correct !== "string" || raw.correct.trim().length === 0) return false;
  // Canonical answer must be parseable as a number/fraction.
  if (parseNumericLocal(raw.correct) === null) return false;
  if (raw.acceptedAnswers !== undefined) {
    if (!Array.isArray(raw.acceptedAnswers)) return false;
    for (const a of raw.acceptedAnswers) {
      if (typeof a !== "string") return false;
      if (parseNumericLocal(a) === null) return false;
    }
  }
  if (typeof raw.explanation !== "string" || raw.explanation.trim().length < 5) return false;
  if (typeof raw.skill !== "string" || raw.skill.trim().length === 0) return false;
  if (!["Easy", "Medium", "Hard"].includes(raw.difficulty)) return false;
  return true;
}

/* ─── ID generation ───────────────────────────────────────────────────────── */
let idCounter = Date.now();
const nextId = () => ++idCounter;

/* ─── Stem hashing (dedup) ────────────────────────────────────────────────── */
// Normalize: lowercase, collapse runs of non-alphanumeric chars to a single space, trim.
// This catches "If 3x + 7 = 22?" ≡ "if 3x+7=22" but treats "a=2 b=3" and "a=3 b=2" as distinct.
function hashStem(stem: string): string {
  const normalized = stem.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return createHash("sha256").update(normalized).digest("hex").slice(0, 16);
}

async function loadExistingHashes(): Promise<Set<string>> {
  const seen = new Set<string>();
  try {
    const snap = await db.collection("practice_questions").select("question", "stemHash").get();
    for (const doc of snap.docs) {
      const d = doc.data() as { question?: string; stemHash?: string };
      const h = d.stemHash || (d.question ? hashStem(d.question) : null);
      if (h) seen.add(h);
    }
  } catch (e) {
    console.warn("Could not preload existing hashes — proceeding without dedup:", (e as Error).message);
  }
  return seen;
}

/* ─── Cell generation ─────────────────────────────────────────────────────── */
async function generateCell({
  topic,
  subTopic,
  difficulty,
  count,
  seenHashes,
  qType,
}: {
  topic: Topic;
  subTopic: string;
  difficulty: Difficulty;
  count: number;
  seenHashes: Set<string>;
  qType: QuestionType;
}): Promise<{ questions: Question[]; passage: Passage | null; usage: GeminiUsage; skipped: number }> {
  const isReading = topic === "English Reading";
  const isGridIn = qType === "grid-in";

  // Grid-in is Math-only — silently fall back to MCQ for non-Math topics.
  if (isGridIn && topic !== "Math") {
    return generateCell({ topic, subTopic, difficulty, count, seenHashes, qType: "mcq" });
  }

  const schema = isReading
    ? READING_SCHEMA
    : isGridIn
      ? GRID_IN_SCHEMA
      : STANDALONE_SCHEMA;
  const systemPrompt = isGridIn ? SYSTEM_PROMPT_GRID_IN : SYSTEM_PROMPT_MCQ;

  const userPrompt = isReading
    ? `Generate 1 short passage and ${count} ${difficulty} SAT Reading questions about that passage.
Subtopic to assess: "${subTopic}". Every question must clearly target this skill.
Vary the angle of each question — do not repeat the same task.`
    : isGridIn
      ? `Generate ${count} ${difficulty} SAT Math student-produced response (grid-in) questions.
Subtopic: "${subTopic}". Every question must clearly assess this specific skill.
Each question must have a single numeric answer (no answer choices). Make the expected answer form unambiguous in the stem (e.g. "Enter as a number" for percents).
Vary contexts and surface forms across the batch.`
      : `Generate ${count} ${difficulty} SAT ${topic} questions.
Subtopic: "${subTopic}". Every question must clearly assess this specific skill.
Vary contexts and surface forms across the batch.`;

  const { text, usage } = await callGemini(userPrompt, schema, systemPrompt);

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    throw new Error(`Failed to parse Gemini JSON: ${(e as Error).message}. Raw start: ${text.slice(0, 200)}`);
  }

  let passage: Passage | null = null;
  let rawQs: any[] = [];

  if (isReading) {
    if (!parsed.passage || typeof parsed.passage.content !== "string") {
      throw new Error("Reading response missing passage.content");
    }
    passage = {
      id: nextId(),
      title: String(parsed.passage.title ?? "Untitled"),
      type: String(parsed.passage.type ?? "Reading"),
      content: String(parsed.passage.content),
    };
    rawQs = Array.isArray(parsed.questions) ? parsed.questions : [];
  } else {
    rawQs = Array.isArray(parsed.questions) ? parsed.questions : [];
  }

  const passageId = passage?.id ?? 0;
  let skipped = 0;
  const questions: Question[] = [];
  for (const raw of rawQs) {
    if (isGridIn) {
      if (!validateGridInRaw(raw)) continue;
      const stem = raw.question.trim();
      const hash = hashStem(stem);
      if (seenHashes.has(hash)) {
        skipped++;
        continue;
      }
      seenHashes.add(hash);
      const accepted = (raw.acceptedAnswers ?? [])
        .map((a) => a.trim())
        .filter((a) => a.length > 0 && a !== raw.correct.trim());
      questions.push({
        id: nextId(),
        passageId,
        topic,
        type: "grid-in",
        question: stem,
        choices: [],
        correct: raw.correct.trim(),
        ...(accepted.length > 0 ? { acceptedAnswers: accepted } : {}),
        explanation: raw.explanation.trim(),
        skill: raw.skill.trim(),
        subTopic,
        difficulty: raw.difficulty,
        stemHash: hash,
      });
    } else {
      if (!validateMcqRaw(raw)) continue;
      const stem = raw.question.trim();
      const hash = hashStem(stem);
      if (seenHashes.has(hash)) {
        skipped++;
        continue;
      }
      seenHashes.add(hash);
      questions.push({
        id: nextId(),
        passageId,
        topic,
        type: "mcq",
        question: stem,
        choices: raw.choices.map((c) => ({ label: c.label, text: c.text.trim() })),
        correct: raw.correct,
        explanation: raw.explanation.trim(),
        skill: raw.skill.trim(),
        subTopic,
        difficulty: raw.difficulty,
        stemHash: hash,
      });
    }
  }

  return { questions, passage, usage, skipped };
}

/* ─── Firestore write ─────────────────────────────────────────────────────── */
async function writeToFirestore(questions: Question[], passage: Passage | null) {
  const batch = db.batch();

  if (passage) {
    const pRef = db.collection("practice_passages").doc(String(passage.id));
    batch.set(pRef, passage);
  }

  for (const q of questions) {
    const qRef = db.collection("practice_questions").doc(String(q.id));
    batch.set(qRef, q);
  }

  await batch.commit();
}

/* ─── Aggregate stats ─────────────────────────────────────────────────────── */
// Computes counts across the whole bank and writes them to practice_stats/global
// so the question-bank page can show counts with a single Firestore read.
async function rebuildStatsDoc() {
  const snap = await db.collection("practice_questions").select("topic", "subTopic").get();
  const byTopic: Record<string, number> = { "English Reading": 0, Writing: 0, Math: 0 };
  const bySubTopic: Record<string, number> = {};
  for (const d of snap.docs) {
    const data = d.data() as { topic?: string; subTopic?: string };
    if (data.topic) byTopic[data.topic] = (byTopic[data.topic] ?? 0) + 1;
    if (data.subTopic) bySubTopic[data.subTopic] = (bySubTopic[data.subTopic] ?? 0) + 1;
  }
  const passageSnap = await db.collection("practice_passages").select().get();
  await db.collection("practice_stats").doc("global").set({
    totalCount: snap.size,
    byTopic,
    bySubTopic,
    passageCount: passageSnap.size,
    updatedAt: Date.now(),
  });
  return { totalCount: snap.size, passageCount: passageSnap.size };
}

/* ─── CLI args ────────────────────────────────────────────────────────────── */
function parseArgs() {
  const args = process.argv.slice(2);
  const out: Record<string, string | boolean> = {};
  for (const a of args) {
    if (!a.startsWith("--")) continue;
    const [key, ...rest] = a.slice(2).split("=");
    out[key] = rest.length > 0 ? rest.join("=") : true;
  }
  return out;
}

/* ─── Cost estimate ───────────────────────────────────────────────────────── */
// Gemini 2.5 Flash-Lite published pricing (verify at https://ai.google.dev/pricing).
const PRICE_INPUT_PER_M = 0.10;
const PRICE_OUTPUT_PER_M = 0.40;

/* ─── Main ────────────────────────────────────────────────────────────────── */
async function main() {
  const argv = parseArgs();
  const filterTopic = argv.topic as Topic | undefined;
  const filterSubTopic = argv.subtopic as string | undefined;
  const filterDifficulty = argv.difficulty as Difficulty | undefined;
  const typeMode = ((argv.type as string | undefined) ?? "mixed") as TypeMode;
  const perCell = Number(argv.count ?? 5);
  const dryRun = Boolean(argv["dry-run"]);
  const delayMs = Number(argv.delay ?? 250);

  if (filterTopic && !TAXONOMY[filterTopic]) {
    console.error(`Invalid --topic. Use one of: ${Object.keys(TAXONOMY).join(", ")}`);
    process.exit(1);
  }
  if (filterDifficulty && !DIFFICULTIES.includes(filterDifficulty)) {
    console.error(`Invalid --difficulty. Use one of: ${DIFFICULTIES.join(", ")}`);
    process.exit(1);
  }
  if (!(["mcq", "grid-in", "mixed"] as TypeMode[]).includes(typeMode)) {
    console.error('Invalid --type. Use one of: mcq, grid-in, mixed');
    process.exit(1);
  }
  if (!Number.isInteger(perCell) || perCell < 1 || perCell > 20) {
    console.error("--count must be an integer between 1 and 20.");
    process.exit(1);
  }

  // Decide the question type for a given cell. Math gets MCQ + grid-in
  // when in "mixed" mode; non-Math is always MCQ regardless of flag.
  function resolveType(topic: Topic): QuestionType[] {
    if (topic !== "Math") return ["mcq"];
    if (typeMode === "mcq") return ["mcq"];
    if (typeMode === "grid-in") return ["grid-in"];
    return ["mcq", "grid-in"]; // mixed
  }

  // Build cell list. For mixed mode on Math, each (sub × difficulty) pair
  // produces TWO cells — one MCQ batch and one grid-in batch.
  const cells: { topic: Topic; subTopic: string; difficulty: Difficulty; qType: QuestionType }[] = [];
  for (const [topic, subs] of Object.entries(TAXONOMY) as [Topic, string[]][]) {
    if (filterTopic && filterTopic !== topic) continue;
    for (const sub of subs) {
      if (filterSubTopic && filterSubTopic !== sub) continue;
      for (const diff of DIFFICULTIES) {
        if (filterDifficulty && filterDifficulty !== diff) continue;
        for (const qType of resolveType(topic)) {
          cells.push({ topic, subTopic: sub, difficulty: diff, qType });
        }
      }
    }
  }

  console.log(`\n→ Plan: ${cells.length} cells × ${perCell} questions = ~${cells.length * perCell} items`);
  console.log(`  Model: ${MODEL}`);
  console.log(`  Type:  ${typeMode}`);
  console.log(`  Mode:  ${dryRun ? "DRY RUN (no Firestore writes)" : "WRITE to Firestore"}`);

  process.stdout.write(`  Loading existing stem hashes for dedup … `);
  const seenHashes = await loadExistingHashes();
  console.log(`${seenHashes.size} loaded\n`);

  let totalQ = 0;
  let totalP = 0;
  let totalSkipped = 0;
  let totalIn = 0;
  let totalOut = 0;
  let cellNum = 0;

  for (const cell of cells) {
    cellNum++;
    const tag = `[${cellNum}/${cells.length}] ${cell.topic} · ${cell.subTopic} · ${cell.difficulty} · ${cell.qType}`;
    process.stdout.write(`${tag} … `);
    try {
      const { questions, passage, usage, skipped } = await generateCell({ ...cell, count: perCell, seenHashes });
      totalIn += usage.promptTokenCount ?? 0;
      totalOut += usage.candidatesTokenCount ?? 0;
      totalSkipped += skipped;

      if (questions.length === 0) {
        console.log(`⚠ no new questions${skipped > 0 ? ` (${skipped} duplicates skipped)` : ""}`);
        continue;
      }

      if (!dryRun) {
        await writeToFirestore(questions, passage);
      }

      totalQ += questions.length;
      if (passage) totalP += 1;

      const dupTag = skipped > 0 ? ` (${skipped} dup skipped)` : "";
      console.log(`✓ ${questions.length} q${passage ? " + 1 passage" : ""}${dupTag}`);
    } catch (e) {
      console.log(`✗ ${(e as Error).message}`);
    }
    if (delayMs > 0 && cellNum < cells.length) await new Promise((r) => setTimeout(r, delayMs));
  }

  if (!dryRun) {
    process.stdout.write(`\nRebuilding practice_stats/global … `);
    try {
      const stats = await rebuildStatsDoc();
      console.log(`✓ ${stats.totalCount} questions / ${stats.passageCount} passages`);
    } catch (e) {
      console.log(`✗ ${(e as Error).message}`);
    }
  }

  const inCost = (totalIn / 1_000_000) * PRICE_INPUT_PER_M;
  const outCost = (totalOut / 1_000_000) * PRICE_OUTPUT_PER_M;
  const total = inCost + outCost;

  console.log(`\n────────────────────────────────────────`);
  console.log(`  Questions written: ${totalQ}`);
  console.log(`  Duplicates skipped: ${totalSkipped}`);
  console.log(`  Passages written:  ${totalP}`);
  console.log(`  Input tokens:      ${totalIn.toLocaleString()}`);
  console.log(`  Output tokens:     ${totalOut.toLocaleString()}`);
  console.log(`  Estimated cost:    $${total.toFixed(4)}  (input $${inCost.toFixed(4)} + output $${outCost.toFixed(4)})`);
  console.log(`  Mode:              ${dryRun ? "dry run (nothing written)" : "committed to Firestore"}`);
  console.log(`────────────────────────────────────────\n`);
}

main().catch((e) => {
  console.error("\nFATAL:", e);
  process.exit(1);
});
