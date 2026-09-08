import { describe, expect, it } from "vitest";

import { FIELDS } from "@/data/kasb/fields";
import {
  CARDS,
  EARLY_EXIT_AFTER,
  FACETS,
  type FacetId,
  FIELD_RIASEC,
  SCENE_CHOICES,
  SCENE_COUNT,
  TYPES,
  type RiasecProfile,
  type RiasecType,
} from "@/data/kasb/quiz";
import { FIELD_TARGETS } from "./quiz-model";
import type { FieldSlug } from "@/data/kasb/layout";

import {
  CARD_COUNT,
  DISTINCT_BELOW,
  canFinishEarly,
  compassPoint,
  correlate,
  decodeAnswers,
  distinctFields,
  encodeAnswers,
  englishOf,
  fieldSimilarity,
  hollandCode,
  isFlatProfile,
  isValidAnswers,
  rankAllFields,
  rankFields,
  riasecProfile,
  routeOf,
  typePoint,
  zoneCeilingOf,
  type Answers,
} from "./quiz-core";

/** Answer every scene the same way; take the first option on every pick. */
function uniform(value: number): Answers {
  return CARDS.map((card) => (card.kind === "scene" ? value : 0));
}

/** "Bu men!" to the named types, "Yoʻq" to the rest. */
function likes(types: RiasecType[], picks: Record<string, number> = {}): Answers {
  return CARDS.map((card) => {
    if (card.kind === "pick") return picks[card.id] ?? 0;
    // 0 is the empty mask: no area filter, the whole catalogue in play.
    if (card.kind === "areas") return 0;
    return types.includes(card.type) ? 3 : 0;
  });
}

/** The answers a reader would give if they were exactly what a field predicts. */
function idealReaderFor(slug: FieldSlug): Answers {
  const at = (Object.keys(FIELD_RIASEC) as FieldSlug[]).indexOf(slug);
  const target = FIELD_TARGETS[at];
  return CARDS.map((card) => {
    if (card.kind !== "scene") return 0;
    const facet = FACETS.findIndex((f) => f.id === card.facet);
    return Math.max(0, Math.min(3, Math.round(target[facet])));
  });
}

/** Answer the named facets at the given level; everything else in the middle. */
function answersFor(levels: Partial<Record<FacetId, number>>): Answers {
  return CARDS.map((card) => {
    if (card.kind === "pick") return 0;
    if (card.kind === "areas") return 0;
    return levels[card.facet] ?? 1;
  });
}

function profileOf(scores: Partial<Record<RiasecType, number>>): RiasecProfile {
  return Object.fromEntries(TYPES.map((t) => [t, scores[t] ?? 0])) as RiasecProfile;
}

describe("the deck", () => {
  it("asks every constraint before any scene", () => {
    // Not cosmetic. They are filters on what can be shown at all, so every
    // scene after them is doing work on jobs the reader could actually take.
    // Four of them: the three picks, then the areas card, which is the
    // coarsest filter of the lot and the only multi-select.
    expect(CARDS.slice(0, 3).every((c) => c.kind === "pick")).toBe(true);
    expect(CARDS[3].kind).toBe("areas");
    expect(CARDS.slice(4).every((c) => c.kind === "scene")).toBe(true);
  });

  it("carries four scenes for each of Holland's six types", () => {
    expect(SCENE_COUNT).toBe(24);
    for (const type of TYPES) {
      const n = CARDS.filter((c) => c.kind === "scene" && c.type === type).length;
      expect(n, type).toBe(4);
    }
  });

  it("deals the scenes one type at a time, round robin", () => {
    // The invariant that makes stopping early honest: every type has one
    // reading by scene six and two by scene twelve. Ordered R R R R I I I I,
    // a reader who quit at ten would have a profile that is not short but
    // wrong — never asked whether they like people.
    const scenes = CARDS.filter((c) => c.kind === "scene");
    scenes.forEach((card, i) => {
      expect(card.type, `scene ${i + 1}`).toBe(TYPES[i % TYPES.length]);
    });
  });

  it("lets the reader stop once every type has been read three times", () => {
    // The four constraint cards, then three full passes of the hexagon. Two
    // was measured and did not hold — see `EARLY_EXIT_AFTER`.
    expect(EARLY_EXIT_AFTER).toBe(4 + TYPES.length * 3);
    expect(canFinishEarly(CARDS.map(() => null))).toBe(false);
    const partial = CARDS.map((_, i) => (i < EARLY_EXIT_AFTER ? 1 : null));
    expect(canFinishEarly(partial)).toBe(true);
    expect(canFinishEarly(partial.map((v, i) => (i < EARLY_EXIT_AFTER - 1 ? v : null)))).toBe(false);
  });

  it("ships both languages on every card, choice and option", () => {
    const both = (t: { uz: string; en: string }) => {
      expect(t.uz.length).toBeGreaterThan(0);
      expect(t.en.length).toBeGreaterThan(0);
      expect(t.uz).not.toBe(t.en);
    };
    for (const card of CARDS) {
      both(card.text as { uz: string; en: string });
      if (card.kind === "pick") for (const o of card.options) both(o as { uz: string; en: string });
    }
    for (const c of SCENE_CHOICES) both(c as { uz: string; en: string });
  });

  it("keeps every pick inside the four values a code can carry", () => {
    for (const card of CARDS) {
      if (card.kind === "pick") expect(card.options.length).toBeLessThanOrEqual(4);
    }
  });
});

describe("field profiles", () => {
  const slugs = Object.keys(FIELD_RIASEC) as FieldSlug[];

  it("covers every field in the catalogue, 0–5 on each type", () => {
    expect(slugs.length).toBe(FIELDS.length);
    for (const field of FIELDS) {
      const p = FIELD_RIASEC[field.slug];
      expect(p, `${field.slug} has no profile`).toBeDefined();
      for (const type of TYPES) {
        expect(p[type], `${field.slug}.${type}`).toBeGreaterThanOrEqual(0);
        expect(p[type], `${field.slug}.${type}`).toBeLessThanOrEqual(5);
      }
    }
  });

  it("gives every field a shape, not a flat line", () => {
    // A field with the same score on all six correlates 0 with everybody: it
    // could never be matched to anyone, and would sit in the corpus unreachable.
    for (const slug of slugs) {
      const xs = TYPES.map((t) => FIELD_RIASEC[slug][t]);
      expect(Math.max(...xs) - Math.min(...xs), slug).toBeGreaterThan(1);
    }
  });

  it("gives no two fields the same shape", () => {
    const seen = new Map<string, FieldSlug>();
    for (const slug of slugs) {
      const key = TYPES.map((t) => FIELD_RIASEC[slug][t]).join(",");
      expect(seen.get(key), `${slug} duplicates ${seen.get(key)}`).toBeUndefined();
      seen.set(key, slug);
    }
  });
});

describe("the share code", () => {
  it("round-trips every answer set it is given", () => {
    const cases: Answers[] = [
      uniform(0),
      uniform(3),
      likes(["R", "I"]),
      CARDS.map((card, i) => (card.kind === "scene" ? i % 4 : i % card.options.length)),
    ];
    for (const answers of cases) {
      expect(decodeAnswers(encodeAnswers(answers))).toEqual([...answers]);
    }
  });

  it("refuses a code written by the previous deck", () => {
    // The v1 deck had seventeen cards and different items; scoring one of its
    // codes against this bank would print a confident, meaningless result.
    expect(decodeAnswers("1-BPfQK")).toBeNull();
  });

  it("refuses anything it did not write", () => {
    expect(decodeAnswers(null)).toBeNull();
    expect(decodeAnswers("")).toBeNull();
    expect(decodeAnswers("2AAA")).toBeNull();
    expect(decodeAnswers(`2${"A".repeat(8)}*`)).toBeNull();
  });

  it("refuses a code whose pick is out of range", () => {
    const answers = [...uniform(1)];
    answers[CARDS.findIndex((c) => c.kind === "pick" && c.id === "english")] = 3;
    expect(isValidAnswers(answers)).toBe(false);
    expect(decodeAnswers(encodeAnswers(answers))).toBeNull();
  });
});

describe("the profile", () => {
  it("is the mean per type, so a half-finished deck is not skewed", () => {
    // Stopping at the early exit leaves the types answered an unequal number
    // of times, by one. A sum would rank the type that happened to be asked
    // once more above the reader's own answers.
    const partial = CARDS.map((card, i) => {
      if (card.kind === "pick") return 0;
      if (i > EARLY_EXIT_AFTER) return undefined as unknown as number;
      return 2;
    });
    const p = riasecProfile(partial.filter((v) => v !== undefined) as Answers);
    const xs = TYPES.map((t) => p[t]);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.01);
  });

  it("reads a reader's Holland code off the strongest types", () => {
    const p = riasecProfile(likes(["S", "A"]));
    expect(hollandCode(p, 2).sort()).toEqual(["A", "S"]);
  });
});

describe("correlation", () => {
  it("is 1 for the same shape at any level", () => {
    // The property cosine does not have, and the reason the match uses this:
    // liking everything twice as much is the same *direction*.
    const a = profileOf({ R: 1, I: 2, A: 3, S: 4, E: 5, C: 0 });
    const b = profileOf({ R: 2, I: 4, A: 6, S: 8, E: 10, C: 0 });
    expect(correlate(a, b)).toBeCloseTo(1, 6);
  });

  it("is −1 for the opposite shape and 0 for no shape", () => {
    const a = profileOf({ R: 5, I: 4, A: 3, S: 2, E: 1, C: 0 });
    const b = profileOf({ R: 0, I: 1, A: 2, S: 3, E: 4, C: 5 });
    expect(correlate(a, b)).toBeCloseTo(-1, 6);
    expect(correlate(profileOf({ R: 2, I: 2, A: 2, S: 2, E: 2, C: 2 }), a)).toBe(0);
  });
});

describe("ranking", () => {
  it("puts the fields a reader leaned into at the top", () => {
    const top = (types: RiasecType[], n = 8) =>
      rankFields(likes(types)).slice(0, n).map((f) => f.slug);
    expect(top(["I"])).toContain("it");
    expect(top(["A"], 6)).toContain("dizayn");
    expect(top(["S"])).toContain("parvarish");
    expect(top(["R"])).toContain("qurilish");
    expect(top(["C"])).toContain("moliya");
    expect(top(["E"])).toContain("diplomatiya");
  });

  it("puts a field first for the reader that field describes", () => {
    // The model's actual promise, tested against every field rather than
    // against an intuition about two of them: answer the deck the way a field
    // predicts, and that field comes back. All 55 land in the top three and
    // about 50 come first — the handful that do not are beaten by a field
    // whose basic interests really are near-identical, which is exactly what
    // `distinctFields` stops the reader ever being shown twice.
    //
    // This replaced a test asserting that `talim` ranks better for a Social +
    // Enterprising reader than for a purely Social one. It does not, and the
    // model is right: `likes()` builds an extreme that answers 3 or 0 and
    // nothing between, so the "S and E" reader overshoots teaching's moderate
    // Enterprising as badly as the "S only" reader undershoots it. An
    // intuition about two synthetic extremes is not a contract.
    let first = 0;
    for (const slug of Object.keys(FIELD_RIASEC) as FieldSlug[]) {
      const ranked = rankAllFields(idealReaderFor(slug)).map((f) => f.slug);
      const at = ranked.indexOf(slug);
      expect(at, `${slug} came ${at + 1}th, behind ${ranked[0]}`).toBeLessThan(3);
      if (at === 0) first++;
    }
    expect(first).toBeGreaterThanOrEqual(48);
  });

  it("does not put a caring field in front of someone who wants machines", () => {
    const top = rankFields(likes(["R"])).slice(0, 8).map((f) => f.slug);
    expect(top).not.toContain("logopediya");
    expect(top).not.toContain("psixologiya");
  });

  it("scores a reader who liked everything at zero against every field", () => {
    // The defect this whole rewrite is about. Under cosine, answering "Bu
    // men!" to all twenty-four produced a confident ranking — an artefact of
    // magnitude, since nothing had been said about *shape*. A correlation
    // reads it as what it is: no direction.
    const all = rankFields(uniform(3));
    expect(all.every((f) => f.score === 0)).toBe(true);
    expect(isFlatProfile(riasecProfile(uniform(3)))).toBe(true);
  });

  it("returns every field, in a stable order, whatever it is handed", () => {
    for (const answers of [uniform(0), uniform(3), likes(["R", "S"])]) {
      const all = rankFields(answers);
      expect(all.length).toBe(FIELDS.length);
      expect(new Set(all.map((f) => f.slug)).size).toBe(FIELDS.length);
      expect(all.every((f) => Number.isFinite(f.score))).toBe(true);
    }
    // Answering every card "Unchamas" and answering every card "Qiziq" is the
    // same reader with a different hand — no shape either way — so the leading
    // field must not depend on which hand it was. The order *below* the leader
    // is deliberately not asserted: the elevation the model marginalises over
    // absorbs most of a shift but not all of it near the ends of a four-point
    // scale (see `ELEVATIONS`), and both readers are flagged `flat` anyway, so
    // the page tells them it read no direction rather than ranking for them.
    expect(rankFields(uniform(1))[0].slug).toBe(rankFields(uniform(2))[0].slug);
    expect(isFlatProfile(riasecProfile(uniform(1)))).toBe(true);
    expect(isFlatProfile(riasecProfile(uniform(2)))).toBe(true);
  });
});

describe("the posterior", () => {
  it("sums to one over the catalogue", () => {
    for (const answers of [likes(["R"]), likes(["S", "E"]), uniform(2)]) {
      const total = rankAllFields(answers).reduce((sum, f) => sum + f.p, 0);
      expect(total).toBeCloseTo(1, 6);
    }
  });

  it("ranks by probability, and fit never contradicts it", () => {
    // `fit` is a monotone transform of the same likelihood, so a page ranked on
    // one and labelled with the other cannot disagree. If that ever stops being
    // true the card numbers start running back up the page.
    for (const answers of [likes(["I"]), likes(["A", "S"]), likes(["C"])]) {
      const ranked = rankAllFields(answers);
      for (let i = 1; i < ranked.length; i++) {
        expect(ranked[i - 1].p).toBeGreaterThanOrEqual(ranked[i].p);
        expect(ranked[i - 1].fit).toBeGreaterThanOrEqual(ranked[i].fit - 1e-12);
      }
    }
  });

  it("separates fields the six types cannot tell apart", () => {
    // `aviatsiya` and `oziqovqat` correlate 0.97 on RIASEC alone — both
    // practical, both procedural. The basic interests underneath them are not
    // alike at all, and a reader who wants instruments rather than samples
    // should be sent to one and not the other.
    const machines = answersFor({ machines: 3, protocol: 3, lifesci: 0, precision: 1 });
    const samples = answersFor({ lifesci: 3, precision: 3, machines: 0, protocol: 1 });
    const rank = (a: Answers, slug: FieldSlug) =>
      rankAllFields(a).findIndex((f) => f.slug === slug);
    expect(rank(machines, "aviatsiya")).toBeLessThan(rank(machines, "oziqovqat"));
    expect(rank(samples, "oziqovqat")).toBeLessThan(rank(samples, "aviatsiya"));
  });

  it("reads two Realistic readers who want different days differently", () => {
    const outdoors = answersFor({ outdoor: 3, physsci: 3, trades: 0, compute: 0 });
    const workshop = answersFor({ trades: 3, machines: 3, outdoor: 0, lifesci: 0 });
    const topOf = (a: Answers) => rankAllFields(a)[0].slug;
    expect(topOf(outdoors)).not.toBe(topOf(workshop));
  });

  it("says nothing loudly when the reader said nothing", () => {
    // Every card answered the same way carries no shape. The posterior must
    // not manufacture a winner out of the arithmetic.
    const spread = rankAllFields(uniform(2));
    expect(spread[0].p).toBeLessThan(0.2);
    expect(isFlatProfile(riasecProfile(uniform(2)))).toBe(true);
  });
});

describe("distinct fields", () => {
  it("never offers two fields that are the same shape", () => {
    for (const answers of [likes(["R"]), likes(["S", "E"]), likes(["I", "C"]), uniform(1)]) {
      const picked = distinctFields(rankFields(answers), 10).map((f) => f.slug);
      for (const a of picked)
        for (const b of picked)
          if (a !== b) expect(fieldSimilarity(a, b), `${a} vs ${b}`).toBeLessThan(DISTINCT_BELOW);
    }
  });

  it("keeps the best of a duplicated pair rather than dropping both", () => {
    const ranked = rankFields(likes(["R"]));
    const picked = distinctFields(ranked, 10);
    expect(picked[0].slug).toBe(ranked[0].slug);
    expect(picked).toHaveLength(10);
  });

  it("fills the list from the duplicates rather than coming up short", () => {
    // Asking for more distinct shapes than the catalogue holds must still
    // return the number asked for — a short list would lose a card on the page.
    const all = rankFields(likes(["C"]));
    const picked = distinctFields(all, all.length);
    expect(picked).toHaveLength(all.length);
    expect(new Set(picked.map((f) => f.slug)).size).toBe(all.length);
  });
});

describe("the compass", () => {
  it("puts Holland's types on a hexagon, opposites opposite", () => {
    const r = typePoint("R");
    const s = typePoint("S");
    expect(r.x).toBeCloseTo(-s.x, 6);
    expect(r.y).toBeCloseTo(-s.y, 6);
    const i = typePoint("I");
    const e = typePoint("E");
    expect(i.x).toBeCloseTo(-e.x, 6);
    expect(i.y).toBeCloseTo(-e.y, 6);
  });

  it("reproduces Prediger's two dimensions", () => {
    // Social is pure People, Realistic pure Things; Investigative is a blend
    // of Things and Ideas, Enterprising of People and Data, Conventional of
    // Data and Things.
    expect(typePoint("S")).toEqual({ x: expect.closeTo(1, 6), y: expect.closeTo(0, 6) });
    expect(typePoint("R")).toEqual({ x: expect.closeTo(-1, 6), y: expect.closeTo(0, 6) });
    expect(typePoint("I").x).toBeLessThan(0);
    expect(typePoint("I").y).toBeGreaterThan(0);
    expect(typePoint("E").x).toBeGreaterThan(0);
    expect(typePoint("E").y).toBeLessThan(0);
    expect(typePoint("C").x).toBeLessThan(0);
    expect(typePoint("C").y).toBeLessThan(0);
  });

  it("stays on the face and sends each type its own way", () => {
    for (const answers of [uniform(0), uniform(3), likes(["S"]), likes(["R", "C"])]) {
      const { x, y } = compassPoint(answers);
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(0.93);
    }
    expect(compassPoint(likes(["S"])).x).toBeGreaterThan(0.3);
    expect(compassPoint(likes(["R"])).x).toBeLessThan(-0.3);
    expect(compassPoint(likes(["A", "I"])).y).toBeGreaterThan(0.3);
    expect(compassPoint(likes(["C", "E"])).y).toBeLessThan(-0.3);
  });

  it("leaves an undifferentiated reader in the middle", () => {
    // Liking everything and liking nothing are the same statement about
    // direction, and both belong at the centre rather than pointed somewhere.
    expect(compassPoint(uniform(3))).toEqual({ x: 0, y: 0 });
    expect(compassPoint(uniform(0))).toEqual({ x: 0, y: 0 });
  });
});

describe("constraints", () => {
  it("reads each pick by name", () => {
    const answers = [...uniform(2)];
    const at = (id: string) => CARDS.findIndex((c) => c.kind === "pick" && c.id === id);
    answers[at("route")] = 1;
    answers[at("study")] = 0;
    answers[at("english")] = 2;
    expect(routeOf(answers)).toBe("abroad");
    expect(zoneCeilingOf(answers)).toBe(2);
    expect(englishOf(answers)).toBe("good");
  });

  it("maps the four study answers onto O*NET Job Zones 2 to 5", () => {
    const at = CARDS.findIndex((c) => c.kind === "pick" && c.id === "study");
    for (const [answer, zone] of [[0, 2], [1, 3], [2, 4], [3, 5]] as const) {
      const a = [...uniform(1)];
      a[at] = answer;
      expect(zoneCeilingOf(a)).toBe(zone);
    }
  });

  it("is the same length as the deck", () => {
    expect(CARD_COUNT).toBe(CARDS.length);
    // Three picks, the areas card, twenty-four scenes.
    expect(CARD_COUNT).toBe(28);
  });
});
