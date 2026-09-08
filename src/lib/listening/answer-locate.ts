/**
 * Where in the transcript the answer was said.
 *
 * Reading drills highlight the sentence that justifies an answer — authored
 * `evidence` for label answers, the answer text itself for completion types.
 * Listening had no equivalent: review handed the student the whole transcript
 * and a play button, so a missed Q4 in a six-minute recording was a hunt.
 *
 * 1,540 of the 2,488 answers in the TTS corpus are completion answers, which
 * are by definition spoken verbatim, so their sentence can be *derived* rather
 * than authored. The remaining 942 are letter answers (MC, matching, map) with
 * nothing to search for, and they fall back to authored `evidence` exactly as
 * reading does.
 *
 * Pure and transcript-shaped: no React, no audio. `useAnswerAnchors` in the
 * review pane draws what this returns, and `timings.ts` turns an offset into a
 * moment when an alignment exists.
 */

/** A located answer: the sentence that contains it, and where inside it. */
export interface AnswerAnchor {
  question: number;
  /** Index into the transcript's sentence list. */
  sentence: number;
  /** Character offsets of the matched term within the whole transcript. */
  start: number;
  end: number;
  /** The sentence text, for rendering. */
  text: string;
  /** The exact raw substring that matched — what a renderer highlights. */
  term: string;
  /** How the anchor was found — derived from the key, or from authored evidence. */
  via: "answer" | "evidence";
}

const SENTENCE_END = /([.!?…])\s+/g;

/**
 * Split a transcript into sentences while keeping every character's offset.
 *
 * Speaker labels stay attached to the sentence that follows them ("Receptionist:
 * Good morning"), because the label is what makes a highlighted line readable
 * on its own. Splitting them off produced one-word "sentences" that anchored to
 * the wrong turn.
 */
export function splitSentences(transcript: string): { text: string; start: number; end: number }[] {
  const out: { text: string; start: number; end: number }[] = [];
  let cursor = 0;
  for (const line of transcript.split("\n")) {
    const lineStart = cursor;
    cursor += line.length + 1; // + the newline consumed by split
    if (!line.trim()) continue;
    SENTENCE_END.lastIndex = 0;
    let from = 0;
    let m: RegExpExecArray | null;
    while ((m = SENTENCE_END.exec(line))) {
      const to = m.index + m[1].length;
      const text = line.slice(from, to).trim();
      if (text) out.push({ text, start: lineStart + from, end: lineStart + to });
      from = SENTENCE_END.lastIndex;
    }
    const tail = line.slice(from).trim();
    if (tail) out.push({ text: tail, start: lineStart + from, end: lineStart + line.length });
  }
  return out;
}

/**
 * Loose comparison for spoken text.
 *
 * A key is written the way a candidate writes it and the script is written the
 * way it is spoken, so "9.30am" meets "nine thirty", curly quotes meet straight
 * ones, and a hyphen meets a space. Only the cheap half of that is done here —
 * punctuation, case and whitespace — because the expensive half (numbers as
 * words) belongs to the small number of keys that need it and is handled by the
 * variants below.
 */
function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "a / b", "a OR b" and array keys are all alternates the student may write. */
export function answerVariants(value: unknown): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list
    .flatMap((v) => String(v ?? "").split(/\s*\/\s*|\s+OR\s+/i))
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Single letters and verdict words are labels; there is nothing to search for. */
export function isLabelAnswer(value: unknown): boolean {
  const list = Array.isArray(value) ? value : [value];
  return list.every((v) => {
    const t = String(v ?? "").trim().toUpperCase();
    return /^[A-Z]$/.test(t) || ["TRUE", "FALSE", "NOT GIVEN", "YES", "NO"].includes(t);
  });
}

/**
 * Ellipsised evidence — "Despite occupying less than 0.1%… reefs support a
 * quarter" — never appears joined, so each side is searched separately. Short
 * shards are dropped so a stray "and" cannot anchor the whole recording.
 * Mirrors `expandEvidenceTerms` in the drill runner.
 */
export function expandEvidence(evidence: string | string[]): string[] {
  return (Array.isArray(evidence) ? evidence : [evidence]).filter(Boolean).flatMap((raw) => {
    const parts = String(raw).split(/\s*(?:\.\.\.|…)\s*/);
    if (parts.length === 1) return [String(raw).trim()].filter(Boolean);
    return parts
      .map((p) => p.trim().replace(/^[.,;:—-]+|[.,;:]+$/g, "").trim())
      .filter((p) => p.length >= 8);
  });
}

const DIGIT_WORDS: Record<string, string[]> = {
  "0": ["zero", "oh", "o"],
  "1": ["one"], "2": ["two"], "3": ["three"], "4": ["four"],
  "5": ["five"], "6": ["six"], "7": ["seven"], "8": ["eight"], "9": ["nine"],
};
const TENS = ["", "ten", "twenty", "thirty", "forty", "fifty"];
const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
  "sixteen", "seventeen", "eighteen", "nineteen"];

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** "30" → "thirty", "15" → "fifteen". Minutes and small counts only. */
function numberWord(n: number): string | null {
  if (n < 10) return DIGIT_WORDS[String(n)]?.[0] ?? null;
  if (n < 20) return TEENS[n - 10] ?? null;
  if (n < 60) {
    const t = TENS[Math.floor(n / 10)];
    const u = n % 10;
    return u ? `${t} ${DIGIT_WORDS[String(u)][0]}` : t;
  }
  return null;
}

/**
 * How a key is said out loud, as patterns to search for.
 *
 * A reference code is read back letter by letter — "The booking reference is
 * L, X, 4, 8, 2, B" — and a phone number digit by digit, sometimes as words
 * ("zero, seven, seven, zero…"). A key of "LX482B" or "07700 900541" appears
 * nowhere in that transcript as written, so seven Section 1 questions — the
 * number questions, the ones students most want to hear again — anchored
 * nowhere until this existed.
 *
 * Everything returned matches against the *normalised* sentence, where
 * punctuation has already become single spaces.
 */
export function termPatterns(term: string): RegExp[] {
  const norm = normalise(term);
  if (!norm) return [];
  const out: RegExp[] = [new RegExp(escapeRe(norm).replace(/ /g, "\\s+"))];

  const compact = norm.replace(/\s+/g, "");
  // Spelled out one character at a time: "l x 4 8 2 b", "0 7 7 0 0 …".
  if (/\d/.test(compact) && compact.length >= 4 && compact.length <= 14) {
    out.push(new RegExp(compact.split("").map(escapeRe).join("\\s*")));
  }

  // The same digits read as words, with "oh" as well as "zero" for 0.
  if (/^\d+$/.test(compact) && compact.length >= 4 && compact.length <= 14) {
    const alts = compact.split("").map((d) => `(?:${DIGIT_WORDS[d].join("|")})`);
    out.push(new RegExp(alts.join("\\s+")));
  }

  // Clock times: "7.30" and "7:30" are said "seven thirty".
  const time = norm.match(/^(\d{1,2})[.:'\s]?(\d{2})?\s*(am|pm)?$/);
  if (time) {
    const h = numberWord(Number(time[1]));
    const m = time[2] ? Number(time[2]) : 0;
    if (h) {
      if (!time[2] || m === 0) out.push(new RegExp(`${escapeRe(h)}\\s+o\\s*clock`));
      else {
        const mw = numberWord(m);
        if (mw) out.push(new RegExp(`${escapeRe(h)}\\s+${escapeRe(mw)}`));
        if (m === 30) out.push(new RegExp(`half\\s+past\\s+${escapeRe(h)}`));
        if (m === 15) out.push(new RegExp(`quarter\\s+past\\s+${escapeRe(h)}`));
      }
    }
  }
  return out;
}

/**
 * Locate one term, returning the sentence it lands in.
 *
 * The search runs over the *normalised* sentence and maps back onto raw
 * characters, because a key of "Fairchild" has to find "Fairchild —" and
 * "the 9.30" has to find "the 9.30,". The highlight has to land on the
 * original text, so the normalised hit is walked back one character at a time.
 */
function findTerm(
  term: string,
  sentences: { text: string; start: number; end: number }[],
  from = 0,
): { sentence: number; start: number; end: number } | null {
  const patterns = termPatterns(term);
  if (!patterns.length) return null;
  for (let i = from; i < sentences.length; i++) {
    const s = sentences[i];
    const hay = normalise(s.text);
    let hit: { at: number; len: number } | null = null;
    for (const re of patterns) {
      const m = re.exec(hay);
      if (m) { hit = { at: m.index, len: m[0].length }; break; }
    }
    if (!hit) continue;
    let rawStart = -1;
    let rawEnd = s.text.length;
    for (let r = 0; r <= s.text.length; r++) {
      const seen = normalise(s.text.slice(0, r)).length;
      if (rawStart === -1 && seen > hit.at) rawStart = Math.max(0, r - 1);
      if (seen >= hit.at + hit.len) { rawEnd = r; break; }
    }
    if (rawStart === -1) rawStart = 0;
    return { sentence: i, start: s.start + rawStart, end: s.start + rawEnd };
  }
  return null;
}

export interface AnchorInput {
  transcript: string;
  /** question number → the correct answer (text, letter, or a list of either). */
  answers: Record<number | string, unknown>;
  /** question number → authored evidence, for the letter-keyed types. */
  evidence?: Record<number | string, string | string[] | undefined>;
}

/**
 * Anchor every question that can be anchored.
 *
 * Questions are located in ascending order and each search resumes from the
 * previous hit, because a recording visits its answers in question order: a
 * bare "yes" or a repeated place name would otherwise anchor to the first time
 * it was ever said rather than the time it was the answer. When a term cannot
 * be found from there, the search restarts at the top before giving up.
 */
export function locateAnswers({ transcript, answers, evidence }: AnchorInput): AnswerAnchor[] {
  if (!transcript) return [];
  const sentences = splitSentences(transcript);
  const numbers = Object.keys(answers)
    .map(Number)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);

  const found: AnswerAnchor[] = [];
  let cursor = 0;
  for (const q of numbers) {
    const key = answers[q] ?? answers[String(q)];
    const authored = evidence?.[q] ?? evidence?.[String(q)];
    const terms: { term: string; via: AnswerAnchor["via"] }[] = [];
    if (!isLabelAnswer(key)) {
      for (const v of answerVariants(key)) terms.push({ term: v, via: "answer" });
    }
    if (authored) {
      for (const e of expandEvidence(authored)) terms.push({ term: e, via: "evidence" });
    }

    let hit: AnswerAnchor | null = null;
    for (const { term, via } of terms) {
      const at = findTerm(term, sentences, cursor) ?? findTerm(term, sentences, 0);
      if (!at) continue;
      hit = {
        question: q,
        sentence: at.sentence,
        start: at.start,
        end: at.end,
        text: sentences[at.sentence].text,
        term: transcript.slice(at.start, at.end),
        via,
      };
      break;
    }
    if (hit) {
      found.push(hit);
      cursor = hit.sentence;
    }
  }
  return found;
}
