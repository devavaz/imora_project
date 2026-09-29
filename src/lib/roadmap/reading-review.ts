/**
 * What the daily Challenge's Reading step shows after Check, worked out from
 * the live drill.
 *
 * Two things, both anchored in the passage's own words:
 *
 * - **find** — for each question, the stretch of the passage that proves its
 *   answer. Authored `evidence` where the drill has it (every letter-key type
 *   does); otherwise the answer itself, which completion answers copy
 *   verbatim from the passage. A NOT GIVEN key has no proof, and its evidence
 *   is the near miss — flagged, so the page never presents it as proof.
 * - **pairs** — "same meaning" questions: a question's idea in the question's
 *   words, and three passage lines to choose from, one of which says it.
 *   Recognising a paraphrase is the skill IELTS Reading tests, and every
 *   question the student just answered is an authored pair of exactly that.
 *
 * Pure, so the plan script can hold a drill to the same rules the page uses.
 * Nothing here searches for a *likely* sentence — `docs/drills.md` measured
 * that as wrong more often than right. A question the passage cannot be shown
 * to answer is left out rather than guessed.
 */

import { answerVariants, expandEvidence, isLabelAnswer } from "@/lib/listening/answer-locate";
import type { AnswerValue, QuestionGroup, ReadingPassage } from "@/lib/drills-wire";

/** Where one question's answer sits: a paragraph, and a span of its text. */
export interface FoundSpan {
  paragraph: number;
  from: number;
  to: number;
  /** The key is NOT GIVEN: the span is the closest the passage comes, not proof. */
  nearMiss?: boolean;
}

export interface SameMeaning {
  question: number;
  /** The idea, in the question's words. */
  statement: string;
  /** Three passage lines; `answer` is the one that says it. */
  options: string[];
  answer: number;
}

export interface ReadingReview {
  find: Record<number, FoundSpan>;
  pairs: SameMeaning[];
}

const MAX_PAIRS = 4;

/** Same length as the input, so an index into it is an index into the passage. */
function fold(s: string): string {
  return s.toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-");
}

function locate(paragraphs: { text: string }[], term: string): FoundSpan | null {
  const needle = fold(term.trim());
  if (needle.length < 2) return null;
  for (let p = 0; p < paragraphs.length; p++) {
    const hay = fold(paragraphs[p].text ?? "");
    let at = hay.indexOf(needle);
    // A short answer ("tarn") must be a word, not the inside of one ("tarnish").
    while (at >= 0) {
      const before = hay[at - 1];
      const after = hay[at + needle.length];
      const edge = (c: string | undefined) => c === undefined || !/[a-z0-9]/.test(c);
      if (edge(before) && edge(after)) return { paragraph: p, from: at, to: at + needle.length };
      at = hay.indexOf(needle, at + 1);
    }
  }
  return null;
}

/** The whole sentence a span sits in. */
export function sentenceAt(text: string, from: number, to: number): string {
  let start = 0;
  const ends = /[.!?]["')\]]?\s+/g;
  let m: RegExpExecArray | null;
  while ((m = ends.exec(text)) && m.index + m[0].length <= from) start = m.index + m[0].length;
  ends.lastIndex = Math.max(to, start);
  const next = ends.exec(text);
  const end = next ? next.index + next[0].trimEnd().length : text.length;
  return text.slice(start, end).trim();
}

function firstFound(paragraphs: { text: string }[], terms: string[]): FoundSpan | null {
  for (const t of terms) {
    const span = locate(paragraphs, t);
    if (span) return span;
  }
  return null;
}

const keyOf = (answers: Record<number, AnswerValue>, q: number) => answers[q] ?? (answers as Record<string, AnswerValue>)[String(q)];

/** Deterministic shuffle, so a re-render or a retry deals the same order. */
function shuffle<T>(list: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const j = (h >>> 0) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const BLANK = /(?:\b\d+\s*)?_{2,}|\[\d+\]/;

/**
 * The sentence a completion question asks the reader to finish.
 *
 * Most drills put it on the item ("Traditional models are based on
 * mathematical _____"). Notes, tables and summaries drawn as one block keep it
 * in `group.context` instead, with the number in the gap ("…greatest in
 * 2_____ but smallest in herbivores"), and the item's prompt is only a hint
 * ("animal group with the greatest daily sleep need"). Showing the hint alone
 * would ask a different question from the one the key answers.
 */
export function promptFor(group: QuestionGroup, item: { number: number; prompt: string }): string {
  if (BLANK.test(item.prompt ?? "")) return item.prompt;
  const context = (group as { context?: string }).context;
  if (context) {
    const gap = new RegExp(`(^|[^\\d])${item.number}\\s*_{2,}`);
    const line = context.split("\n").find((l) => gap.test(l));
    if (line) {
      // A summary is one paragraph with several gaps on a line; the question
      // is the sentence that holds this one, not its neighbours' blanks.
      const sentence = line.split(/(?<=[.!?])\s+/).find((part) => gap.test(part)) ?? line;
      return sentence.replace(/^[\s•\-–*]+/, "").replace(/\s+([.,;:!?])/g, "$1").trim();
    }
  }
  return item.prompt ?? "";
}

const COMPLETION = new Set([
  "sentence_completion",
  "summary_completion",
  "note_completion",
  "table_completion",
  "flow_chart_completion",
]);

export function buildReadingReview(input: {
  id: string;
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  passage: Pick<ReadingPassage, "paragraphs">;
}): ReadingReview {
  const { group, answers, id } = input;
  const paragraphs = input.passage.paragraphs.map((p) => ({ text: p.spacer ? "" : (p.text ?? "") }));
  const [lo, hi] = group.range;
  const choice = (label: string) => group.choices?.find((c) => c.label === label)?.text;

  const find: Record<number, FoundSpan> = {};
  /** Statement ↔ proving line, before distractors are dealt. */
  const candidates: { question: number; statement: string; line: string }[] = [];

  for (let q = lo; q <= hi; q++) {
    const key = keyOf(answers, q);
    if (key === undefined) continue;
    // "Choose TWO" is one item covering several numbers, with one quote per letter.
    const item = group.items.find((i) => i.number === q) ?? (group.type === "multiple_choice_multi" ? group.items[0] : undefined);
    const quotes = item?.evidence ? expandEvidence(item.evidence) : [];
    const keyText = Array.isArray(key) ? key : [key];
    const notGiven = keyText.some((k) => /^not given$/i.test(String(k).trim()));

    let span: FoundSpan | null = null;
    if (group.type === "multiple_choice_multi" && Array.isArray(item?.evidence)) {
      // Question q is the (q - lo)th correct letter; its quote is the same slot.
      const slot = q - lo;
      span = firstFound(paragraphs, expandEvidence(item.evidence[slot] ?? item.evidence[0]));
    } else if (quotes.length) {
      span = firstFound(paragraphs, quotes);
    } else if (!isLabelAnswer(key)) {
      span = firstFound(paragraphs, answerVariants(key));
    }
    if (!span) continue;
    find[q] = notGiven ? { ...span, nearMiss: true } : span;
    if (notGiven) continue;

    const line = sentenceAt(input.passage.paragraphs[span.paragraph].text, span.from, span.to);
    const answer = answerVariants(key)[0] ?? "";
    let statement = "";
    switch (group.type) {
      case "true_false_not_given":
      case "yes_no_not_given":
        if (/^(true|yes)$/i.test(answer)) statement = item?.prompt ?? "";
        break;
      case "matching_features":
      case "matching_information":
        statement = item?.prompt ?? "";
        break;
      case "matching_sentence_endings":
        statement = item?.prompt && choice(answer) ? `${item.prompt} ${choice(answer)}` : "";
        break;
      case "multiple_choice":
        statement = item?.options?.find((o) => o.label === answer)?.text ?? "";
        break;
      case "multiple_choice_multi": {
        const letters = Array.isArray(key) ? key : [key];
        statement = choice(String(letters[q - lo] ?? letters[0])) ?? "";
        break;
      }
      case "matching_headings":
        statement = choice(answer) ?? "";
        break;
      default:
        if (COMPLETION.has(group.type) && item) {
          const line = promptFor(group, item);
          if (BLANK.test(line)) statement = line.replace(BLANK, answer).replace(/\s+/g, " ").trim();
        }
    }
    statement = statement.trim();
    if (statement.split(/\s+/).length >= 4 && line.split(/\s+/).length >= 5) {
      candidates.push({ question: q, statement, line });
    }
  }

  // One pair per proving line: two questions on the same sentence would make
  // each other's right answer.
  const byLine = new Map<string, (typeof candidates)[number]>();
  for (const c of candidates) if (!byLine.has(c.line)) byLine.set(c.line, c);
  const chosen = [...byLine.values()].slice(0, MAX_PAIRS);

  // Distractors are other lines of the same passage: the other pairs' proofs
  // first, then any sentence of reading length.
  const sentences = paragraphs
    .flatMap((p) => p.text.split(/(?<=[.!?]["')\]]?)\s+/))
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 8);
  const pool = [...new Set([...byLine.keys(), ...sentences])];

  const pairs: SameMeaning[] = chosen.map((c) => {
    const others = shuffle(
      pool.filter((l) => l !== c.line),
      `${id}:${c.question}:d`,
    ).slice(0, 2);
    const options = shuffle([c.line, ...others], `${id}:${c.question}`);
    return { question: c.question, statement: c.statement, options, answer: options.indexOf(c.line) };
  });

  return { find, pairs: pairs.filter((p) => p.options.length === 3) };
}

/* ───────────────────────── the short read ───────────────────────── */

type ReviewInput = Parameters<typeof buildReadingReview>[0];

/**
 * The daily step's text: the shortest run of consecutive paragraphs that holds
 * `count` questions whose answers can be shown in it, and those questions.
 *
 * A whole passage and its seven questions is a test paper; a daily rep is one
 * or two paragraphs and three questions. Both come from the drill as authored —
 * nothing is rewritten, only less of it is shown.
 */
export function shortRead(
  input: ReviewInput,
  { maxWords = 170, count = 3 } = {},
): { paragraphs: number[]; questions: number[] } | null {
  const { find } = buildReadingReview(input);
  const paras = input.passage.paragraphs;
  const words = paras.map((p) => (p.spacer ? 0 : (p.text ?? "").split(/\s+/).filter(Boolean).length));
  let best: { from: number; to: number; words: number; questions: number[] } | null = null;
  for (let i = 0; i < paras.length; i++) {
    let total = 0;
    for (let j = i; j < paras.length; j++) {
      total += words[j];
      if (total > maxWords) break;
      const inside = Object.entries(find)
        .filter(([, span]) => span.paragraph >= i && span.paragraph <= j)
        .map(([q]) => Number(q))
        .sort((a, b) => a - b);
      if (inside.length >= count && (!best || total < best.words)) {
        best = { from: i, to: j, words: total, questions: inside.slice(0, count) };
      }
    }
  }
  if (!best) return null;
  return {
    paragraphs: Array.from({ length: best.to - best.from + 1 }, (_, k) => best!.from + k),
    questions: best.questions,
  };
}

/** The drill cut down to the short read: its paragraphs, its questions, their keys. */
export function trimToShortRead(input: ReviewInput, pick: { paragraphs: number[]; questions: number[] }): ReviewInput {
  const keep = new Set(pick.questions);
  const answers: Record<number, AnswerValue> = {};
  for (const q of pick.questions) {
    const key = keyOf(input.answers, q);
    if (key !== undefined) answers[q] = key;
  }
  // Ten sentence endings for three sentences is a list to wade through, not a
  // choice. Keep every right one and the first wrong ones, in the drill's order.
  let choices = input.group.choices;
  if (choices && choices.length > MAX_CHOICES) {
    const right = new Set(Object.values(answers).flatMap((k) => (Array.isArray(k) ? k : [k])).map(String));
    let spare = MAX_CHOICES - choices.filter((c) => right.has(c.label)).length;
    choices = choices.filter((c) => right.has(c.label) || spare-- > 0);
  }
  return {
    id: input.id,
    group: { ...input.group, choices, items: input.group.items.filter((i) => keep.has(i.number)) },
    answers,
    // Spacer rows go here, before any span is measured, so a span's paragraph
    // index is an index into exactly what the page draws.
    passage: { paragraphs: pick.paragraphs.map((i) => input.passage.paragraphs[i]).filter((p) => !p.spacer) },
  };
}

const MAX_CHOICES = 6;

/** One question as the page draws it — never with its answer. */
export interface ShortQuestion {
  number: number;
  prompt: string;
  /** Typed (completion, short answer) or picked from `options`. */
  kind: "text" | "choice";
  options?: { label: string; text: string }[];
  /** Typed only: the instructions' word limit, e.g. "Up to two words". */
  limit?: string;
}

const VERDICTS: Record<string, string[]> = {
  true_false_not_given: ["TRUE", "FALSE", "NOT GIVEN"],
  yes_no_not_given: ["YES", "NO", "NOT GIVEN"],
};

export function shortQuestions(group: QuestionGroup): ShortQuestion[] {
  const limit = /no more than (\w+) words?/i.exec(group.instructions ?? "")?.[1]?.toLowerCase();
  return group.items
    .filter((i) => !i.example)
    .map((raw) => {
      const item = { ...raw, prompt: promptFor(group, raw) };
      const verdicts = VERDICTS[group.type];
      if (verdicts) {
        return { number: item.number, prompt: item.prompt, kind: "choice", options: verdicts.map((v) => ({ label: v, text: v })) };
      }
      const options = item.options?.length ? item.options : group.choices;
      if (options?.length) return { number: item.number, prompt: item.prompt, kind: "choice", options };
      return {
        number: item.number,
        prompt: item.prompt,
        kind: "text",
        limit: limit ? `Up to ${limit} word${limit === "one" ? "" : "s"}` : undefined,
      };
    });
}
