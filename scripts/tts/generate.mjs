#!/usr/bin/env node
/**
 * One-command IELTS listening drill generator.
 *
 * Authors a complete listening script with Gemini (following the protocol in
 * scripts/tts/AGENT.md), self-heals any validator errors in a retry loop, then
 * (unless --dry) renders the audio + wires it into the app via synth.mjs.
 *
 * The whole "open a CLI, paste a prompt, validate, synth" ritual collapses to:
 *
 *   npm run tts:gen -- --topic="gym membership enquiry"            # Section 1 by default
 *   npm run tts:gen -- --topic="museum visitor talk" --section=2
 *   npm run tts:gen -- --topic="dissertation tutorial" --section=3 --type=multiple_choice
 *   npm run tts:gen -- --topic="how glaciers form" --section=4
 *   npm run tts:gen -- --topic="car hire" --dry                    # author + validate only, no audio
 *
 * Flags:
 *   --topic=<str>      (required) what the recording is about
 *   --section=1|2|3|4  IELTS section (default 1) — sets speakers/register/question mix
 *   --type=<qtype>     force a question type (e.g. note_completion, multiple_choice);
 *                      omit to let the model pick the section-appropriate default
 *   --difficulty=easy|medium|hard
 *   --id=<slug>        override the generated id (default: s<section>-<slug-of-topic>)
 *   --author=cli|api   how to author: the courses CLI (default — agy, subscription
 *                      tokens; set COURSES_CLI=gemini to use the gemini CLI)
 *                      or the Gemini REST API (needs a valid GEMINI_API_KEY)
 *   --model=<name>     Gemini text model for --author=api (default gemini-2.5-flash)
 *   --provider=...     passed through to synth (gemini|elevenlabs)
 *   --dry              author + validate only; do not render audio or touch episodes.json
 *   --force            overwrite an existing script file with the same id
 *   --attempts=N       max author+fix attempts before giving up (default 4)
 *
 * Authoring uses the shared courses CLI (scripts/courses/cli.mjs) — agy by
 * default, no API key required. Rendering needs ffmpeg + R2 env (and the TTS
 * provider's key).
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { runCoursesCli, coursesCliName } from "../courses/cli.mjs";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
/** Bump when the authoring rules change materially; rows sort newest-rev first. */
const SCRIPT_REV = 2;
const AGENT_PATH = join(HERE, "AGENT.md");

// ── env (same loader as synth.mjs) ──────────────────────────────────────────
function loadEnv(file) {
  try {
    for (const line of readFileSync(resolve(ROOT, file), "utf-8").split("\n")) {
      const t = line.trim(); if (!t || t.startsWith("#")) continue;
      const i = t.indexOf("="); if (i === -1) continue;
      const k = t.slice(0, i).trim(); let v = t.slice(i + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[k] === undefined) process.env[k] = v;
    }
  } catch {}
}
loadEnv(".env"); loadEnv(".env.local");

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const flag = (k) => process.argv.includes(`--${k}`);

const topic = arg("topic", "");
if (!topic) { console.error('✗ --topic="..." required'); process.exit(1); }
const section = Number(arg("section", "1"));
if (![1, 2, 3, 4].includes(section)) { console.error("✗ --section must be 1, 2, 3 or 4"); process.exit(1); }
const forceType = arg("type", "");
// S1 default easy (IELTS beginner). S2–S4 default medium (real exam).
const difficulty = arg("difficulty", section <= 1 ? "easy" : "medium");
const provider = arg("provider", "");
const dry = flag("dry");
const force = flag("force");
const maxAttempts = Number(arg("attempts", "4"));

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const id = arg("id", `s${section}-${slug(topic)}`);
const outFile = join(SCRIPTS_DIR, `${id}.json`);
if (existsSync(outFile) && !force && !dry) {
  console.error(`✗ ${id}.json already exists. Use --force to overwrite or --id=<other>.`);
  process.exit(1);
}

const AUTHOR = arg("author", "cli").toLowerCase();
if (!["cli", "api"].includes(AUTHOR)) { console.error('✗ --author must be "cli" or "api"'); process.exit(1); }
const MODEL = arg("model", process.env.GEMINI_GEN_MODEL || "gemini-2.5-flash");

const AGENT = readFileSync(AGENT_PATH, "utf8");

const EASY_BEGINNER = [
  "EASY = IELTS BEGINNER (A2–low B1). This is NOT a short Cambridge paper.",
  "- Section 1 everyday booking/join-a-class/hire. Do not write S3/S4 as easy.",
  "- 4–5 questions. 320–420 non-narrator words (~3–3.5 min). Hard cap 480.",
  "- High-frequency adult English, short sentences. Answer words a beginner can spell:",
  "  Monday, Thursday, kitchen, park, hall, swimming, 6.30, fifteen, cash.",
  "- Forbidden answer words: enrolment, refurbishment, questionnaire, laboratory.",
  "- Labels/stems = the exact words spoken. Each completion answer is stated ONCE. Only 1–2 of them",
  "  (the hardest to catch) also get ONE short reaction from the other speaker (\"The fourteenth — got it.\").",
  "  Do NOT echo every answer. NEVER a third mention (state → echo → \"Yes, the fourteenth\").",
  "- 0–1 obvious trap only (Tuesday? No — Thursday). gapAfterMs 600–800 after answers.",
  "- Do not pad to 5–6 minutes. That length is medium.",
].join("\n");

function buildUserPrompt(fixNote) {
  const typeLine = forceType
    ? `Use question type: ${forceType}.`
    : `Use the question type(s) most authentic for Section ${section} (see the section profile).`;
  const easyExtra = difficulty === "easy" ? EASY_BEGINNER : "";
  return [
    `Generate exactly ONE IELTS Listening Section ${section} script as raw JSON, following the protocol above to the letter.`,
    `Topic: ${topic}.`,
    `Difficulty: ${difficulty}.`,
    typeLine,
    `Set "section": ${section}. Set "difficulty": "${difficulty}".`,
    easyExtra,
    `Output ONLY the JSON object — no markdown fences, no commentary before or after.`,
    fixNote ? `\nThe previous attempt FAILED validation with these errors. Fix every one and re-output the full corrected JSON:\n${fixNote}` : "",
  ].filter(Boolean).join("\n");
}

/**
 * Pull the drill object out of CLI output.
 *
 * first-`{` .. last-`}` is not enough: agy wraps its answer in prose and may
 * emit more than one brace-delimited block, so a naive slice swallows trailing
 * commentary and dies with "Unexpected non-whitespace character after JSON".
 * Scan brace depth instead (string- and escape-aware) and keep the largest
 * candidate that parses and looks like a drill.
 */
function extractJson(text) {
  if (!text || !text.trim()) throw new Error("empty model output");
  const cleaned = text.replace(/```(?:json)?/gi, "");

  const candidates = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] !== "{") continue;
    let depth = 0, inStr = false, esc = false;
    for (let j = i; j < cleaned.length; j++) {
      const c = cleaned[j];
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) { candidates.push(cleaned.slice(i, j + 1)); i = j; break; }
      }
    }
  }
  if (!candidates.length) {
    throw new Error(`no JSON object in model output: ${cleaned.trim().slice(0, 200)}`);
  }

  let best = null;
  for (const c of candidates.sort((a, b) => b.length - a.length)) {
    let parsed;
    try { parsed = JSON.parse(c); } catch { continue; }
    if (parsed && typeof parsed === "object" && parsed.drill && parsed.turns) { best = parsed; break; }
    if (!best) best = parsed; // fall back to the largest thing that parses
  }
  if (!best) {
    throw new Error(`no parseable JSON in model output: ${cleaned.trim().slice(0, 200)}`);
  }

  // Force the identity we were asked for. The model picks its own id if left
  // alone, which would leave the file name and the in-file id disagreeing —
  // synth resolves by file name but the manifest episode carries the field.
  best.id = id;
  best.section = section;
  if (!best.difficulty) best.difficulty = difficulty;
  // Authoring revision — 2 = written under the speech-realism rules added after
  // the Cambridge 14-19 study. Drill rows in the app surface higher revs first.
  best.rev = SCRIPT_REV;
  return best;
}

// Author via the shared courses CLI — agy (subscription tokens) by default,
// COURSES_CLI=gemini to fall back. Same wrapper rewrite.mjs and the batch
// scripts use, so every authoring path goes through one place.
function authorViaCli(fixNote) {
  const prompt = `${AGENT}\n\n---\n\n${buildUserPrompt(fixNote)}`;
  // agy runs with --dangerously-skip-permissions --add-dir <repo>, and the
  // protocol above tells the author to "save as src/data/tts/scripts/<id>.json".
  // It obliges — picking its own id — on top of printing the JSON we actually
  // use, littering the scripts dir. Snapshot the dir and remove anything it
  // created that we did not ask for.
  const before = new Set(readdirSync(SCRIPTS_DIR));
  const out = extractJson(runCoursesCli(prompt, { timeoutMs: 600_000 }));
  for (const f of readdirSync(SCRIPTS_DIR)) {
    if (before.has(f) || !f.endsWith(".json") || f === `${id}.json`) continue;
    try {
      unlinkSync(join(SCRIPTS_DIR, f));
      console.log(`  swept stray file the CLI wrote: ${f}`);
    } catch {
      /* best effort */
    }
  }
  return out;
}

// Author via the REST API (needs a valid GEMINI_API_KEY).
async function authorViaApi(fixNote) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set (required for --author=api)");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${key}`;
  const body = {
    system_instruction: { parts: [{ text: AGENT }] },
    contents: [{ role: "user", parts: [{ text: buildUserPrompt(fixNote) }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 1, maxOutputTokens: 8192 },
  };
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Gemini API ${r.status}: ${(await r.text()).slice(0, 400)}`);
  const data = await r.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
  return extractJson(text);
}

async function authorScript(fixNote) {
  return AUTHOR === "api" ? authorViaApi(fixNote) : authorViaCli(fixNote);
}

function runValidate() {
  // returns { ok, errors[] } — parse the validator's "    ERROR: ..." lines.
  try {
    execFileSync("node", [join(HERE, "validate.mjs"), id], { cwd: ROOT, encoding: "utf8", stdio: "pipe" });
    return { ok: true, errors: [] };
  } catch (e) {
    const out = `${e.stdout || ""}${e.stderr || ""}`;
    const errors = out.split("\n").filter((l) => l.includes("ERROR:")).map((l) => l.replace(/^.*ERROR:\s*/, "- ").trim());
    return { ok: false, errors, raw: out };
  }
}

console.log(`▸ Authoring Section ${section} drill "${topic}" → ${id}.json  (via ${AUTHOR === "api" ? `Gemini API ${MODEL}` : `${coursesCliName()} CLI`})`);
let fixNote = "";
let passed = false;
for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  let json;
  try {
    json = await authorScript(fixNote);
  } catch (e) {
    console.error(`  attempt ${attempt}: author failed — ${e.message}`);
    if (attempt === maxAttempts) process.exit(1);
    continue;
  }
  // validate.mjs tolerates drill.groups, but the app's Drill type does not —
  // a plural array prerenders as "Cannot read properties of undefined
  // (reading 'range')". Catch it here and let the model self-heal.
  if (json?.drill?.groups) {
    console.log(`  attempt ${attempt}: ✗ drill.groups (plural) — asking for drill.group`);
    fixNote = '- Use "group": {...} (SINGULAR) inside "drill", never "groups": [...]. ' +
      "A plural array crashes the app at build time. One question type per script; " +
      "for a two-part section author two scripts sharing one audio file.";
    continue;
  }
  writeFileSync(outFile, JSON.stringify(json, null, 2) + "\n");
  const { ok, errors } = runValidate();
  if (ok) { console.log(`  attempt ${attempt}: ✓ validation passed`); passed = true; break; }
  console.log(`  attempt ${attempt}: ✗ ${errors.length} validator error(s)${attempt < maxAttempts ? " — asking the model to fix" : ""}`);
  for (const er of errors) console.log(`      ${er}`);
  fixNote = errors.join("\n");
}

if (!passed) {
  console.error(`\n✗ Could not produce a valid script after ${maxAttempts} attempts. The last draft is at:\n  ${outFile}\nEdit it by hand, then: npm run tts:synth -- --script=${id} --wire`);
  process.exit(1);
}

console.log(`✓ Wrote src/data/tts/scripts/${id}.json`);

if (dry) {
  console.log(`\n(dry run) Skipped audio. To render + wire into the app:\n  npm run tts:synth -- --script=${id} --wire`);
  process.exit(0);
}

console.log(`▸ Rendering audio + wiring into episodes.json …`);
const synthArgs = [join(HERE, "synth.mjs"), `--script=${id}`, "--wire"];
if (provider) synthArgs.push(`--provider=${provider}`);
execFileSync("node", synthArgs, { cwd: ROOT, stdio: "inherit" });
console.log(`\n✅ Done — Section ${section} drill "${topic}" is live. Open it in the app (Listening → ${forceType || "its type"}).`);
