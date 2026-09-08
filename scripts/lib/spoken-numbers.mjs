/**
 * Number words a transcript SPEAKS, as canonical digit strings.
 *
 * Extracted from `scripts/tts/validate.mjs` so it can be unit-tested: that file
 * is a CLI that walks the corpus and calls `process.exit`, so importing it from
 * a test runs the whole validation instead of the function under test.
 * `scripts/lib/` is the repo's home for helpers that are imported, never run.
 */


// ── number-word → digit helpers (for numeric answer confirmation) ───────────
export const ONES = { zero:0, oh:0, o:0, nought:0, one:1, two:2, three:3, four:4, five:5,
  six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13,
  fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19 };
export const TENS = { twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };

// Build the set of numbers SPOKEN in the transcript, as canonical digit strings.
export function spokenNumbers(transcript) {
  const out = new Set();
  const lc = transcript.toLowerCase();

  // 1) plain digit runs already written in the transcript
  for (const m of lc.matchAll(/\d[\d.:]*/g)) out.add(m[0].replace(/[^\d]/g, ""));

  // 2) clock times spoken in words → HMM canonical (e.g. "six thirty" → 630)
  const hour = "(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)";
  const toMin = (w) => ({ thirty:"30", fifteen:"15", "forty-five":"45", "forty five":"45", "o'clock":"00", oclock:"00" }[w] ?? null);
  for (const m of lc.matchAll(new RegExp(`${hour}\\s+(thirty|fifteen|forty-five|forty five|o'clock|oclock)`, "g"))) {
    const h = ONES[m[1]], mm = toMin(m[2]); if (h && mm) out.add(`${h}${mm}`);
  }
  for (const m of lc.matchAll(new RegExp(`half past ${hour}`, "g"))) out.add(`${ONES[m[1]]}30`);
  for (const m of lc.matchAll(new RegExp(`quarter past ${hour}`, "g"))) out.add(`${ONES[m[1]]}15`);
  for (const m of lc.matchAll(new RegExp(`quarter to ${hour}`, "g"))) { const h = ONES[m[1]] - 1; out.add(`${h <= 0 ? 12 : h}45`); }

  // 3) cardinal number words → integer (handles tens-units, hundreds, "and")
  const toks = lc.replace(/[^a-z\s-]/g, " ").split(/[\s-]+/).filter(Boolean);
  let cur = 0, run = 0, active = false;
  const flush = () => { if (active) { out.add(String(cur + run)); cur = 0; run = 0; active = false; } };
  for (const t of toks) {
    if (t in ONES) { run += ONES[t]; active = true; }
    else if (t in TENS) { run += TENS[t]; active = true; }
    else if (t === "hundred") { run = (run || 1) * 100; cur += run; run = 0; active = true; }
    else if (t === "thousand") { cur = (cur + run || 1) * 1000; run = 0; active = true; }
    else if (t === "and" && active) { /* keep accumulating */ }
    else flush();
  }
  flush();

  // 4) digit-by-digit dictation → the digits CONCATENATED, not summed.
  //
  // Section 1 spells phone numbers, postcodes and reference codes one digit at
  // a time ("zero, seven, seven, zero, zero, nine, zero, zero, four, two,
  // one"). Pass (3) is a cardinal reader, so it *added* that run up to 30 and
  // the answer 07700900421 read as "never spoken" — a hard error on a script
  // that dictates its number perfectly. `src/lib/listening/answer-locate.ts`
  // already resolves the same spelled-out forms for the review screen; this is
  // the authoring-side half of it.
  //
  // "double four" / "triple eight" are how IELTS says a repeated digit, so they
  // expand rather than breaking the run. Only single-digit words join a run:
  // "twelve" in "twelve, West Road" is a cardinal, not a dictated digit.
  const isDigitWord = (w) => w in ONES && ONES[w] <= 9;
  const REPEAT = { double: 2, triple: 3, treble: 3 };
  const seq = lc.replace(/[^a-z\s-]/g, " ").split(/[\s-]+/).filter(Boolean);
  let digits = [];
  const flushDigits = () => {
    // Three is the shortest run worth reading as a code; below that "four, two"
    // is far more likely to be prose than a dictation.
    if (digits.length >= 3) out.add(digits.join(""));
    digits = [];
  };
  for (let i = 0; i < seq.length; i++) {
    const w = seq[i];
    const rep = REPEAT[w];
    if (rep && isDigitWord(seq[i + 1])) {
      digits.push(String(ONES[seq[i + 1]]).repeat(rep));
      i++;
      continue;
    }
    if (isDigitWord(w)) digits.push(String(ONES[w]));
    else flushDigits();
  }
  flushDigits();

  return out;
}

// Canonical digit form of an answer ("6.30"→"630", "20%"→"20", "£180"→"180").
export const digitsOf = (s) => String(s).replace(/[^\d]/g, "");
export const hasDigit = (s) => /\d/.test(String(s));
