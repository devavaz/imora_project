import { describe, expect, it } from "vitest";
import { isPublicPath } from "./public-path";

describe("isPublicPath", () => {
  it("allows marketing, legal, and catalog hubs", () => {
    for (const path of [
      "/",
      "/pricing",
      "/privacy",
      "/terms",
      "/refund-policy",
      "/tests",
      "/drills",
      "/drills/reading",
      "/drills/listening",
      "/drills/writing",
      "/drills/speaking",
      "/drills/note-completion",
      "/courses",
      "/grammar",
      "/courses/listening",
      "/courses/listening/note-completion-basics",
      "/vocabulary",
      "/vocabulary/saved",
      "/podcast",
      "/podcast/some-episode",
      "/news",
      "/news/imora-mobile",
    ]) {
      expect(isPublicPath(path), path).toBe(true);
    }
  });

  it("gates players and private chrome", () => {
    for (const path of [
      "/home",
      "/planner",
      "/profile",
      "/tests/listening/cambridge-19/1",
      "/tests/reading/cambridge-19/1",
      "/tests/writing/cambridge-19/1",
      "/tests/speaking",
      "/tests/mock/cambridge-19/1",
      "/courses/listening/note-completion-basics/lesson-1",
      "/vocabulary/review",
      "/vocabulary/saved/review",
      "/ai",
      "/leaderboard",
    ]) {
      expect(isPublicPath(path), path).toBe(false);
    }
  });
});
