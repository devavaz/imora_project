import { describe, expect, it } from "vitest";

import {
  courseLessonKey,
  curriculumLessonKey,
  grammarLessonKey,
  isLessonKind,
  isValidLessonKey,
  packageLessonKey,
} from "./keys";

describe("lesson keys", () => {
  it("keeps the historical course shape", () => {
    expect(courseLessonKey("reading", "skimming", "lesson-1")).toBe(
      "reading/skimming/lesson-1",
    );
  });

  it("namespaces the newer surfaces so they cannot collide with a skill", () => {
    expect(packageLessonKey("foundation", "true-cost")).toBe(
      "admission/foundation/true-cost",
    );
    expect(curriculumLessonKey("clause")).toBe("curriculum/clause");
    expect(grammarLessonKey("articles")).toBe("grammar/articles");

    const skills = ["start", "mindset", "listening", "reading", "writing", "speaking"];
    for (const prefix of ["admission", "curriculum", "grammar"]) {
      expect(skills).not.toContain(prefix);
    }
  });
});

describe("isValidLessonKey", () => {
  it("accepts the four real shapes", () => {
    expect(isValidLessonKey(courseLessonKey("reading", "skimming", "lesson-1"))).toBe(true);
    expect(isValidLessonKey(packageLessonKey("foundation", "true-cost"))).toBe(true);
    expect(isValidLessonKey(curriculumLessonKey("clause"))).toBe(true);
    expect(isValidLessonKey(grammarLessonKey("articles"))).toBe(true);
  });

  it("rejects anything that would escape the completion map", () => {
    // Keys are written as `courseProgress.<key>`, so a dot is a second level.
    expect(isValidLessonKey("xp.streak")).toBe(false);
    expect(isValidLessonKey("")).toBe(false);
    expect(isValidLessonKey("ab")).toBe(false);
    expect(isValidLessonKey("x".repeat(200))).toBe(false);
    expect(isValidLessonKey(null)).toBe(false);
    expect(isValidLessonKey(42)).toBe(false);
  });
});

describe("isLessonKind", () => {
  it("only admits the four surfaces", () => {
    expect(isLessonKind("course")).toBe(true);
    expect(isLessonKind("package")).toBe(true);
    expect(isLessonKind("curriculum")).toBe(true);
    expect(isLessonKind("grammar")).toBe(true);
    expect(isLessonKind("drill")).toBe(false);
    expect(isLessonKind(undefined)).toBe(false);
  });
});
