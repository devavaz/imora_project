import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { parseStress } from "@/lib/roadmap/types";
import {
  ROADMAP_UNIT_IDS,
  audioMatches,
  getRoadmapAudio,
  getRoadmapRoad,
  getRoadmapUnit,
  parseUnit,
} from "./roadmap";

const UNITS_DIR = join(process.cwd(), "content/roadmap/units");
const AUDIO_DIR = join(process.cwd(), "content/roadmap/audio");
const read = (dir: string, id: string) => JSON.parse(readFileSync(join(dir, `${id}.json`), "utf8"));

describe("the roadmap files and the registry agree", () => {
  it("registers every unit file and nothing else", () => {
    const files = readdirSync(UNITS_DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .sort();
    expect([...ROADMAP_UNIT_IDS].sort()).toEqual(files);
  });

  it("puts every written unit on the road, and marks exactly those live", () => {
    const road = getRoadmapRoad();
    const live = road.nodes.filter((n) => n.live).map((n) => n.id).sort();
    expect(live).toEqual([...ROADMAP_UNIT_IDS].sort());
  });
});

describe.each(ROADMAP_UNIT_IDS)("unit %s", (id) => {
  it("parses — a bad unit fails here, not on the page", () => {
    const unit = parseUnit(id, read(UNITS_DIR, id));
    expect(unit.words.length).toBeGreaterThanOrEqual(4);
  });

  it("marks exactly one stressed syllable per word", async () => {
    const unit = (await getRoadmapUnit(id))!;
    for (const w of unit.words) {
      const loud = w.stress.split("·").filter((p) => /[A-Z]/.test(p) && p === p.toUpperCase());
      expect(`${w.word}: ${loud.length}`).toBe(`${w.word}: 1`);
      // The syllables spell the word, so the tap targets are the word itself.
      expect(parseStress(w.stress).syllables.join("").replace(/[^a-z]/g, "")).toBe(
        w.word.toLowerCase().replace(/[^a-z]/g, ""),
      );
    }
  });

  it("uses every word in the talk or the model answer at least once", async () => {
    // A word met on a card and never heard again is a word the unit taught once.
    const unit = (await getRoadmapUnit(id))!;
    const heard = `${unit.dictation.text} ${unit.shadowing.script}`.toLowerCase();
    const missing = unit.words.filter((w) => !heard.includes(w.word.toLowerCase().slice(0, -1)));
    expect(missing.map((w) => w.word)).toEqual([]);
  });

  it("has rendered audio that still matches its text", async () => {
    // A script edited after the render leaves word times that address the
    // wrong words; the loader refuses that audio, so the step would go silent.
    // Re-run `npm run roadmap:audio -- --unit=<id>` after editing a unit.
    const unit = (await getRoadmapUnit(id))!;
    expect(audioMatches(unit, read(AUDIO_DIR, id))).toBe(true);
    expect(await getRoadmapAudio(unit)).not.toBeNull();
  });
});
