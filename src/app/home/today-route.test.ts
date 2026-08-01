import { describe, expect, it } from "vitest";
import { taskDisplayTitle } from "./today-route";
import type { PlanTask } from "@/lib/planner/plan";

const task = (title: string, href = "/tests"): PlanTask => ({
  id: "t",
  title,
  type: "reading",
  timeEstimate: "20m",
  href,
});

describe("taskDisplayTitle", () => {
  it("drops the skill prefix the icon already conveys", () => {
    expect(taskDisplayTitle(task("Reading: Cambridge 18 Test 2"))).toBe("Cambridge 18 · Test 2");
    expect(taskDisplayTitle(task("Vocabulary: 20 academic words"))).toBe("20 academic words");
  });

  it("keeps the part that identifies the task", () => {
    expect(taskDisplayTitle(task("Writing Task 1: Cambridge 18 Test 2"))).toBe("Task 1: Cambridge 18 · Test 2");
    expect(taskDisplayTitle(task("Speaking Part 2: Long-turn cue card"))).toBe("Part 2: Long-turn cue card");
    expect(taskDisplayTitle(task("Listening Section 3"))).toBe("Section 3");
  });

  it("marks drill tasks as drills, since their title is only a topic", () => {
    expect(taskDisplayTitle(task("Reading: Coral reefs", "/drills/matching_headings?id=x")))
      .toBe("Coral reefs drill");
    expect(taskDisplayTitle(task("Listening: Campus tour", "/drills/note_completion?skill=listening")))
      .toBe("Campus tour drill");
  });

  it("does not say drill twice", () => {
    expect(taskDisplayTitle(task("Reading drill", "/drills"))).toBe("Reading drill");
    expect(taskDisplayTitle(task("Listening S3 drill", "/drills/form_completion"))).toBe("Listening S3 drill");
  });

  it("leaves non-drill titles without a redundant prefix alone", () => {
    expect(taskDisplayTitle(task("Vocabulary review"))).toBe("Vocabulary review");
    expect(taskDisplayTitle(task("Coral reefs"))).toBe("Coral reefs");
    // "Test" mid-title is not a trailing test number.
    expect(taskDisplayTitle(task("Test strategy warm-up"))).toBe("Test strategy warm-up");
  });
});
