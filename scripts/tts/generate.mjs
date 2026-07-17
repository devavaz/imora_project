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
 *   --author=cli|api   how to author: the `gemini` CLI (default, no API key needed)
 *                      or the REST API (needs a valid GEMINI_API_KEY)
 *   --model=<name>     Gemini text model for --author=api (default gemini-2.5-flash)
 *   --provider=...     passed through to synth (gemini|elevenlabs)
 *   --dry              author + validate only; do not render audio or touch episodes.json
 *   --force            overwrite an existing script file with the same id
 *   --attempts=N       max author+fix attempts before giving up (default 4)
 *
 * Authoring uses the `gemini` CLI by default (same as scripts/voa/gen-drill.mjs) —
 * no API key required. Rendering needs ffmpeg + R2 env (and the TTS provider's key).
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync } from "node:child_process";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS_DIR = join(ROOT, "src/data/tts/scripts");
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
// Default easy (short-but-fun mini drills) — matches AGENT.md / gen-drill product bias.
const difficulty = arg("difficulty", "easy");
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

function buildUserPrompt(fixNote) {
  const typeLine = forceType
    ? `Use question type: ${forceType}.`
    : `Use the question type(s) most authentic for Section ${section} (see the section profile).`;
  return [
    `Generate exactly ONE IELTS Listening Section ${section} script as raw JSON, following the protocol above to the letter.`,
    `Topic: ${topic}.`,
    `Difficulty: ${difficulty}.`,
    typeLine,
    `Set "section": ${section}. Set "difficulty": "${difficulty}".`,
    `Output ONLY the JSON object — no markdown fences, no commentary before or after.`,
    fixNote ? `\nThe previous attempt FAILED validation with these errors. Fix every one and re-output the full corrected JSON:\n${fixNote}` : "",
  ].filter(Boolean).join("\n");
}

function extractJson(text) {
  if (!text || !text.trim()) throw new Error("empty model output");
  const cleaned = text.trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error(`no JSON object in model output: ${cleaned.slice(0, 200)}`);
  const json = JSON.parse(cleaned.slice(start, end + 1));
  json.section = section;
  if (!json.difficulty) json.difficulty = difficulty;
  return json;
}

// Author via the `gemini` CLI (no API key) — same approach as scripts/voa/gen-drill.mjs.
function authorViaCli(fixNote) {
  const prompt = `${AGENT}\n\n---\n\n${buildUserPrompt(fixNote)}`;
  const out = execFileSync("gemini", ["-y", "--skip-trust", "-p", prompt], {
    encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
  });
  return extractJson(out);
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

console.log(`▸ Authoring Section ${section} drill "${topic}" → ${id}.json  (via ${AUTHOR === "api" ? `API ${MODEL}` : "gemini CLI"})`);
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
  writeFileSync(outFile, JSON.stringify(json, null, 2) + "\n");
  const { ok, errors } = runValidate();
  if (ok) { console.log(`  attempt ${attempt}: ✓ validation passed`); passed = true; break; }
  console.log(`  attempt ${attempt}: ✗ ${errors.length} validator error(s)${attempt < maxAttempts ? " — asking the model to fix" : ""}`);
  for (const er of errors) console.log(`      ${er}`);
  fixNote = errors.join("\n");
}

if (!passed) {
  console.error(`\n✗ Could not produce a valid script after ${maxAttempts} attempts. The last draft is at:\n  ${outFile}\nEdit it by hand, then: npm run tts:synth -- --script=${id}`);
  process.exit(1);
}

console.log(`✓ Wrote src/data/tts/scripts/${id}.json`);

if (dry) {
  console.log(`\n(dry run) Skipped audio. To render + wire into the app:\n  npm run tts:synth -- --script=${id}`);
  process.exit(0);
}

console.log(`▸ Rendering audio + wiring into episodes.json …`);
const synthArgs = [join(HERE, "synth.mjs"), `--script=${id}`];
if (provider) synthArgs.push(`--provider=${provider}`);
execFileSync("node", synthArgs, { cwd: ROOT, stdio: "inherit" });
console.log(`\n✅ Done — Section ${section} drill "${topic}" is live. Open it in the app (Listening → ${forceType || "its type"}).`);
