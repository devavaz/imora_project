import { describe, expect, it } from "vitest";
import {
  buildDailyChallenges,
  resolveChallengeProgress,
  sessionFulfils,
  type DailyChallengeItem,
} from "./challenges";

const speakingItem: DailyChallengeItem = {
  id: "dc_speaking",
  category: "speaking",
  questionType: null,
  title: "Speaking: a cue card",
  desc: "Record a Part 2 long turn",
  href: "/tests/speaking",
  icon: "Microphone",
  color: "text-emerald-500",
  bg: "bg-emerald-500/10",
  xp: 50,
  match: { module: "speaking" },
};

describe("Daily Challenge · speaking cue card", () => {
  it("marks speaking challenge done when a part-2 session is recorded", () => {
    const session = {
      module: "speaking",
      activity_type: "part-2",
      source: "speaking/part-2/cue-sleep",
      band_estimate: 6.5,
      total_questions: 0,
      correct_count: 0,
      xp_earned: 26,
      completed_at: new Date().toISOString(),
    };
    expect(sessionFulfils(speakingItem, session)).toBe(true);

    const { remaining, progress } = resolveChallengeProgress(
      [speakingItem],
      [session],
    );
    expect(remaining).toHaveLength(0);
    expect(progress.done).toBe(1);
    expect(progress.completed[0]?.id).toBe("dc_speaking");
    expect(progress.completed[0]?.scoreLabel).toBe("Band 6.5");
  });

  it("does not mark speaking from a writing or drill session", () => {
    expect(
      sessionFulfils(speakingItem, { module: "writing", activity_type: "full" }),
    ).toBe(false);
    expect(
      sessionFulfils(speakingItem, {
        module: "drill",
        activity_type: "note_completion",
        source: "listening/s1-foo",
      }),
    ).toBe(false);
  });

  it("speaking challenge tile links to the Part 2 gym", () => {
    const items = buildDailyChallenges("2026-07-18", {
      readingTypes: [],
      listeningTypes: [],
    });
    // With empty drill pools, only W/S remains — day hash picks one.
    const speaking = items.find((i) => i.category === "speaking");
    if (speaking) {
      expect(speaking.href).toBe("/tests/speaking");
      expect(speaking.match.module).toBe("speaking");
    }
  });
});
