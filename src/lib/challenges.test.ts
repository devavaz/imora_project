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

/**
 * Contract tests. The matcher recognises a finished session by its `module`,
 * `activity_type` and the *prefix of its `source` string* — and those source
 * strings are written somewhere else entirely (scripts/tts/synth.mjs,
 * scripts/voa/gen-drill.mjs, data/drills/list.ts). Nothing linked the two
 * ends, so a generator that named its source differently silently stopped
 * ticking the tile: the learner did the work and the board disagreed.
 *
 * Each case below is the session shape one real surface records, checked
 * against the item `buildDailyChallenges` actually produces — not a hand-rolled
 * copy of it, which would keep passing while the real match rule drifted.
 */
describe("Daily Challenge · session contract", () => {
  const READING_TYPE = "matching_headings";
  const SHARED_TYPE = "note_completion"; // exists in both catalogues

  function itemFor(category: "reading" | "listening", type: string): DailyChallengeItem {
    const items = buildDailyChallenges("2026-09-04", {
      readingTypes: [type as never],
      listeningTypes: [type as never],
    });
    const found = items.find((i) => i.category === category);
    if (!found) throw new Error(`no ${category} challenge built`);
    return found;
  }

  // scripts/tts/synth.mjs writes `source: "listening/<scriptId>"`.
  it("ticks listening for a synthesised drill", () => {
    expect(
      sessionFulfils(itemFor("listening", SHARED_TYPE), {
        module: "drill",
        skill: "listening",
        activity_type: SHARED_TYPE,
        source: "listening/s1-library-tour",
      }),
    ).toBe(true);
  });

  // scripts/voa/gen-drill.mjs writes `source: "voa/<show>/<id>"`. This is the
  // regression: VOA drills are listening drills served through the same shell
  // (drill-type-shell labels them "VOA") and matched nothing at all.
  it("ticks listening for a VOA drill", () => {
    expect(
      sessionFulfils(itemFor("listening", SHARED_TYPE), {
        module: "drill",
        skill: "listening",
        activity_type: SHARED_TYPE,
        source: "voa/science-technology/ep-204",
      }),
    ).toBe(true);
  });

  it("ticks reading for a Daily drill", () => {
    expect(
      sessionFulfils(itemFor("reading", READING_TYPE), {
        module: "drill",
        skill: "reading",
        activity_type: READING_TYPE,
        source: "ai-gen:2026-09-04",
      }),
    ).toBe(true);
  });

  /*
   * 11 of the 15 question types are shared between reading and listening, so
   * `activity_type` cannot tell the two apart. A stored drill with no source
   * of its own is read back as `daily:<id>` (data/drills/list.ts) whatever its
   * skill — which is on the *reading* tile's prefix list. Without the skill
   * guard, finishing a listening drill ticked the reading tile and left the
   * listening one open.
   */
  it("does not tick reading for a listening drill that fell back to daily:", () => {
    expect(
      sessionFulfils(itemFor("reading", SHARED_TYPE), {
        module: "drill",
        skill: "listening",
        activity_type: SHARED_TYPE,
        source: "daily:abc123",
      }),
    ).toBe(false);
  });

  it("still matches a session written before drills recorded a skill", () => {
    expect(
      sessionFulfils(itemFor("listening", SHARED_TYPE), {
        module: "drill",
        activity_type: SHARED_TYPE,
        source: "tts/s3-kokoro",
      }),
    ).toBe(true);
  });

  // A Cambridge-sliced drill is the right skill and type but the wrong
  // provenance — the tile says "a fresh Daily drill" and links at ?source=daily.
  it("does not tick the Daily tile for a Cambridge-sliced drill", () => {
    expect(
      sessionFulfils(itemFor("reading", READING_TYPE), {
        module: "drill",
        skill: "reading",
        activity_type: READING_TYPE,
        source: "cambridge-18/test-1",
      }),
    ).toBe(false);
  });
});
