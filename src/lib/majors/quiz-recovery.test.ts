/**
 * Does the majors quiz find the programme a reader actually belongs in — and
 * does the number it prints mean anything?
 *
 * Two halves, and the second is the one this codebase has never had. `/kasb`'s
 * model shipped on figures nobody could re-run and a `matchPercent` whose
 * anchors came from a measurement that no longer exists; `quiz-recovery.test.ts`
 * next door is the retro-fit. This suite is what that would have looked like if
 * it had been written first.
 *
 * Every floor here follows one discipline: **run it, take the measured value,
 * set the floor 3·SE below, and record the measured number in the comment.**
 * A floor set at the measured value fails half the time for nothing; one set by
 * taste tells the next person nothing about how much room they have.
 */

import { describe, expect, it } from "vitest";

import { margin } from "@/lib/quiz/sim";
import { FIT_CEILING, FIT_FLOOR, matchPercent } from "./quiz-match";
import { pick, streamFor } from "@/lib/quiz/rng";
import { correlateVectors } from "@/lib/quiz/riasec";
import {
  FACET_IDS,
  INTEREST_TARGETS,
  MAJOR_IDS,
  SUBJECT_IDS,
  majorPosterior,
  majorShape,
  type MajorAnswers,
} from "./quiz-model";
import {
  TWIN_OF,
  drawMajorReader,
  onlyChannels,
  shiftInterest,
  shiftSubject,
} from "./quiz-sim";

/**
 * 800 readers, which is a 3·SE margin of ~4.9 points at p ≈ 0.7 and keeps the
 * whole suite inside about fifteen seconds. Raising it narrows every floor
 * above; the floors are written as `measured − margin(measured, READERS)` so
 * that they follow rather than needing to be re-derived by hand.
 */
const READERS = 800;

function placeOf(answers: MajorAnswers, id: string): number {
  return majorPosterior(answers).findIndex((m) => m.id === id);
}

describe("the simulator carries the redundancy the model corrects for", () => {
  it("correlates a subject rating with its interest twin", () => {
    // The subject channel's low weight is justified by a design effect that
    // assumes these are correlated. If they were not, the correction would be
    // fixing nothing and should be deleted rather than defended.
    //
    // Measured 0.27 at the item level, against a published r ~ .40-.60 between
    // *scales* — single items are attenuated by their own unreliability, so the
    // simulator is conservative here rather than wrong. See `quiz-sim.ts`.
    const rng = streamFor("majors:twins");
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < 600; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const reader = drawMajorReader(m, rng);
      if (reader.careless) continue;
      for (let j = 0; j < SUBJECT_IDS.length; j++) {
        const twin = TWIN_OF[j];
        if (!twin) continue;
        xs.push(reader.answers.subject[j] as number);
        ys.push(reader.answers.interest[twin[0]] as number);
      }
    }
    const r = correlateVectors(xs, ys);
    expect(r).toBeGreaterThan(0.15);
    expect(r).toBeLessThan(0.45);
  });

  it("leaves history without a twin, because it has none", () => {
    // Seven of nine subjects are redundant with an interest item and two are
    // not. A correction applied as though all nine were would be the wrong
    // correction, so the gap is asserted rather than left to be noticed.
    const at = SUBJECT_IDS.indexOf("history" as never);
    expect(TWIN_OF[at]).toBeNull();
  });
});

describe("recovery", () => {
  it("puts the right major first, and in the six shown", () => {
    const rng = streamFor("majors:recovery");
    let top1 = 0;
    let top6 = 0;
    for (let i = 0; i < READERS; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const at = placeOf(drawMajorReader(m, rng).answers, MAJOR_IDS[m]);
      if (at === 0) top1++;
      if (at >= 0 && at < 6) top6++;
    }
    // Measured 0.667 and 0.892 over 85 majors — better than the career quiz
    // manages over 55 fields (0.51 / 0.88), which is what the two extra
    // channels are for.
    expect(top1 / READERS).toBeGreaterThan(0.667 - margin(0.667, READERS));
    expect(top6 / READERS).toBeGreaterThan(0.892 - margin(0.892, READERS));
  }, 120_000);

  it("counts a near-identical major as a hit, since the reader is not misled", () => {
    // Chemical and materials engineering correlate 0.93 on everything the model
    // sees. Ranking one above the other is not an error a reader can act on
    // wrongly — both are on the page. Measured 0.684, against 0.667 for exact
    // recovery: the gap is small, which is itself the finding — the model's
    // misses are mostly *not* near-misses onto a lookalike.
    const rng = streamFor("majors:recovery-dup");
    let hits = 0;
    for (let i = 0; i < READERS; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const top = majorPosterior(drawMajorReader(m, rng).answers)[0].id;
      if (
        top === MAJOR_IDS[m] ||
        correlateVectors(majorShape(top), majorShape(MAJOR_IDS[m])) >= 0.9
      ) {
        hits++;
      }
    }
    expect(hits / READERS).toBeGreaterThan(0.684 - margin(0.684, READERS));
  }, 120_000);
});

describe("every channel earns its place", () => {
  it("beats interests alone, and interests plus subjects", () => {
    // The tests that stop someone deleting a channel as redundant. Measured:
    // interests 0.499, + subjects 0.613, + values 0.667. Each step is real.
    const rng = streamFor("majors:ablation");
    let interest = 0;
    let plusSubject = 0;
    let all = 0;
    for (let i = 0; i < READERS; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const { answers } = drawMajorReader(m, rng);
      const id = MAJOR_IDS[m];
      if (placeOf(onlyChannels(answers, ["interest"]), id) === 0) interest++;
      if (placeOf(onlyChannels(answers, ["interest", "subject"]), id) === 0) plusSubject++;
      if (placeOf(answers, id) === 0) all++;
    }
    expect(plusSubject / READERS).toBeGreaterThan(interest / READERS + 0.05);
    expect(all / READERS).toBeGreaterThan(plusSubject / READERS + 0.02);
  }, 120_000);
});

describe("the number the card prints", () => {
  it("means what it says, decile by decile", () => {
    // The assertion the career quiz never had. Untempered, this model reports a
    // mean top-1 posterior of 0.99 to readers it gets right 79% of the time and
    // 0.66 to readers it gets right 38% of the time — arithmetically fine and a
    // lie on screen. `TEMPERING` is what fixes it, and this is what proves it:
    // measured mean gap 0.029, worst decile 0.087.
    const rng = streamFor("majors:calibration");
    const buckets = Array.from({ length: 10 }, () => ({ n: 0, claimed: 0, hit: 0 }));
    for (let i = 0; i < READERS; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const post = majorPosterior(drawMajorReader(m, rng).answers);
      const b = Math.min(9, Math.floor(post[0].p * 10));
      buckets[b].n++;
      buckets[b].claimed += post[0].p;
      if (post[0].id === MAJOR_IDS[m]) buckets[b].hit++;
    }
    const live = buckets.filter((b) => b.n >= 50);
    // A model that piles every reader into one decile is trivially "calibrated"
    // there and says nothing; spread is part of the claim.
    expect(live.length).toBeGreaterThanOrEqual(4);
    for (const b of live) {
      expect(Math.abs(b.claimed / b.n - b.hit / b.n)).toBeLessThan(0.12);
    }
  }, 120_000);
});

describe("response style does not decide the answer", () => {
  it("survives a reader who says yes to everything", () => {
    // Measured: leader held 0.799, true major still in the six 0.881 — against
    // 0.892 for the same readers unshifted. So moving every interest answer up
    // a whole point costs the *page* about one point of top-six recovery, while
    // reshuffling the single leader one time in five.
    //
    // That split is the honest cost of a likelihood, which has to explain the
    // actual numbers rather than centring them away, and it is the trade the
    // career model's header describes making. What the reader is shown is the
    // six, and the six barely move.
    const rng = streamFor("majors:shift-interest");
    let held = 0;
    let stillSix = 0;
    for (let i = 0; i < READERS; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const { answers } = drawMajorReader(m, rng);
      const before = majorPosterior(answers)[0].id;
      const after = majorPosterior(shiftInterest(answers, 1));
      if (after[0].id === before) held++;
      if (after.slice(0, 6).some((x) => x.id === MAJOR_IDS[m])) stillSix++;
    }
    expect(held / READERS).toBeGreaterThan(0.799 - margin(0.799, READERS));
    expect(stillSix / READERS).toBeGreaterThan(0.881 - margin(0.881, READERS));
  }, 120_000);

  it("survives a modest reader who marks every subject down", () => {
    // The reason the subject channel has an elevation parameter of its own:
    // rating every subject low is a statement about confidence, not about which
    // major suits you. Measured: leader held 0.93.
    const rng = streamFor("majors:shift-subject");
    let held = 0;
    for (let i = 0; i < READERS; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const { answers } = drawMajorReader(m, rng);
      const before = majorPosterior(answers)[0].id;
      if (majorPosterior(shiftSubject(answers, -1))[0].id === before) held++;
    }
    expect(held / READERS).toBeGreaterThan(0.88);
  }, 120_000);
});

describe("one misread question", () => {
  it("rarely drops the right major out of the six", () => {
    // Measured 0.9%. The career quiz's equivalent is 1.3%.
    const rng = streamFor("majors:nudge");
    let held = 0;
    let dropped = 0;
    for (let i = 0; i < READERS; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const { answers } = drawMajorReader(m, rng);
      const id = MAJOR_IDS[m];
      const at = placeOf(answers, id);
      if (at < 0 || at >= 6) continue;
      held++;
      const item = pick(rng, FACET_IDS.length);
      const step = rng() < 0.5 ? 1 : -1;
      const moved = answers.interest.map((a, k) =>
        k === item && a !== null ? Math.max(0, Math.min(3, a + step)) : a,
      );
      if (placeOf({ ...answers, interest: moved }, id) >= 6) dropped++;
    }
    expect(dropped / held).toBeLessThan(0.05);
  }, 120_000);
});

describe("the anchors the printed percentage is built on", () => {
  it("still bracket the fits this corpus produces", () => {
    // The career quiz's anchors came from a measurement nobody could re-run, so
    // editing a profile moved the number on every card with nothing to say so.
    // These are re-derived here from the same seed: change `MAJOR_FACETS`,
    // `MAJOR_VALUES` or `TEMPERING` and this fails, which is the cue to
    // re-measure rather than a reason to widen the tolerance.
    const rng = streamFor("majors:anchors");
    const fits: number[] = [];
    const first: number[] = [];
    const sixth: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const m = pick(rng, MAJOR_IDS.length);
      const top = majorPosterior(drawMajorReader(m, rng).answers).slice(0, 6);
      for (const f of top) fits.push(f.fit);
      first.push(top[0].fit);
      sixth.push(top[5].fit);
    }
    fits.sort((a, b) => a - b);
    const at = (p: number) => fits[Math.floor(p * (fits.length - 1))];

    expect(at(0.01)).toBeCloseTo(FIT_FLOOR, 2);
    expect(at(0.99)).toBeCloseTo(FIT_CEILING, 2);

    // And the map has to produce a *spread*. A calibration that puts every
    // reader between 91 and 94 is arithmetically fine and useless — the card
    // would be decoration. Measured: first plate 78, sixth 70.
    const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
    const top = matchPercent(median(first));
    const bottom = matchPercent(median(sixth));
    expect(top).toBeGreaterThanOrEqual(75);
    expect(bottom).toBeLessThanOrEqual(72);
    expect(top - bottom).toBeGreaterThanOrEqual(5);
  }, 120_000);
});

describe("the corpus keeps its shape", () => {
  it("gives every major an interest target inside the answer scale", () => {
    for (let m = 0; m < MAJOR_IDS.length; m++) {
      for (const t of INTEREST_TARGETS[m]) {
        expect(t, `${MAJOR_IDS[m]} predicts an answer off the scale`).toBeGreaterThanOrEqual(0);
        expect(t).toBeLessThanOrEqual(3);
      }
    }
  });

  it("returns a posterior that sums to one over the majors in play", () => {
    const rng = streamFor("majors:sums");
    const { answers } = drawMajorReader(3, rng);
    const all = majorPosterior(answers);
    expect(all.reduce((s, m) => s + m.p, 0)).toBeCloseTo(1, 6);

    // And over a filtered set, which is what the Gottfredson filter produces.
    const some = new Set(MAJOR_IDS.slice(0, 12));
    const few = majorPosterior(answers, some);
    expect(few).toHaveLength(12);
    expect(few.reduce((s, m) => s + m.p, 0)).toBeCloseTo(1, 6);
  });

  it("ranks by p and prints a fit that never contradicts it", () => {
    const rng = streamFor("majors:monotone");
    const { answers } = drawMajorReader(17, rng);
    const ranked = majorPosterior(answers);
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i].p).toBeLessThanOrEqual(ranked[i - 1].p);
      expect(ranked[i].fit).toBeLessThanOrEqual(ranked[i - 1].fit + 1e-12);
    }
  });

  it("scores nothing when nothing has been answered", () => {
    const blank: MajorAnswers = {
      interest: FACET_IDS.map(() => null),
      subject: SUBJECT_IDS.map(() => null),
      value: [null, null, null],
    };
    const ranked = majorPosterior(blank);
    expect(ranked).toHaveLength(MAJOR_IDS.length);
    for (const m of ranked) expect(m.fit).toBe(0);
    // A flat prior over 85 — every major exactly as likely as every other.
    for (const m of ranked) expect(m.p).toBeCloseTo(1 / MAJOR_IDS.length, 6);
  });
});
