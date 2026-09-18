import { describe, expect, it } from "vitest";

import { answeredCount } from "./sheet-progress";

describe("how much of a drill is filled in", () => {
  it("counts the ticks on a multi-select, not the numbers it is mirrored across", () => {
    // The renderer writes the selected array to every question number in the
    // range so the navigator can tick them all. Counting numbers that hold an
    // answer said "2 of 2 answered" the moment the reader ticked one box: the
    // set submitted as complete, no warning, and the second mark was lost.
    const group = { type: "multiple_choice_multi" as const, range: [7, 8] as [number, number] };
    const onePick = { 7: ["B"], 8: ["B"] };
    expect(answeredCount(group, onePick, [7, 8])).toBe(1);

    const bothPicks = { 7: ["B", "D"], 8: ["B", "D"] };
    expect(answeredCount(group, bothPicks, [7, 8])).toBe(2);
  });

  it("ignores case, padding and a repeated letter on a multi-select", () => {
    const group = { type: "multiple_choice_multi" as const, range: [1, 2] as [number, number] };
    expect(answeredCount(group, { 1: [" b ", "B", ""] }, [1, 2])).toBe(1);
  });

  it("counts a field per question everywhere else", () => {
    const group = { type: "true_false_not_given" as const, range: [1, 3] as [number, number] };
    expect(answeredCount(group, { 1: "TRUE", 2: "  ", 3: "FALSE" }, [1, 2, 3])).toBe(2);
    expect(answeredCount(group, {}, [1, 2, 3])).toBe(0);
  });
});
