#!/usr/bin/env tsx
/**
 * The daily Challenge's Listening plan — which drill each day plays, and the
 * answer sentences its dictation replays.
 *
 *   npm run roadmap:daily-listening                  # all 30 days
 *   npm run roadmap:daily-listening -- --days=3      # the first three, to try it
 *   npm run roadmap:daily-listening -- --model=small # a slower, surer Whisper
 *
 * Editing one day (what ImoraAdmin's Challenge tab runs; the other days stay as they are):
 *   ... -- --day=6 --drill=s1-cycle-hire             # swap the day's drill
 *   ... -- --day=6 --fresh                           # re-time after the recording was re-rendered
 *   ... -- --day=6 --lines=2,5,7                     # re-pick its dictation lines (candidate numbers)
 *   ... -- --candidates=s1-cycle-hire                # print a drill's candidate lines as JSON, no Whisper
 *
 * Choosing: one listening drill per day from our own corpus
 * (`content/tts/episodes`). The question type rotates through TYPES so eleven
 * days meet eleven types, and difficulty climbs with the road — easy for the
 * first ten days, then medium, hard for the last five where a type has one.
 * The dictation replays the spoken lines that carry the drill's answers; a
 * drill whose key is letters has no such lines, and gets lines spread through
 * the recording instead (`spokenLines`).
 *
 * Timing: Whisper word timestamps, aligned onto our script
 * (`scripts/lib/word-align.mjs`), give every word of an answer sentence a
 * start — the same aligner the answer replays and the shadowing drill use.
 * The output is `TimedSegment`s, the shape `DictationPractice` already cuts
 * and grades, so the step needs no dictation code of its own.
 *
 * Output: `content/roadmap/daily-listening.json`. Needs the `whisper` CLI and
 * curl. Roughly two minutes a drill on the `base` model; Whisper's JSON is
 * cached in the temp directory, so a re-run only pays for new drills.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import index from "../../src/data/tts/episodes-index.json";
import { locateAnswers, splitSentences } from "../../src/lib/listening/answer-locate";
import { loadEpisodes } from "../lib/tts-episodes.mjs";
import { scriptWords, timeLine, whisperWords } from "../lib/word-align.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "content/roadmap/daily-listening.json");
const CACHE = join(tmpdir(), "imora-tts-align");

const args = process.argv.slice(2);
const flag = (name: string) => (args.find((a) => a.startsWith(`--${name}=`)) ?? "").split("=")[1] ?? "";
const DAYS = Number(flag("days")) || 30;
const model = flag("model") || "base";

/** In rotation order: the forms a Band 5.5 reader meets most come first. */
const TYPES = [
  "note_completion",
  "multiple_choice",
  "table_completion",
  "sentence_completion",
  "matching_features",
  "flow_chart_completion",
  "multiple_choice_multi",
  "summary_completion",
  "short_answer",
  "matching_information",
] as const;

const MIN_SENTENCES = 3;
const MAX_SENTENCES = 5;
/** A sentence longer than this is a paragraph to type, not a dictation line. */
const MAX_WORDS = 24;
/**
 * A phone number read digit by digit ("zero, seven, seven…") is a line
 * Whisper often skips, so it cannot be timed, and typed digits would be
 * marked against spelled words. More number words than this and the line goes.
 */
const MAX_NUMBER_WORDS = 3;
const NUMBER_WORD = /^(?:\d+|zero|oh|one|two|three|four|five|six|seven|eight|nine|double)$/i;

/** Preferred difficulty first; the rest are fallbacks when a type runs short. */
function difficultyFor(day: number): string[] {
  if (day <= 10) return ["easy", "medium", "hard"];
  if (day > DAYS - 5 && DAYS >= 20) return ["hard", "medium", "easy"];
  return ["medium", "hard", "easy"];
}

type Episode = {
  id: string;
  title?: string;
  audioUrl?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  drill: any;
};

type Line = { speaker: string; text: string; start: number; end: number };

/**
 * The sentences that carry an answer and are spoken by a character, not the
 * narrator — "You will hear…" is instructions, not listening. The speaker
 * label is cut off the front so the reader types only what is said.
 */
function toLine(transcript: string, s: { text: string; start: number; end: number }): Line | null {
    const label = /^([A-Z][A-Za-z .'-]{0,30}):\s*/.exec(s.text);
    // A sentence mid-turn carries no label; its speaker opened the line.
    const lineStart = transcript.lastIndexOf("\n", s.start) + 1;
    const opener = /^([A-Z][A-Za-z .'-]{0,30}):/.exec(transcript.slice(lineStart));
    const speaker = label ? label[1] : (opener?.[1] ?? "");
    if (/narrator/i.test(speaker)) return null;
    const lead = s.text.length - s.text.trimStart().length;
    const cut = label ? label[0].length : 0;
    const start = s.start + lead + cut;
    const text = transcript.slice(start, s.end).trim();
    const words = text.split(/\s+/).length;
    if (words < 5 || words > MAX_WORDS) return null;
    const numberWords = text.split(/[\s,.-]+/).filter((w) => NUMBER_WORD.test(w)).length;
    if (numberWords > MAX_NUMBER_WORDS) return null;
    return { speaker, text, start, end: start + text.length };
}

function answerLines(ep: Episode): Line[] {
  const transcript: string = ep.drill?.listening?.transcript ?? "";
  const answers: Record<string, unknown> = ep.drill?.answers ?? {};
  const evidence: Record<string, string | string[]> = {};
  for (const item of ep.drill?.group?.items ?? []) {
    if (item.evidence) evidence[String(item.number)] = item.evidence;
  }
  const sentences = splitSentences(transcript);
  const seen = new Set<number>();
  const out: Line[] = [];
  for (const a of locateAnswers({ transcript, answers, evidence })) {
    if (seen.has(a.sentence) || !sentences[a.sentence]) continue;
    seen.add(a.sentence);
    const line = toLine(transcript, sentences[a.sentence]);
    if (line) out.push(line);
  }
  return out.sort((x, y) => x.start - y.start);
}

/**
 * For a drill whose answers are letters (multiple choice, maps, matching) the
 * key names no words, so no sentence can be proven to carry an answer. The
 * dictation then takes spoken lines spread evenly through the recording —
 * still the ear-and-spelling practice, just not aimed at a question.
 */
function spokenLines(ep: Episode): Line[] {
  const transcript: string = ep.drill?.listening?.transcript ?? "";
  const lines = splitSentences(transcript)
    .map((s) => toLine(transcript, s))
    .filter((l): l is Line => l !== null);
  if (lines.length <= MAX_SENTENCES) return lines;
  const step = lines.length / MAX_SENTENCES;
  return Array.from({ length: MAX_SENTENCES }, (_, i) => lines[Math.floor(i * step + step / 2)]);
}

function pick(
  eps: Episode[],
  day: number,
  used: Set<string>,
): { ep: Episode; lines: Line[]; aimed: boolean } | null {
  const type = TYPES[(day - 1) % TYPES.length];
  for (const diff of difficultyFor(day)) {
    for (const ep of eps) {
      const d = ep.drill;
      if (used.has(ep.id) || d?.questionType !== type || d?.difficulty !== diff) continue;
      if (!(d.listening?.audioUrl ?? ep.audioUrl)) continue;
      const answered = answerLines(ep);
      const lines = answered.length >= MIN_SENTENCES ? answered : spokenLines(ep);
      if (lines.length >= MIN_SENTENCES) {
        return { ep, lines: lines.slice(0, MAX_SENTENCES), aimed: answered.length >= MIN_SENTENCES };
      }
    }
  }
  return null;
}

type TimedWord = { word: string; start: number; end: number };

/** Every display token of each line, timed from the aligned script words. */
/** Where each answer was said: the line that carried it, and a replay window. */
type Clip = { from: number; to: number; text: string; term: string };

/**
 * One replay per located answer, for the step's "Hear it again" round. Unlike
 * the dictation lines, nothing is filtered for length or numbers here — a
 * phone number is exactly what a reader wants to hear a second time.
 */
function answerClips(ep: Episode, script: { start: number; end: number }[], times: (number | null)[]) {
  const transcript: string = ep.drill.listening.transcript;
  const evidence: Record<string, string | string[]> = {};
  for (const item of ep.drill?.group?.items ?? []) {
    if (item.evidence) evidence[String(item.number)] = item.evidence;
  }
  const sentences = splitSentences(transcript);
  const timeAt = (offset: number) => {
    const i = script.findIndex((w) => w.end > offset);
    return i >= 0 ? times[i] : null;
  };
  const clips: Record<string, Clip> = {};
  for (const a of locateAnswers({ transcript, answers: ep.drill.answers ?? {}, evidence })) {
    const s = sentences[a.sentence];
    if (!s) continue;
    const label = /^([A-Z][A-Za-z .'-]{0,30}):\s*/.exec(s.text.trimStart());
    if (label && /narrator/i.test(label[1])) continue;
    const start = timeAt(s.start + (s.text.length - s.text.trimStart().length) + (label?.[0].length ?? 0));
    const next = script.findIndex((w) => w.start >= s.end);
    const end = next >= 0 ? times[next] : null;
    if (start === null || start === undefined) continue;
    const text = s.text.trim().slice(label?.[0].length ?? 0).trim();
    clips[String(a.question)] = {
      from: Number(Math.max(0, start - 0.4).toFixed(2)),
      to: Number(Math.min(end ?? start + 8, start + 12).toFixed(2)),
      text,
      term: a.term,
    };
  }
  return clips;
}

function timeLines(ep: Episode, lines: Line[]) {
  const transcript: string = ep.drill.listening.transcript;
  const url: string = ep.drill.listening.audioUrl ?? ep.audioUrl;
  mkdirSync(CACHE, { recursive: true });
  // --fresh: the recording was re-rendered, so the cached Whisper words are for the old audio.
  if (args.includes("--fresh")) rmSync(join(CACHE, `${ep.id}.json`), { force: true });
  const mp3 = join(CACHE, `${ep.id}.mp3`);
  const cached = existsSync(join(CACHE, `${ep.id}.json`));
  if (!cached && !existsSync(mp3)) execFileSync("curl", ["-sL", "-o", mp3, url], { maxBuffer: 64 * 1024 * 1024 });
  const heard = whisperWords(mp3, { model, cacheDir: CACHE });
  rmSync(mp3, { force: true });

  const script = scriptWords(transcript);
  const times = timeLine(script, heard);
  const clips = answerClips(ep, script, times);

  const sentences = lines.map((line) => {
    const words: TimedWord[] = [];
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line.text))) {
      const at = line.start + m.index;
      // The first script word that starts inside this token ("£50," → "50").
      const wi = script.findIndex((w) => w.start >= at && w.start < at + m![0].length);
      const t = wi >= 0 ? times[wi] : null;
      words.push({ word: m[0], start: t ?? NaN, end: NaN });
    }
    // A token with no script word (a lone "—") borrows its neighbour's time.
    for (let i = 0; i < words.length; i++) {
      if (Number.isNaN(words[i].start)) words[i].start = i > 0 ? words[i - 1].start : NaN;
    }
    for (let i = words.length - 1; i >= 0; i--) {
      if (Number.isNaN(words[i].start)) words[i].start = words[i + 1]?.start ?? 0;
    }
    // A word ends where the next begins; the last runs until the next script
    // word is said, capped so a reading-time pause is not replayed as silence.
    const after = script.findIndex((w) => w.start >= line.end);
    const nextAt = after >= 0 ? times[after] : null;
    for (let i = 0; i < words.length; i++) {
      const next = i + 1 < words.length ? words[i + 1].start : null;
      const last = words[i].start + 1.2;
      words[i].end = Number(Math.min(next ?? nextAt ?? last, last).toFixed(2));
      words[i].start = Number(words[i].start.toFixed(2));
    }
    return {
      speaker: line.speaker || null,
      start: words[0].start,
      end: words[words.length - 1].end,
      text: line.text,
      words,
    };
  });
  return { sentences, clips };
}

// Only drills the app serves: an episode file that is not in the index (a
// rewrite still in review) cannot be opened by the drill page.
const published = new Set((index as { id: string }[]).map((r) => r.id));
// Challenge has no map, plan or diagram drills: they need a picture, and the
// page prints "[Map not available]" when one is missing.
const PICTURE_TYPES = new Set(["map_labeling", "diagram_labeling", "plan_labeling"]);
const eps = (loadEpisodes() as Episode[]).filter(
  (e) => published.has(e.id) && e.drill?.listening?.transcript && !PICTURE_TYPES.has(e.drill?.questionType),
);

/** Every line a day could dictate, answer-carrying ones first flagged. */
function candidates(ep: Episode) {
  const answered = new Set(answerLines(ep).map((l) => l.start));
  const transcript: string = ep.drill?.listening?.transcript ?? "";
  return splitSentences(transcript)
    .map((sent) => toLine(transcript, sent))
    .filter((l): l is Line => l !== null)
    .map((l, i) => ({ n: i + 1, speaker: l.speaker, text: l.text, answer: answered.has(l.start), start: l.start, end: l.end }));
}

function buildDay(day: number, ep: Episode, lines: Line[], aimed: boolean) {
  const { sentences, clips } = timeLines(ep, lines);
  if (sentences.some((s) => !(s.end > s.start))) {
    console.error(`  ✗ day ${day}: ${ep.id} did not align — try --model=small`);
    process.exit(1);
  }
  return {
    day,
    drillId: ep.id,
    questionType: ep.drill.questionType,
    difficulty: ep.drill.difficulty,
    audioUrl: ep.drill.listening.audioUrl ?? ep.audioUrl,
    /** True when every sentence carries an answer; false for letter-key drills. */
    aimed,
    sentences,
    /** Question number → the line that carried its answer, for "Hear it again". */
    clips,
  };
}

const say = (d: { day: number; drillId: string; sentences: unknown[]; aimed: boolean }) =>
  console.log(`  ✓ day ${String(d.day).padStart(2)}  ${d.drillId.padEnd(40)} ${d.sentences.length} sentences${d.aimed ? "" : " (spread)"}`);

const findEp = (id: string) => {
  const ep = eps.find((e) => e.id === id);
  if (!ep) {
    console.error(`  ✗ ${id}: not a published listening drill with a transcript that Challenge can use`);
    process.exit(1);
  }
  return ep;
};

const candidatesOf = flag("candidates");
const oneDay = Number(flag("day")) || 0;

if (candidatesOf) {
  // Fast: no audio, no Whisper. The admin lists these next to the recording.
  console.log(JSON.stringify(candidates(findEp(candidatesOf))));
} else if (oneDay) {
  const plan = JSON.parse(readFileSync(OUT, "utf8")) as { model: string; days: { day: number; drillId: string }[] };
  const at = plan.days.findIndex((d) => d.day === oneDay);
  if (at < 0) {
    console.error(`  ✗ day ${oneDay} is not in the plan`);
    process.exit(1);
  }
  const ep = findEp(flag("drill") || plan.days[at].drillId);
  const all = candidates(ep);
  const wanted = flag("lines");
  let lines: Line[];
  let aimed: boolean;
  if (wanted) {
    const ns = wanted.split(",").map(Number);
    const bad = ns.find((n) => !all.some((c) => c.n === n));
    if (bad !== undefined) {
      console.error(`  ✗ line ${bad} is not a candidate for ${ep.id}`);
      process.exit(1);
    }
    if (ns.length < MIN_SENTENCES || ns.length > MAX_SENTENCES) {
      console.error(`  ✗ pick ${MIN_SENTENCES}–${MAX_SENTENCES} lines, got ${ns.length}`);
      process.exit(1);
    }
    const chosen = all.filter((c) => ns.includes(c.n));
    lines = chosen;
    aimed = chosen.every((c) => c.answer);
  } else {
    const answered = answerLines(ep);
    const auto = answered.length >= MIN_SENTENCES ? answered : spokenLines(ep);
    if (auto.length < MIN_SENTENCES) {
      console.error(`  ✗ ${ep.id} has too few usable lines for a dictation`);
      process.exit(1);
    }
    lines = auto.slice(0, MAX_SENTENCES);
    aimed = answered.length >= MIN_SENTENCES;
  }
  const built = buildDay(oneDay, ep, lines, aimed);
  plan.days[at] = built;
  writeFileSync(OUT, `${JSON.stringify(plan, null, 2)}\n`);
  say(built);
  console.log(`Updated day ${oneDay} in content/roadmap/daily-listening.json`);
} else {
  const used = new Set<string>();
  const days: unknown[] = [];
  for (let day = 1; day <= DAYS; day++) {
    const chosen = pick(eps, day, used);
    if (!chosen) {
      console.error(`  ✗ day ${day}: no drill left for ${TYPES[(day - 1) % TYPES.length]}`);
      process.exit(1);
    }
    used.add(chosen.ep.id);
    const built = buildDay(day, chosen.ep, chosen.lines, chosen.aimed);
    days.push(built);
    say(built);
  }
  writeFileSync(OUT, `${JSON.stringify({ model, days }, null, 2)}\n`);
  console.log(`Wrote ${days.length} day(s) to content/roadmap/daily-listening.json`);
}
