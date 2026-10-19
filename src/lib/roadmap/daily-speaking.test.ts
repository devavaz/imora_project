import { describe, expect, it } from "vitest";

import { ROOM_TURNS } from "@/data/drills/productive/examiner-room";
import { askLine, OWN_WORDS_LINE, THANK_YOU_LINE } from "@/data/drills/productive/examiner-lines";
import { MAX_CHALLENGE_DAY } from "./days";
import { getDailySpeaking, speakingTurnForDay } from "./daily-speaking";

describe("the daily Speaking step", () => {
  it("asks the room's turns in order, one a day, and comes round again", () => {
    expect(speakingTurnForDay(1).id).toBe(ROOM_TURNS[0]!.id);
    expect(speakingTurnForDay(ROOM_TURNS.length).id).toBe(ROOM_TURNS[ROOM_TURNS.length - 1]!.id);
    expect(speakingTurnForDay(ROOM_TURNS.length + 1).id).toBe(ROOM_TURNS[0]!.id);
    expect(speakingTurnForDay(0).id).toBe(ROOM_TURNS[0]!.id);
  });

  it("sends one turn, with its model answer rendered and nothing from the other turns", () => {
    for (let day = 1; day <= MAX_CHALLENGE_DAY; day++) {
      const { turns } = getDailySpeaking(day);
      expect(turns).toHaveLength(1);
      expect(turns[0]!.clip, `${turns[0]!.id} has a rendered model answer`).not.toBeNull();
      expect(turns[0]!.clip!.words.length).toBe(turns[0]!.script.match(/\S+/g)!.length);
    }
  });

  it("carries the examiner's clips for every line she says on that turn, and only those", () => {
    const { day, turns, examinerClips } = getDailySpeaking(5);
    const turn = turns[0]!;
    expect(day).toBe(5);
    const lines = [askLine(turn, true), askLine(turn, false), OWN_WORDS_LINE, THANK_YOU_LINE];
    expect(Object.keys(examinerClips).sort()).toEqual([...new Set(lines)].sort());
    for (const line of lines) expect(examinerClips[line]!.url).toMatch(/^https:\/\//);
  });
});
