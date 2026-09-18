/**
 * How much of one drill's answer sheet is filled in.
 *
 * Its own module because the count is not the obvious one and being wrong is
 * silent: a `multiple_choice_multi` group is one question carrying several
 * marks, and the renderer mirrors the selected array across every question
 * number in the range so the navigator can tick them all. Counting *numbers
 * that hold an answer* therefore reported a full sheet the moment the reader
 * ticked the first box — a set asking for two letters could be submitted with
 * one, no warning shown, and the second mark simply lost.
 */
import type { AnswerValue, QuestionGroup } from "@/lib/drills-wire";
import { hasAnswer } from "@/components/exam/cd-exam-shared";

/**
 * Marks the reader has actually given, out of `expected.length`.
 *
 * `expected` is the list of question numbers this group renders a field for —
 * the caller resolves it, because working it out means reading the group's
 * context blanks, which is the exam renderer's business and not this file's.
 */
export function answeredCount(
  group: Pick<QuestionGroup, "type" | "range">,
  answers: Record<number, AnswerValue | undefined>,
  expected: number[],
): number {
  if (group.type === "multiple_choice_multi") {
    const picked = answers[Number(group.range?.[0] ?? expected[0])];
    const labels = Array.isArray(picked)
      ? picked
      : typeof picked === "string" && picked.trim()
        ? [picked]
        : [];
    const chosen = new Set(
      labels.map((l) => String(l).trim().toUpperCase()).filter(Boolean),
    );
    return Math.min(chosen.size, expected.length);
  }
  let n = 0;
  for (const q of expected) if (hasAnswer(answers[q])) n += 1;
  return n;
}
