import { describe, expect, it } from "vitest";

import {
  courseLessonKey,
  isLessonKind,
  isValidLessonKey,
  packageLessonKey,
  roadmapLessonKey,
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
    expect(roadmapLessonKey("environment", "dictation")).toBe("roadmap/environment/dictation");

    const skills = ["start", "mindset", "listening", "reading", "writing", "speaking"];
    for (const prefix of ["admission", "roadmap"]) {
      expect(skills).not.toContain(prefix);
    }
  });
});

describe("isValidLessonKey", () => {
  it("accepts the three real shapes", () => {
    expect(isValidLessonKey(courseLessonKey("reading", "skimming", "lesson-1"))).toBe(true);
    expect(isValidLessonKey(packageLessonKey("foundation", "true-cost"))).toBe(true);
    expect(isValidLessonKey(roadmapLessonKey("environment", "think"))).toBe(true);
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
  it("only admits the three surfaces", () => {
    expect(isLessonKind("course")).toBe(true);
    expect(isLessonKind("package")).toBe(true);
    expect(isLessonKind("roadmap")).toBe(true);
    // The retired grammar road's kinds: their keys stay in accounts, the kinds do not.
    expect(isLessonKind("curriculum")).toBe(false);
    expect(isLessonKind("grammar")).toBe(false);
    expect(isLessonKind("drill")).toBe(false);
    expect(isLessonKind(undefined)).toBe(false);
  });
});
