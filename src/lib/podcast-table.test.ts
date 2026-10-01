import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import type { PodcastTableExercise } from "@/data/bbc/table-exercise";
import type { TimedTranscript } from "@/data/bbc/timings";

import { checkTable, fitsWordLimit, locate } from "./podcast-table";

const TABLES = join(process.cwd(), "content/podcast/tables");
const EPISODES = join(process.cwd(), "content/podcast/episodes");
const TIMINGS = join(process.cwd(), "src/data/bbc/timings");

const read = <T,>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const files = readdirSync(TABLES).filter((f) => f.endsWith(".json"));

describe("podcast table exercises", () => {
  it("has at least one", () => expect(files.length).toBeGreaterThan(0));

  for (const file of files) {
    it(`${file} passes every quality check`, () => {
      const ex = read<PodcastTableExercise>(join(TABLES, file));
      expect(ex.id + ".json").toBe(file);
      const episodePath = join(EPISODES, file);
      expect(existsSync(episodePath), "episode exists").toBe(true);
      const episode = read<{ transcript: string }>(episodePath);
      const timingsPath = join(TIMINGS, file);
      const timings = existsSync(timingsPath) ? read<TimedTranscript>(timingsPath) : null;
      expect(checkTable(ex, episode.transcript, timings)).toEqual([]);
    });
  }
});

describe("fitsWordLimit", () => {
  it("one word and/or a number", () => {
    expect(fitsWordLimit("1989", "ONE WORD AND/OR A NUMBER")).toBe(true);
    expect(fitsWordLimit("pool 25", "ONE WORD AND/OR A NUMBER")).toBe(true);
    expect(fitsWordLimit("big pool", "ONE WORD AND/OR A NUMBER")).toBe(false);
  });
  it("one word only", () => {
    expect(fitsWordLimit("neutral", "ONE WORD ONLY")).toBe(true);
    expect(fitsWordLimit("very neutral", "ONE WORD ONLY")).toBe(false);
  });
});

describe("locate", () => {
  const timings = {
    id: "x", model: "x", matchRate: 1,
    segments: [{
      speaker: null, start: 0, end: 5, text: "",
      words: ["he", "was", "humiliated", "by", "tweaking", "the", "way"].map((word, i) => ({ word, start: i, end: i + 1 })),
    }],
  } as TimedTranscript;
  it("finds an exact phrase", () => expect(locate(timings, "by tweaking the way")).toBe(3));
  it("survives one misheard word", () => expect(locate(timings, "was ameliorated by tweaking the")).toBe(1));
  it("gives up when nothing matches", () => expect(locate(timings, "completely different words here")).toBeNull());
});
