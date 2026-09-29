/**
 * How long a grammar lesson body is allowed to be.
 *
 * A number, not a guideline, because "keep it short" loses to the next author
 * with something interesting to add — and the thing that makes this course
 * work is that a node is *one screen and then practice*, not an essay. For
 * scale: a `/courses` lesson runs ~1,100 words. A rule node here has four jobs
 * and no more —
 *
 *   1. what the rule is, and what it costs in which paper
 *   2. the one mechanic or test that makes it usable
 *   3. the wrong version learners actually write, beside the right one
 *   4. where in the exam it is scored
 *
 * — which is about 250 words of prose plus the block components. The budget is
 * enforced by `bodies.test.ts`, so overrunning fails the build rather than
 * quietly shipping a lesson nobody finishes.
 *
 * The preface (`start`) gets a wider budget on purpose: it is the one node that
 * has to sell the course rather than teach a rule.
 *
 * Pure and import-free — the test, and any future authoring script, read the
 * same numbers.
 */

export interface WordBudget {
  min: number;
  max: number;
}

/** A rule node: one screen, then practice. */
export const RULE_BODY_BUDGET: WordBudget = { min: 160, max: 340 };

/** The course preface — it argues rather than teaches. */
export const PREFACE_BODY_BUDGET: WordBudget = { min: 300, max: 620 };

export function bodyBudgetFor(chapter: string): WordBudget {
  return chapter === "start" ? PREFACE_BODY_BUDGET : RULE_BODY_BUDGET;
}

/**
 * Words of *prose* in an MDX body.
 *
 * Component tags, table pipes and code spans are stripped: they are structure,
 * and a lesson should not be able to buy budget by moving a paragraph into a
 * table. What is left is the text a reader actually reads.
 */
export function countProseWords(mdx: string): number {
  const prose = mdx
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/[|#*_>[\]()]/g, " ");
  return prose.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}
