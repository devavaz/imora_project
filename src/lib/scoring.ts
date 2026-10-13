// Deterministic answer scoring for Reading/Listening exams and drills.
// Pure functions — no React, no I/O — so the marking rules are unit-testable.

import type { AnswerValue, QuestionGroup } from "./drills-wire";

// Declared in the wire contract now; re-exported so existing importers
// (`@/lib/scoring` is where most of the app gets it) stay put.
export type { AnswerValue } from "./drills-wire";

/** Case/whitespace-insensitive comparison form of a typed answer. */
export function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Comparison form for free-text answers: `normalize`, plus the things
 * Cambridge's own keys treat as equivalent — a hyphen is a space
 * ("water-fall" / "water fall") and the trailing full stop a candidate types
 * out of habit is not part of the answer.
 *
 * Punctuation inside the answer is the candidate's business, not the key's.
 * A key of "continuous, stable electrical current" used to demand the comma,
 * so a candidate who wrote the same four words without it was marked wrong;
 * "30,000" demanded the separator, so "30000" was wrong. Both sides run
 * through here, so dropping the mark from both is what makes them agree.
 * A comma between digits closes up (a thousands separator is not a word
 * boundary) and any other comma becomes a space.
 */
function comparable(value: string): string {
  return normalize(
    value
      // En and em dashes are the hyphen's typographic siblings, and a keyboard
      // gives a candidate the hyphen: a key printed "1989–90" must accept
      // "1989-90". Folded together, then to a space, as the hyphen already was.
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/-/g, " ")
      // Curly apostrophes are the straight one's typographic sibling: a phone
      // keyboard's smart punctuation types "\u2019" where a key says "'", and a
      // few keys ("island\u2019s stamps") were stored curly against a keyboard
      // that types straight.
      .replace(/[\u2018\u2019\u02bc]/g, "'")
      .replace(/(\d),(\d)/g, "$1$2")
      .replace(/,/g, " ")
      .replace(/\.\s*$/, "")
      // A currency symbol binds to its amount. The key writes the symbol as
      // its own optional group -- `(£) 250` -- which expands to "£ 250", and
      // nobody types the space.
      .replace(/([£$€])\s+/g, "$1"),
  );
}

/** Hard cap on the alternatives one key may expand to. */
const MAX_KEY_VARIANTS = 64;

/**
 * Expand answer-key notation into every accepted spelling.
 *
 * Keys are stored the way the book prints them, and the book's notation is a
 * grammar, not a string: `//` and ` / ` separate whole alternatives,
 * `4/four sides` alternates one word, `(the) harbour` marks a word optional
 * and `waterfall(s)` an optional suffix. Most keys have been expanded into
 * arrays by the content pipeline, but ~200 still carry the notation as one
 * string — and matching that literally marked "harbour" wrong against
 * "(the) harbour / harbor". Every branch is idempotent on a plain key.
 *
 * One shape is deliberately *not* handled: a slash that alternates only part
 * of a compound, as in `3/three(-)dimensional`, which yields "3" and
 * "three-dimensional" but not "3-dimensional". It is not fixable here —
 * `34/thirty-four` is lexically identical and means the opposite (two whole
 * alternatives), so any rule that repairs one breaks the other. Verified
 * against all 6,121 stored keys: the tail-sharing heuristic fixed that single
 * key and broke `34/thirty-four` and `12.00 (pm)/noon/mid-day`. Fix such a key
 * in the content instead, by writing both readings out.
 */
export function expandKey(key: string): string[] {
  const out = new Set<string>();
  const whole = key
    .split(/\s*\/\/\s*|\s+\/\s+/)
    .map((v) => v.trim())
    .filter(Boolean);
  for (const variant of whole.length > 0 ? whole : [key]) {
    for (const v of expandOptional(variant)) {
      for (const w of expandSlashes(v)) {
        const c = comparable(w);
        if (c) out.add(c);
        if (out.size >= MAX_KEY_VARIANTS) return [...out];
      }
    }
  }
  return [...out];
}

/**
 * `(the) harbour` → ["the harbour", "harbour"]; `waterfall(s)` → ["waterfalls", "waterfall"].
 *
 * A group is *attached* — spliced in with no space — only when a real word
 * character sits against it, which is what makes `waterfall(s)` one word.
 * A neighbouring bracket does not count: `(overseas)(student(s'))(tuition)
 * fees` is four words, and treating the `)` as attachment glued them into
 * "overseasstudents'tuition fees", so a candidate who wrote the whole phrase
 * out was marked wrong.
 */
function expandOptional(text: string): string[] {
  const m = /\(([^()]*)\)/.exec(text);
  if (!m) return [text];
  const before = text.slice(0, m.index);
  const after = text.slice(m.index + m[0].length);
  const attached = /[^\s()]$/.test(before) || /^[^\s()]/.test(after);
  const withIt = attached ? `${before}${m[1]}${after}` : `${before} ${m[1]} ${after}`;
  const withoutIt = `${before}${attached ? "" : " "}${after}`;
  return [...expandOptional(withIt), ...expandOptional(withoutIt)];
}

/** `4/four sides` → ["4 sides", "four sides"], one word at a time. */
function expandSlashes(text: string): string[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  let variants: string[][] = [[]];
  for (const token of tokens) {
    const options = token.includes("/") ? token.split("/").filter(Boolean) : [token];
    const next: string[][] = [];
    for (const v of variants) for (const o of options) next.push([...v, o]);
    variants = next.slice(0, MAX_KEY_VARIANTS);
  }
  return variants.map((v) => v.join(" "));
}

/** One typed answer against one key entry (which may carry notation). */
function matchesKey(user: string, key: string): boolean {
  const u = comparable(user);
  if (!u) return false;
  if (u === comparable(key)) return true;
  return expandKey(key).includes(u);
}

/**
 * Score an entire question group, returning the number of marks earned.
 *
 * For `multiple_choice_multi` groups, this avoids the "user picks fewer letters
 * than required" ambiguity: the user's selection is stored as an array mirrored
 * across every qNum in the range, and Cambridge awards 1 mark per correct
 * letter chosen (no full-set requirement). We compute the intersection between
 * the user's set and the correct set.
 *
 * For all other group types, we fall back to per-question grading via
 * `isAnswerCorrect`.
 */
export function scoreGroup(
  group: QuestionGroup,
  userAnswers: Record<number, AnswerValue>,
  correctAnswers: Record<number, AnswerValue>,
): number {
  const [start, end] = group.range;
  const expectedCount = end - start + 1;

  if (group.type === "multiple_choice_multi") {
    const userRaw = userAnswers[start];
    const userArr = Array.isArray(userRaw)
      ? userRaw
      : typeof userRaw === "string" && userRaw.length > 0
        ? [userRaw]
        : [];
    // The key is the union across the whole range. Most books mirror one
    // array onto every number, but ~70 groups store one letter per question
    // (21: "B", 22: "D"); reading only `start` capped those at one mark while
    // the review screen — which already takes the union — showed both ticked.
    const correctArr: string[] = [];
    for (let qNum = start; qNum <= end; qNum += 1) {
      const raw = correctAnswers[qNum];
      if (Array.isArray(raw)) correctArr.push(...raw);
      else if (typeof raw === "string" && raw.length > 0) correctArr.push(raw);
    }
    const correctSet = new Set(correctArr.map(normalize));
    let hits = 0;
    const seen = new Set<string>();
    for (const u of userArr) {
      const n = normalize(u);
      if (seen.has(n)) continue;
      seen.add(n);
      if (correctSet.has(n)) hits += 1;
    }
    return Math.min(hits, expectedCount);
  }

  let total = 0;
  for (let qNum = start; qNum <= end; qNum += 1) {
    if (isAnswerCorrect(userAnswers[qNum], correctAnswers[qNum])) total += 1;
  }
  return total;
}

export function isAnswerCorrect(
  userAnswer: AnswerValue | undefined,
  correct: AnswerValue | undefined,
): boolean {
  if (correct === undefined || userAnswer === undefined) return false;
  if (Array.isArray(correct)) {
    // If user answer is array → multi-choice: compare as set, case-insensitive
    if (Array.isArray(userAnswer)) {
      if (userAnswer.length !== correct.length) {
        // multi-answer alternates may have differing length, fall through to single check
        const userSet = new Set(userAnswer.map(normalize));
        const correctSet = new Set(correct.map(normalize));
        if (userSet.size !== correctSet.size) {
          // try alt-answer mode: any user answer matching any correct alt
          return (
            userAnswer.some((u) => correct.some((c) => matchesKey(u, c))) ||
            correct.some((c) => matchesJoined(userAnswer, c))
          );
        }
        for (const v of userSet) if (!correctSet.has(v)) return false;
        return true;
      }
      const userSet = new Set(userAnswer.map(normalize));
      const correctSet = new Set(correct.map(normalize));
      let exact = true;
      for (const v of userSet) if (!correctSet.has(v)) exact = false;
      if (exact) return true;
      // Typed parts ("from 7_____ to _____") get the same latitude a single
      // box does: "10(am)" in the key accepts "10" and "10am", in any order.
      return matchesParts(userAnswer, correct);
    }
    // single value vs array of accepted alternatives
    return correct.some((c) => matchesKey(userAnswer, c));
  }
  // correct is a string
  if (Array.isArray(userAnswer)) {
    return userAnswer.some((u) => matchesKey(u, correct)) || matchesJoined(userAnswer, correct);
  }
  return matchesKey(userAnswer, correct);
}

/** Every typed part matches a different key part, in any order. */
function matchesParts(user: string[], key: string[]): boolean {
  const used = new Array<boolean>(key.length).fill(false);
  const place = (i: number): boolean => {
    if (i === user.length) return true;
    for (let k = 0; k < key.length; k++) {
      if (used[k] || !matchesKey(user[i], key[k])) continue;
      used[k] = true;
      if (place(i + 1)) return true;
      used[k] = false;
    }
    return false;
  };
  return place(0);
}

/**
 * A multi-part gap whose key was written as one phrase: the parts "March" and
 * "May" typed into "26_____ to _____" against a key of "March to May".
 */
function matchesJoined(user: string[], key: string): boolean {
  const parts = user.map((u) => u.trim());
  if (parts.length < 2 || parts.some((p) => !p)) return false;
  return [" ", " to ", " and ", ", "].some((sep) => matchesKey(parts.join(sep), key));
}
