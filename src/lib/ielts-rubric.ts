/**
 * IELTS Writing & Speaking band descriptors, as data.
 *
 * WHY THIS FILE EXISTS
 *
 * Both grading paths used to tell the model "grade strictly on official band
 * descriptors" and then not supply them. That asks a model to score against a
 * rubric it has to recall, and a recalled rubric is a lenient one: without
 * anchors an LLM examiner clusters candidates at 6.5-7.0 regardless of what
 * they wrote. For a product whose paid promise is an accurate band estimate,
 * that is the worst possible failure — a candidate told 7.0 who sits the real
 * exam and gets 6.0 does not blame the estimate, they blame themselves, and
 * they were told to stop working on the thing that would have moved them.
 *
 * So the descriptors ship in the prompt. They are compressed paraphrases of
 * the publicly published IELTS band descriptors (Writing Task 1 / Task 2
 * Academic, and Speaking), not verbatim quotations: each entry keeps the
 * *discriminating* clause — the one that decides between this band and the one
 * below — and drops the rest. Where a real descriptor hangs the decision on a
 * single measurable feature, that feature is kept word-for-word in spirit,
 * because it is what makes the band checkable:
 *
 *   - GRA 7 is "frequent error-free sentences", 6 is "some errors ... rarely
 *     reduce communication", 8 is "the majority of sentences are error-free".
 *     Those three are countable, and counting them is what stops a 6 drifting
 *     up to a 7.
 *   - TR 5 is "addresses the task only partially" — the band a long, fluent,
 *     off-prompt essay actually earns, and the one an unanchored model never
 *     gives.
 *
 * Only bands 5-8 are here on purpose. This product's candidates sit between
 * 5.0 and 7.5; 9 and 4-and-below are describable but never the decision the
 * examiner is actually making, and every extra band in the prompt dilutes the
 * ones that matter.
 */

export type WritingCriterion =
  | "Task Achievement"
  | "Task Response"
  | "Coherence & Cohesion"
  | "Lexical Resource"
  | "Grammatical Range & Accuracy";

export type SpeakingCriterion =
  | "Fluency & Coherence"
  | "Lexical Resource"
  | "Grammatical Range & Accuracy"
  | "Pronunciation";

/** Band → the clause that distinguishes it from the band below. */
export type BandDescriptors = Readonly<Record<8 | 7 | 6 | 5, string>>;

/** Task 2 / the essay. The first criterion is "Task Response". */
const TASK_RESPONSE: BandDescriptors = {
  8: "Sufficiently addresses all parts of the task. Presents a well-developed response with relevant, extended and supported ideas.",
  7: "Addresses all parts, though some may be more fully covered than others. Clear position throughout. Main ideas are extended and supported, but may over-generalise or lose focus.",
  6: "Addresses all parts although some more fully than others. Position is relevant but conclusions may be unclear or repetitive. Main ideas are relevant but some are inadequately developed.",
  5: "Addresses the task only partially. Expresses a position but development is not always clear. Some main ideas are limited, insufficiently developed, or carry irrelevant detail.",
};

/** Task 1 / the report. The first criterion is "Task Achievement". */
const TASK_ACHIEVEMENT: BandDescriptors = {
  8: "Covers all requirements sufficiently. Presents, highlights and illustrates key features clearly and appropriately.",
  7: "Covers the requirements. Presents a clear overview of main trends, differences or stages. Highlights key features but could be more fully extended.",
  6: "Addresses the requirements. Presents an overview with information appropriately selected. Key features are covered but may be inadequately highlighted; there may be irrelevant detail.",
  5: "Generally addresses the task but the format may be inappropriate. Recounts detail mechanically with no clear overview. There may be no data to support the description.",
};

const WRITING_COHERENCE: BandDescriptors = {
  8: "Sequences ideas logically. Manages all aspects of cohesion well. Paragraphing is used sufficiently and appropriately.",
  7: "Organises ideas logically with clear progression throughout. Uses a range of cohesive devices appropriately, though with some under- or over-use. Each paragraph has a clear central topic.",
  6: "Arranges ideas coherently with clear overall progression. Cohesive devices are used effectively, but cohesion within or between sentences can be faulty or mechanical. Paragraphing may be inadequate.",
  5: "Some organisation, but a lack of overall progression. Cohesive devices are inadequate or inaccurate. May be repetitive for lack of referencing and substitution. Paragraphing may be missing or inadequate.",
};

const WRITING_LEXIS: BandDescriptors = {
  8: "Wide resource used readily and flexibly to convey precise meaning. Uncommon items used skilfully, with occasional inaccuracy in word choice or collocation. Rare spelling or word-formation errors.",
  7: "Sufficient range to allow some flexibility and precision. Uses less common items with some awareness of style and collocation. Occasional errors in word choice, spelling or word formation.",
  6: "Adequate range for the task. Attempts less common vocabulary but with some inaccuracy. Some spelling or word-formation errors, but they do not impede communication.",
  5: "Limited range, minimally adequate for the task. Noticeable spelling or word-formation errors that may cause the reader some difficulty.",
};

const WRITING_GRAMMAR: BandDescriptors = {
  8: "Wide range of structures. The majority of sentences are error-free, with only very occasional errors or inappropriacies.",
  7: "A variety of complex structures. Produces frequent error-free sentences. Good control of grammar and punctuation, though a few errors persist.",
  6: "A mix of simple and complex forms. Some errors in grammar and punctuation, but they rarely reduce communication.",
  5: "Limited range of structures. Complex sentences are attempted but are less accurate than simple ones. Frequent errors; punctuation may be faulty and errors can cause the reader difficulty.",
};

const SPEAKING_FLUENCY: BandDescriptors = {
  8: "Fluent with only occasional repetition or self-correction. Hesitation is content-related, rarely to search for language. Develops topics coherently.",
  7: "Speaks at length without noticeable effort or loss of coherence. Some language-related hesitation, repetition or self-correction. Uses connectives and discourse markers with some flexibility.",
  6: "Willing to speak at length, though coherence is lost at times through repetition, self-correction or hesitation. Uses connectives and discourse markers but not always appropriately.",
  5: "Maintains flow but relies on repetition, self-correction or slow speech to keep going. Over-uses certain connectives. Simple speech is fluent; complex communication causes problems.",
};

const SPEAKING_LEXIS: BandDescriptors = {
  8: "Wide resource used readily and flexibly to convey precise meaning. Less common and idiomatic vocabulary used skilfully. Paraphrases effectively.",
  7: "Uses vocabulary flexibly across a variety of topics. Some less common and idiomatic items with awareness of style and collocation, with some inappropriate choices. Paraphrases effectively.",
  6: "Wide enough vocabulary to discuss topics at length and make meaning clear despite inappropriacies. Generally paraphrases successfully.",
  5: "Talks about familiar and unfamiliar topics but with limited flexibility. Attempts paraphrase with mixed success.",
};

const SPEAKING_GRAMMAR: BandDescriptors = {
  8: "Wide range of structures used flexibly. A majority of error-free sentences, with only very occasional inappropriacies or non-systematic errors.",
  7: "A range of complex structures with some flexibility. Frequently produces error-free sentences, though some mistakes persist.",
  6: "A mix of simple and complex structures with limited flexibility. Frequent mistakes with complex structures, though they rarely cause comprehension problems.",
  5: "Basic sentence forms with reasonable accuracy. A limited range of complex structures, usually containing errors that may cause comprehension problems.",
};

const SPEAKING_PRONUNCIATION: BandDescriptors = {
  8: "A wide range of pronunciation features, sustained flexibly with only occasional lapses. Easy to understand throughout; accent has minimal effect on intelligibility.",
  7: "All the positive features of band 6 plus some, but not all, of band 8. Generally easy to follow, with control of most features.",
  6: "A range of features with mixed control. Some effective use, but not sustained. Generally understandable, though mispronounced words or sounds reduce clarity at times.",
  5: "Some effective use of features, but not sustained. Mispronunciation is frequent and causes some difficulty for the listener.",
};

/** Which criteria a writing task is graded on, in report order. */
export function writingCriteria(taskType?: string): WritingCriterion[] {
  // An introduction is marked on one criterion, because three of the four
  // cannot be evidenced by sixty words. Cohesion is the movement *between*
  // paragraphs, and a single paragraph has none; range in lexis and grammar
  // is a claim about a whole script, and an opening that plays two sentences
  // safe is not thereby a band 5. Task Response is the one the paragraph
  // really answers — did it paraphrase the task, take a position, and say
  // what the essay will do — so it is the one that is scored. Same principle
  // as `speakingCriteria(false)` dropping Pronunciation off a transcript.
  if (isIntroduction(taskType)) return ["Task Response"];
  return [
    isTask2(taskType) ? "Task Response" : "Task Achievement",
    "Coherence & Cohesion",
    "Lexical Resource",
    "Grammatical Range & Accuracy",
  ];
}

/**
 * Speaking criteria. Pronunciation is only assessable when the model can
 * actually hear the candidate — see `speakingCriteria` callers.
 */
export function speakingCriteria(canHearAudio: boolean): SpeakingCriterion[] {
  const base: SpeakingCriterion[] = [
    "Fluency & Coherence",
    "Lexical Resource",
    "Grammatical Range & Accuracy",
  ];
  return canHearAudio ? [...base, "Pronunciation"] : base;
}

const DESCRIPTORS: Record<string, BandDescriptors> = {
  "Task Response": TASK_RESPONSE,
  "Task Achievement": TASK_ACHIEVEMENT,
  "Coherence & Cohesion": WRITING_COHERENCE,
  "Lexical Resource": WRITING_LEXIS,
  "Grammatical Range & Accuracy": WRITING_GRAMMAR,
  "Fluency & Coherence": SPEAKING_FLUENCY,
  Pronunciation: SPEAKING_PRONUNCIATION,
};

/** Speaking reuses two criterion names with different descriptors. */
const SPEAKING_OVERRIDES: Record<string, BandDescriptors> = {
  "Lexical Resource": SPEAKING_LEXIS,
  "Grammatical Range & Accuracy": SPEAKING_GRAMMAR,
};

export function descriptorsFor(
  criterion: string,
  module: "writing" | "speaking",
): BandDescriptors | null {
  if (module === "speaking" && SPEAKING_OVERRIDES[criterion]) {
    return SPEAKING_OVERRIDES[criterion];
  }
  return DESCRIPTORS[criterion] ?? null;
}

/** The rubric block that goes into the prompt, for exactly the criteria in play. */
export function rubricBlock(
  criteria: readonly string[],
  module: "writing" | "speaking",
): string {
  return criteria
    .map((name) => {
      const d = descriptorsFor(name, module);
      if (!d) return "";
      return `${name}\n  8 — ${d[8]}\n  7 — ${d[7]}\n  6 — ${d[6]}\n  5 — ${d[5]}`;
    })
    .filter(Boolean)
    .join("\n");
}

/* ── Task length ─────────────────────────────────────────────────────────── */

export function isTask2(taskType?: string): boolean {
  return /task\s*2/i.test(taskType ?? "");
}

/**
 * An opening paragraph submitted on its own — the Task 2 sprint drill, not a
 * whole essay.
 *
 * Checked before `isTask2`, and every length and criterion rule below asks
 * this first, because an introduction's task string says "Task 2" too. Read
 * in the other order, a 55-word introduction is an essay 195 words short of
 * the minimum and comes back marked as one: the grader is told to penalise
 * the first criterion for a response "too short to develop its ideas", which
 * is exactly what an introduction is supposed to be.
 */
export function isIntroduction(taskType?: string): boolean {
  return /introduction/i.test(taskType ?? "");
}

/**
 * The length the task itself asks for: a floor, and for an introduction a
 * ceiling too.
 *
 * The floor is the minimum printed on the real task. Under it, the examiner
 * penalises the first criterion — an essay that does not reach 250 words
 * cannot have developed its ideas, which is what that criterion measures.
 *
 * An introduction is the one writing task with a `max`. Nothing on the paper
 * forbids a long opening, but a 120-word introduction is eating the body
 * paragraphs' time and the drill exists to teach the window, so the grader is
 * told both ends of it.
 */
export function writingLength(taskType?: string): { min: number; max?: number } {
  if (isIntroduction(taskType)) return { min: 40, max: 70 };
  return { min: isTask2(taskType) ? 250 : 150 };
}

/**
 * The most words the grader will take for one response — a hard refusal, not
 * a marking rule (that is `writingLength`'s `max`).
 *
 * Every word is paid for in Gemini input, and the grade is a monthly
 * allowance rather than a per-word price, so without a ceiling one grade can
 * be made as expensive as the sender likes. The numbers are far above any
 * real answer — a strong Task 2 runs 280-380 words, a two-minute Part 2 about
 * 250-300 — so an honest reader never meets them, while a pasted book does.
 */
export function gradeWordCeiling(module: "writing" | "speaking", taskType?: string): number {
  if (module === "speaking") return 500;
  if (isIntroduction(taskType)) return 150;
  return isTask2(taskType) ? 600 : 400;
}

/** The floor alone — what the report prints under the word count. */
export function writingWordMinimum(taskType?: string): number {
  return writingLength(taskType).min;
}

/** Words as an examiner counts them: whitespace-separated tokens with a letter or digit. */
export function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((t) => /[\p{L}\p{N}]/u.test(t)).length;
}

/* ── Overall band ────────────────────────────────────────────────────────── */

/** Clamp to a real IELTS band: 0-9 in 0.5 steps. */
export function clampBandValue(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(9, Math.round(n * 2) / 2));
}

/**
 * The overall band for one Writing task or the Speaking test is the mean of
 * its criteria, rounded to the nearest half band — and IELTS rounds a .25 up
 * to the next half and a .75 up to the next whole, which is exactly what
 * round-half-up on the doubled value does (6.25 -> 6.5, 6.75 -> 7.0).
 *
 * This is computed rather than taken from the model because the model, asked
 * for five numbers, does not check that the fifth is the mean of the other
 * four — it reports criteria of 6/6/6/6 under an overall of 7 often enough to
 * matter, and the overall is the number the candidate actually reads.
 */
export function overallFromCriteria(bands: readonly number[]): number {
  const usable = bands.filter((b) => Number.isFinite(b) && b > 0);
  if (usable.length === 0) return 0;
  const mean = usable.reduce((a, b) => a + b, 0) / usable.length;
  return clampBandValue(mean);
}

/**
 * A grade with no usable criteria is not a low grade, it is a failed parse —
 * and it must never reach the caller, because a grade that is *returned* is
 * final: the route caches it durably under the response's hash and the
 * candidate's quota is already spent, so "Band 0.0" becomes the permanent
 * answer for that essay and no retry can ever replace it. `parseGradeJson`
 * only promises parseable JSON; a truncated repair or a renamed key yields
 * `criteria: []`, and `overallFromCriteria([])` is 0.
 *
 * The per-criterion check is the same defect one level down. `clampBandValue`
 * turns an unparseable band into 0, which `overallFromCriteria` then drops
 * from the mean — so the header band is computed from three criteria while a
 * fourth prints "0.0" underneath it, and the two disagree with no way for the
 * reader to tell which is the real one. Either every criterion carries a band
 * or there is no grade.
 *
 * Throwing is the whole point: the route's catch returns an error, the durable
 * write never happens, and the route hands the reserved grade back with
 * `refundGradeQuota`, so the candidate keeps the attempt.
 */
export function assertCompleteRubric(
  scored: readonly { name: string; band: number }[],
  expected: number,
): void {
  if (scored.length !== expected) {
    throw new Error(
      `Gemini returned ${scored.length} criteria, expected ${expected}`,
    );
  }
  const missing = scored.filter((c) => !(Number.isFinite(c.band) && c.band > 0));
  if (missing.length > 0) {
    throw new Error(
      `Gemini returned no usable band for: ${missing.map((c) => c.name || "?").join(", ")}`,
    );
  }
}

/**
 * Anti-leniency anchor. An unanchored model rates almost everything 6.5-7.0;
 * these lines are what pull the distribution back onto the descriptors. They
 * are instructions about *how to decide*, not extra rubric — the descriptors
 * above are the rubric.
 */
export const CALIBRATION = `Calibration — apply the descriptors literally, not generously:
- Award the band whose description the response actually matches. When it sits between two, award the lower one; a candidate is not helped by a flattering estimate.
- Band 7 grammar requires FREQUENT error-free sentences. Count them. Recurring article, preposition, subject-verb or tense errors mean 6 or below, however fluent the writing reads.
- Band 8 is rare. Do not award it for a response that is merely competent and error-light; it needs range used flexibly and precisely.
- Length, formal tone and linking words are not themselves band 7. A well-connected essay of unsupported generalisations is a 6 on the first criterion.
- Judge only what is on the page. Do not credit intent you have inferred, and do not penalise ideas you disagree with — content is not assessed for correctness, only for development and relevance.`;
