import { describe, expect, it } from "vitest";
import { publicFieldId } from "./public-id";

describe("publicFieldId", () => {
  it("never lets a uid through", () => {
    // The regression this exists for: `/api/leaderboard` shipped raw uids, so
    // every Telegram learner's account id was on the public board.
    const uid = "telegram:123456789";
    const out = publicFieldId(uid);
    expect(out).not.toContain("telegram");
    expect(out).not.toContain("123456789");
    expect(out).not.toBe(uid);
  });

  it("is stable, so a learner keeps one face", () => {
    expect(publicFieldId("telegram:42")).toBe(publicFieldId("telegram:42"));
  });

  it("separates learners", () => {
    expect(publicFieldId("telegram:42")).not.toBe(publicFieldId("telegram:43"));
  });

  it("passes an empty uid through as empty", () => {
    expect(publicFieldId("")).toBe("");
  });
});
