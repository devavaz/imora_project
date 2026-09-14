import { describe, expect, it } from "vitest";

import { MAJORS } from "@/data/majors/majors";
import { CLUSTERS, CLUSTER_ORDER, say } from "@/data/majors/layout";
import { mulberry32 } from "@/lib/quiz/rng";
import { allowedMajors } from "./quiz-core";
import { MAX_ITEMS, nextCard, totalAnswered, type Channel } from "./quiz-deck";
import { emptyAnswers, MAJOR_IDS, type MajorAnswers } from "./quiz-model";
import { drawMajorReader } from "./quiz-sim";
import { readRack } from "./rack";

const CLUSTER_OF = new Map(MAJORS.map((m) => [m.id, m.cluster]));

/** Play the adaptive deck against a reader who has already made up their mind. */
function run(target: string, seed: number, cards: number): MajorAnswers {
  const at = MAJOR_IDS.indexOf(target);
  const rng = mulberry32(seed);
  const reader = drawMajorReader(at, rng);
  const answers = emptyAnswers();
  const history: Channel[] = [];
  while (totalAnswered(answers) < Math.min(cards, MAX_ITEMS)) {
    const next = nextCard(answers, null, history, rng);
    if (!next) break;
    const { channel, index } = next.item;
    (answers[channel] as (number | null)[])[index] = reader.answers[channel][index] ?? 0;
    history.push(channel);
  }
  return answers;
}

describe("readRack", () => {
  it("is level at exactly the datum before anything is answered", () => {
    // The whole argument for the ratio. Raw posterior mass would put 17.6% in
    // engineering and 5.9% in agriculture here — the catalogue's shape drawn as
    // if it were the reader's, on card one, before they have said a word.
    const { levels, lead } = readRack(emptyAnswers(), null);
    for (const level of levels) expect(level).toBeCloseTo(0.5, 6);
    expect(lead).toBeNull();
  });

  it("stays level while only the constraints have been answered", () => {
    // The filter divides out of both halves of the ratio. Those four cards say
    // what is on offer, never what suits the reader, and the rack must not
    // claim otherwise by lurching while they are answered.
    for (const constraints of [
      [0, 0, 0, 0],
      [3, 2, 1, 0],
      [1, 1, 3, 2],
    ]) {
      const allowed = allowedMajors(constraints);
      const { levels, survivors } = readRack(emptyAnswers(), allowed);
      levels.forEach((level, i) => {
        expect(level).toBeCloseTo(survivors[i] === 0 ? 0 : 0.5, 6);
      });
    }
  });

  it("reports the same survivor count the result screen prints", () => {
    const constraints = [1, 1, 2, 1];
    const allowed = allowedMajors(constraints);
    const { left, corpus, survivors } = readRack(emptyAnswers(), allowed);
    expect(left).toBe(allowed.size);
    expect(corpus).toBe(MAJORS.length);
    expect(survivors.reduce((a, b) => a + b, 0)).toBe(left);
  });

  it("fills the reader's own field and drains the rest", () => {
    // One per broad field, so no field is carried by another's evidence.
    const probes = CLUSTER_ORDER.map(
      (slug) => MAJORS.find((m) => m.cluster === slug)!.id,
    );
    let hits = 0;

    for (const [n, id] of probes.entries()) {
      const answers = run(id, 11 + n * 37, MAX_ITEMS);
      const { levels, lead } = readRack(answers, null);
      const want = CLUSTER_OF.get(id)!;
      if (lead === want) {
        hits++;
        expect(levels[CLUSTER_ORDER.indexOf(want)]).toBeGreaterThan(0.5);
      }
    }
    // Not all ten: a simulated reader is drawn with real response noise, and one
    // in twenty is careless by construction. The claim is that the instrument
    // tracks the model, not that the model is never wrong.
    expect(hits).toBeGreaterThanOrEqual(7);
  });

  it("moves off the datum well before the deck ends", () => {
    // If it only resolved on the last card there would be nothing to watch, and
    // the strip would be decoration rather than an instrument.
    const answers = run(MAJORS.find((m) => m.cluster === "health")!.id, 5, 8);
    const { levels } = readRack(answers, null);
    expect(Math.max(...levels)).toBeGreaterThan(0.65);
  });

  it("strikes out a field the constraints have emptied, and never names it", () => {
    const allowed = new Set(
      MAJORS.filter((m) => m.cluster !== CLUSTER_ORDER[0]).map((m) => m.id),
    );
    const reading = readRack(emptyAnswers(), allowed);
    expect(reading.survivors[0]).toBe(0);
    expect(reading.levels[0]).toBe(0);
    expect(reading.lead).not.toBe(CLUSTER_ORDER[0]);
  });

  it("gives every field a label short enough for the rack to draw", () => {
    // Ten names across a 200-unit bench is 20 units each, and the drawing sets
    // them upright to buy that back — but a name long enough to reach the
    // bottom of the viewBox is still a name that gets clipped.
    for (const cluster of CLUSTERS) {
      for (const lang of ["uz", "en"] as const) {
        const label = say(cluster.short, lang);
        expect(label.length).toBeLessThanOrEqual(11);
        expect(label).not.toContain(".");
      }
    }
  });
});
