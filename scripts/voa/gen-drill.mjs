/**
 * VOA → IELTS listening drill generator (Gemini).
 *
 * For each episode in src/data/voa/<show>/episodes.json that doesn't yet have a
 * transcript + drill, this:
 *   1. transcribes the MP3 verbatim with Gemini (audio in),
 *   2. generates an IELTS-style listening drill (QuestionGroup + answers) from
 *      the transcript, conforming to src/data/cambridge/types.ts,
 *   3. writes transcript + drill back into the manifest (resumable).
 *
 * The audio is public domain (VOA); the transcript we produce is therefore
 * fully owned. Needs the Gemini CLI + an MP3 cache dir. Run AFTER import.mjs.
 *
 *   node scripts/voa/gen-drill.mjs --show=science-technology
 *   node scripts/voa/gen-drill.mjs --show=science-technology --only=7916528
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const arg = (k, d) => {
  const a = process.argv.find((x) => x.startsWith(`--${k}=`));
  return a ? a.split("=")[1] : d;
};
const show = arg("show", "science-technology");
const only = arg("only", "");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0 Safari/537.36";

const manifestPath = join(process.cwd(), "src/data/voa", show, "episodes.json");
if (!existsSync(manifestPath)) {
  console.error(`✗ No manifest at ${manifestPath}. Run scripts/voa/import.mjs first.`);
  process.exit(1);
}
const episodes = JSON.parse(readFileSync(manifestPath, "utf8"));
const cacheDir = "/tmp/voa-mp3";
mkdirSync(cacheDir, { recursive: true });

function gemini(prompt) {
  // -y/--skip-trust so the CLI runs non-interactively; returns stdout text.
  return execFileSync("gemini", ["-y", "--skip-trust", "-p", prompt], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}
function parseJson(raw) {
  const t = raw.trim().replace(/^```(json)?/i, "").replace(/```$/i, "").trim();
  const s = t.indexOf("["), o = t.indexOf("{");
  const start = s === -1 ? o : o === -1 ? s : Math.min(s, o);
  return JSON.parse(t.slice(start));
}

const DRILL_INSTRUCTIONS = `You are an IELTS item-writer. From the transcript below, write ONE IELTS Listening drill that trains a test-taker the way Section 4 does (an academic monologue).

Output ONLY raw JSON (no fences) shaped EXACTLY like this, conforming to the app's QuestionGroup type:
{
  "context": "<one-line scenario, e.g. 'A short talk about ...'>",
  "groups": [
    {
      "range": [1, 5],
      "type": "note_completion",
      "instructions": "Complete the notes below. Write ONE WORD ONLY for each answer.",
      "wordLimit": "ONE WORD ONLY",
      "context": "<notes skeleton with _____ (five underscores) marking each blank>",
      "items": [ { "number": 1, "prompt": "<sentence containing this blank>" } ]
    },
    {
      "range": [6, 8],
      "type": "multiple_choice",
      "instructions": "Choose the correct letter, A, B or C.",
      "items": [ { "number": 6, "prompt": "<question>", "options": [ {"label":"A","text":"..."}, {"label":"B","text":"..."}, {"label":"C","text":"..."} ] } ]
    }
  ],
  "answers": { "1": "word", "2": "word", "6": "B" }
}

Rules:
- 8-10 questions total, numbered continuously from 1, split across 2 groups.
- Use only these types: note_completion, sentence_completion, short_answer, multiple_choice, multiple_choice_multi.
- Answers must be findable verbatim in the transcript (completion/short_answer) or unambiguously correct (MCQ).
- Completion answers must obey the stated word limit. Every number in every range appears once in "answers".
- British spelling. Do not invent facts not in the transcript.

TRANSCRIPT:
`;

let changed = 0;
for (const ep of episodes) {
  if (only && ep.id !== only) continue;
  if (ep.transcript && ep.drill) { console.log(`  ⏭  ${ep.id} (done)`); continue; }

  const mp3 = join(cacheDir, `${ep.id}.mp3`);
  if (!existsSync(mp3)) {
    console.log(`  ↓ caching ${ep.id}.mp3`);
    const buf = Buffer.from(execFileSync("curl", ["-sL", "-A", UA, ep.sourceMp3], { maxBuffer: 64 * 1024 * 1024 }));
    writeFileSync(mp3, buf);
  }

  try {
    // 1) verbatim transcript from audio
    console.log(`  ◔ transcribing ${ep.id} …`);
    const transcript = gemini(
      `Transcribe the attached audio verbatim into clean plain text (British spelling, sentence punctuation, no timestamps, no speaker labels unless multiple speakers). Output ONLY the transcript. @${mp3}`,
    ).trim();
    if (transcript.length < 200) throw new Error(`transcript too short (${transcript.length} chars)`);

    // 2) IELTS drill from transcript
    console.log(`  ◔ generating questions ${ep.id} …`);
    const drillObj = parseJson(gemini(DRILL_INSTRUCTIONS + transcript));

    ep.transcript = transcript;
    ep.drill = {
      id: `voa-${show}-${ep.id}`,
      skill: "listening",
      questionType: drillObj.groups?.[0]?.type ?? "note_completion",
      source: `voa/${show}/${ep.id}`,
      listening: { audioUrl: ep.audioUrl, transcript, context: drillObj.context || ep.title },
      groups: drillObj.groups,
      answers: drillObj.answers,
    };
    changed++;
    writeFileSync(manifestPath, JSON.stringify(episodes, null, 2)); // checkpoint each episode
    const n = (drillObj.groups || []).flatMap((g) => g.items || []).length;
    console.log(`  ✓ ${ep.id} — transcript ${transcript.length} chars, ${n} questions`);
  } catch (e) {
    console.log(`  ✗ ${ep.id} — ${e.message?.split("\n")[0]}`);
  }
}
console.log(`\nUpdated ${changed} episode(s) in ${manifestPath.replace(process.cwd() + "/", "")}`);
