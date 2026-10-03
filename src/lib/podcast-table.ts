// Pure helpers for the podcast table exercise: parse the pipe table, find a
// phrase in the karaoke timings, and check an authored table against its
// transcript. No `server-only` — the client component and the test both use it.

import type { PodcastTableExercise } from "@/data/bbc/table-exercise";
import type { TimedTranscript } from "@/data/bbc/timings";
import { parseTurns } from "@/data/bbc/transcript";
import type { QuestionGroup } from "@/lib/drills-wire";

const BLANK = /(\d+)_{5}/g;

export type TableCell = Array<{ text: string } | { blank: number }>;

function parseCell(raw: string): TableCell {
  const parts: TableCell = [];
  let last = 0;
  for (const m of raw.matchAll(BLANK)) {
    if (m.index > last) parts.push({ text: raw.slice(last, m.index) });
    parts.push({ blank: Number(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < raw.length) parts.push({ text: raw.slice(last) });
  return parts;
}

export function parseTable(context: string) {
  const lines = context.split("\n");
  const title = lines.find((l) => l.trim() && !l.includes("|")) ?? "";
  const rows = lines.filter((l) => l.includes("|")).map((l) => l.split("|").map((c) => parseCell(c.trim())));
  const [header = [], ...body] = rows;
  return { title, header, body };
}

/**
 * Lower-case words only: punctuation, quotes and case never decide a match.
 * A number keeps its decimal point and thousands comma ("1.5", "30,000"), so
 * "$1.5 billion" is not read as containing the answer "5".
 */
export const words = (s: string): string[] =>
  s.toLowerCase().replace(/[’']/g, "").match(/\d+(?:[.,]\d+)*|[a-z0-9]+/g) ?? [];

/**
 * Start time (s) of a transcript phrase in the karaoke timings, or null.
 * Whisper mishears rare words ("ameliorated" → "humiliated"), so an exact run
 * is tried first and a window that still matches most of the phrase second.
 */
export function locate(timings: TimedTranscript | null, phrase: string): number | null {
  if (!timings) return null;
  // Whisper splits "5,000" into "5" + ",000"; glue the tail back on, then
  // tokenise exactly as the phrase is, one start time per token.
  const heard: Array<{ token: string; start: number }> = [];
  const pieces: Array<{ word: string; start: number }> = [];
  for (const w of timings.segments.flatMap((s) => s.words)) {
    const last = pieces[pieces.length - 1];
    if (last && /^[.,]\d/.test(w.word.trim())) last.word += w.word.trim();
    else pieces.push({ word: w.word, start: w.start });
  }
  for (const p of pieces) for (const token of words(p.word)) heard.push({ token, start: p.start });
  const flat = heard.map((h) => h.token);
  const target = words(phrase);
  const n = target.length;
  if (!n || heard.length < n) return null;

  let best = -1;
  let bestScore = 0;
  for (let i = 0; i + n <= heard.length; i++) {
    let hits = 0;
    for (let j = 0; j < n; j++) if (flat[i + j] === target[j]) hits++;
    if (hits > bestScore) {
      bestScore = hits;
      best = i;
      if (hits === n) break;
    }
  }
  return best >= 0 && bestScore / n >= 0.6 ? heard[best].start : null;
}

const isNumber = (w: string) => /^\d+(?:[.,]\d+)*$/.test(w);

/** Does `answer` fit an IELTS word limit such as "ONE WORD AND/OR A NUMBER"? */
export function fitsWordLimit(answer: string, limit: string): boolean {
  const w = words(answer);
  const l = limit.toUpperCase();
  if (l.includes("AND/OR A NUMBER")) return w.length <= 2 && w.filter((x) => !isNumber(x)).length <= 1;
  if (l.includes("TWO WORDS")) return w.length <= 2;
  if (l.includes("THREE WORDS")) return w.length <= 3;
  return w.length <= 1;
}

/** The exact instruction a real paper prints for a table task. */
export const ieltsInstructions = (wordLimit: string) =>
  `Complete the table below.\nWrite ${wordLimit} for each answer.`;

/** Words IELTS never makes an answer: a gap always tests a content word or a number. */
const FUNCTION_WORDS = new Set(
  "a an the and or but of to in on at by for with from as is are was were be it this that these those".split(" "),
);

/** Words between two answers: below this a student cannot write one and catch the next. */
const MIN_GAP_WORDS = 12;
/** A row may share this many words in a row with the audio, no more — IELTS tests paraphrase. */
const MAX_COPIED_RUN = 5;

/**
 * The transcript as words, with each speaker label's words flagged. Labels stay
 * in the stream — so word distances (the gap between two answers) count them as
 * they always have — but a quote may run across them: "I'll start with football.
 * / Rugby" matches "…football. Finn: Rugby…", once speaker names were added.
 */
function spokenWithLabels(transcript: string) {
  const tokens: string[] = [];
  const label: boolean[] = [];
  for (const line of transcript.split("\n")) {
    const all = words(line);
    const speech = words(stripLabels(line));
    const n = Math.max(0, all.length - speech.length);
    all.forEach((w, i) => {
      tokens.push(w);
      label.push(i < n);
    });
  }
  return { tokens, label };
}

/** A quote with its speaker labels taken out ("the club.\nNeil: Ours was…"). */
const stripLabels = (text: string) => parseTurns(text).map((t) => t.text).join(" ");

/** Stream positions of each word of `needle`, matched skipping label words; null if absent. */
function findSpoken(tokens: string[], label: boolean[], needle: string[], from = 0): number[] | null {
  if (!needle.length) return null;
  for (let i = from; i < tokens.length; i++) {
    if (tokens[i] !== needle[0]) continue;
    const hit = [i];
    for (let j = i + 1; j < tokens.length && hit.length < needle.length; j++) {
      // A label word matches when the quote has it ("…on the go.\nSpeaker 1")
      // and is stepped over when it does not.
      if (tokens[j] === needle[hit.length]) hit.push(j);
      else if (!label[j]) break;
    }
    if (hit.length === needle.length) return hit;
  }
  return null;
}

const indexOfPhrase = (haystack: string[], needle: string[]) => {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
};

/**
 * Everything that makes a table worth a student's time, as a list of problems
 * (empty = good). `timings` is optional: they are an authoring cache, so the
 * Play-button check only runs where they exist.
 */
export function checkTable(
  ex: PodcastTableExercise,
  transcript: string,
  timings: TimedTranscript | null = null,
): string[] {
  const errs: string[] = [];
  const { title, header, body } = parseTable(ex.context);
  const { tokens: spoken, label } = spokenWithLabels(transcript);

  // Wording a real paper uses
  if (ex.instructions !== ieltsInstructions(ex.wordLimit))
    errs.push(`instructions must read exactly: ${JSON.stringify(ieltsInstructions(ex.wordLimit))}`);

  // Shape
  if (!title) errs.push("no title line");
  if (header.length < 2) errs.push("header row needs at least 2 columns");
  // A beginner table sits on a three-minute episode about one expression:
  // fewer facts to test, so fewer rows and blanks, never fewer rules.
  const beginner = ex.section === 1;
  const [minBlanks, maxBlanks] = beginner ? [3, 5] : [4, 8];
  if (![1, 3, 4].includes(ex.section)) errs.push(`section must be 1, 3 or 4, got ${ex.section}`);
  if (body.length < minBlanks) errs.push(`only ${body.length} data rows — a table needs at least ${minBlanks}`);
  if (body.some((r) => r.length !== header.length)) errs.push("rows do not all have the same number of columns");

  // Blanks
  const blanks = body.flat().flatMap((c) => c.flatMap((p) => ("blank" in p ? [p.blank] : [])));
  const numbers = [...blanks].sort((a, b) => a - b);
  if (numbers.length < minBlanks || numbers.length > maxBlanks)
    errs.push(`${numbers.length} blanks — use ${minBlanks} to ${maxBlanks}`);
  if (numbers.some((n, i) => n !== i + 1)) errs.push(`blank numbers must run 1..${numbers.length} once each, got ${numbers.join(",")}`);
  if (body.some((r) => r.flat().filter((p) => "blank" in p).length > 1 && r.some((c) => c.filter((p) => "blank" in p).length > 1)))
    errs.push("a cell holds more than one blank");
  if (!body.some((r) => !r.flat().some((p) => "blank" in p))) errs.push("no fully pre-filled row — show the student the shape first");
  if (body.every((r) => r.flat().some((p) => "blank" in p))) errs.push("every row has a blank");
  if (Object.keys(ex.answers).sort().join() !== numbers.map(String).sort().join()) errs.push("answers do not match the blanks");
  if (Object.keys(ex.evidence).sort().join() !== numbers.map(String).sort().join()) errs.push("evidence does not match the blanks");

  // Text the student can read must not hand over an answer
  const visible = words([title, ...header.flat().flatMap((c) => ("text" in c ? [c.text] : [])),
    ...body.flat().flatMap((c) => c.flatMap((p) => ("text" in p ? [p.text] : [])))].join(" "));

  // Each row as the student reads it, answer filled in, to catch copied audio
  const rowText = (row: TableCell[], n: number) =>
    words(row.map((c) => c.map((p) => ("text" in p ? p.text : p.blank === n ? (ex.answers[n]?.[0] ?? "") : "")).join("")).join(" "));
  const longestSharedRun = (a: string[], b: string[]) => {
    let best = 0;
    for (let i = 0; i < a.length; i++)
      for (let j = 0; j < b.length; j++) {
        let k = 0;
        while (i + k < a.length && j + k < b.length && a[i + k] === b[j + k]) k++;
        best = Math.max(best, k);
      }
    return best;
  };

  const seen = new Set<string>();
  let previousAt = -1;
  for (const n of numbers) {
    const tag = `Q${n}`;
    const accepted = ex.answers[n] ?? [];
    const evidence = ex.evidence[n] ?? "";
    if (!accepted.length) { errs.push(`${tag}: no accepted answer`); continue; }
    const main = accepted[0];

    if (!fitsWordLimit(main, ex.wordLimit)) errs.push(`${tag}: "${main}" breaks the limit "${ex.wordLimit}"`);
    const key = words(main).join(" ");
    if (seen.has(key)) errs.push(`${tag}: same answer as another question`);
    seen.add(key);
    if (words(main).every((w) => visible.includes(w))) errs.push(`${tag}: "${main}" is already printed in the table`);
    if (words(main).every((w) => FUNCTION_WORDS.has(w))) errs.push(`${tag}: "${main}" is a function word — test a content word or number`);

    const ev = words(stripLabels(evidence));
    if (ev.length < 4) errs.push(`${tag}: evidence is too short to find — quote a full phrase`);
    const hit = findSpoken(spoken, label, ev);
    if (!hit) { errs.push(`${tag}: evidence "${evidence}" is not word-for-word in the transcript`); continue; }
    const at = hit[0];
    const inEvidence = indexOfPhrase(ev, words(main));
    if (inEvidence < 0) errs.push(`${tag}: evidence does not contain the answer "${main}"`);
    if (findSpoken(spoken, label, ev, at + 1)) errs.push(`${tag}: evidence appears twice in the transcript`);
    // IELTS rule: answers are heard in the order they are numbered, with time to write each
    const answerAt = hit[Math.max(0, inEvidence)];
    if (answerAt < previousAt) errs.push(`${tag}: is heard before Q${n - 1} — number the blanks in the order they are spoken`);
    else if (previousAt >= 0 && answerAt - previousAt < MIN_GAP_WORDS)
      errs.push(`${tag}: only ${answerAt - previousAt} words after Q${n - 1} — too close to write both`);
    previousAt = answerAt;

    const row = body.find((r) => r.some((c) => c.some((p) => "blank" in p && p.blank === n)));
    const window = spoken.slice(Math.max(0, answerAt - 25), answerAt + 25);
    if (row && longestSharedRun(rowText(row, n), window) > MAX_COPIED_RUN)
      errs.push(`${tag}: the row copies the audio word for word — paraphrase it`);

    if (timings && locate(timings, evidence) === null) errs.push(`${tag}: Play button cannot find this phrase in the timings`);
  }
  return errs;
}

/**
 * A table as the exam's own question renderer draws it: the pipe skeleton is
 * already the drill format, so `CdQuestions` prints it like any table drill.
 * Carries no answers — the key stays on the server until the student checks.
 */
export function tableGroup(ex: PodcastTableExercise): QuestionGroup {
  const numbers = Object.keys(ex.answers).map(Number).sort((a, b) => a - b);
  return {
    range: [numbers[0], numbers[numbers.length - 1]],
    type: "table_completion",
    instructions: ex.instructions,
    wordLimit: ex.wordLimit,
    context: ex.context,
    items: numbers.map((number) => ({ number, prompt: "" })),
  };
}
