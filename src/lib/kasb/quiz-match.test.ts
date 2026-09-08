import { describe, expect, it } from "vitest";

import { AREAS, CARDS, type RiasecType } from "@/data/kasb/quiz";

import { matchJobs } from "./quiz-match";
import type { Answers } from "./quiz-core";

/**
 * A full answer set: the named types get "Bu men!", everything else the mild
 * "Unchamas" a real reader gives most cards.
 */
function reader(
  types: RiasecType[],
  picks: Partial<Record<"route" | "study" | "english", number>> = {},
  /** Bitmask over `AREAS`. 0 — the default — is "no filter". */
  areas = 0,
): Answers {
  return CARDS.map((card) => {
    if (card.kind === "pick") return picks[card.id] ?? 3;
    if (card.kind === "areas") return areas;
    return types.includes(card.type) ? 3 : 1;
  });
}

/** The bit for one area, by id — so a test names an area rather than a number. */
function areaBit(id: string): number {
  const i = AREAS.findIndex((a) => a.id === id);
  if (i < 0) throw new Error(`no such area: ${id}`);
  return 1 << i;
}

describe("matchJobs", () => {
  it("returns six plates from at least three fields", async () => {
    const { matches } = await matchJobs(reader(["I"]));
    expect(matches).toHaveLength(6);
    expect(new Set(matches.map((m) => m.fieldSlug)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(matches.map((m) => m.id)).size).toBe(6);
  });

  it("hands back the reader's Holland code", async () => {
    const { code } = await matchJobs(reader(["A", "S"]));
    expect(code).toHaveLength(3);
    expect(code.slice(0, 2).sort()).toEqual(["A", "S"]);
  });

  it("keeps a degree off the table for a reader who said they cannot", async () => {
    // The whole promise of asking the constraints first. A fifteen-year-old
    // who has to earn within a year must not be handed six plates that all
    // start with six years of medical school — and under the old weighted
    // score they were, because a strong interest match outscored the penalty.
    const { matches } = await matchJobs(reader(["S", "I"], { study: 0 }));
    expect(matches.every((m) => !m.degree || m.compromise === "zone")).toBe(true);
  });

  it("honours the route the reader picked", async () => {
    const remote = await matchJobs(reader(["I"], { route: 0, study: 3 }));
    expect(remote.matches.every((m) => m.kind === "remote" || m.compromise)).toBe(true);

    const local = await matchJobs(reader(["S"], { route: 2, study: 3 }));
    expect(local.matches.every((m) => m.kind === "local" || m.compromise)).toBe(true);
  });

  it("names the compromise rather than quietly making it", async () => {
    // Route first, study second: a teenager can change where they work far
    // more easily than they can find six years of tuition.
    const tight = await matchJobs(reader(["A"], { route: 1, study: 0 }));
    expect(tight.matches).toHaveLength(6);
    for (const m of tight.matches) {
      if (m.compromise) expect(["area", "route", "zone"]).toContain(m.compromise);
      // A compromised plate says so in its own sentence.
      if (m.compromise === "zone") {
        expect((m.why as { uz: string }).uz).toMatch(/oʻqish/);
      }
    }
  });

  /**
   * The areas card is a filter, and every other test in this file passes it a
   * 0 — so until these two, the only path with coverage was the one where it
   * does nothing. The client could not even draw the card; the filter behind it
   * had never been asserted on.
   */
  it("draws only from the areas the reader picked", async () => {
    const fields = AREAS.find((a) => a.id === "tech")!.fields;
    const inside = new Set<string>(fields);

    // The contrast is the point: the same reader, unfiltered, leaves the area
    // for most of their plates. Without this line the test below would pass on
    // a filter that did nothing at all.
    const free = await matchJobs(reader(["I"]));
    expect(free.matches.some((m) => !inside.has(m.fieldSlug))).toBe(true);

    const narrowed = await matchJobs(reader(["I"], {}, areaBit("tech")));
    expect(narrowed.matches).toHaveLength(6);
    for (const m of narrowed.matches) {
      expect(inside.has(m.fieldSlug), `${m.fieldSlug} is outside tech`).toBe(true);
      expect(m.compromise).toBeUndefined();
    }
  });

  it("names the widening when one area cannot fill six plates", async () => {
    // Science under the tightest study ceiling cannot supply six, so the
    // matcher reaches outside — and each plate it reaches for has to say so.
    const { matches } = await matchJobs(reader(["A"], { study: 0 }, areaBit("science")));
    const inside = new Set<string>(AREAS.find((a) => a.id === "science")!.fields);
    const outside = matches.filter((m) => !inside.has(m.fieldSlug));

    // Guards the test against passing vacuously if the pools ever change.
    expect(outside.length).toBeGreaterThan(0);
    for (const m of outside) {
      expect(m.compromise, `${m.fieldSlug} was widened without saying so`).toBe("area");
      expect((m.why as { uz: string }).uz).toMatch(/sohalaringdan tashqarida/);
    }
  });

  it("flags a reader who expressed no direction", async () => {
    const flat = await matchJobs(CARDS.map((c) => (c.kind === "pick" ? 3 : 3)));
    expect(flat.flat).toBe(true);
    // Still six plates, still filtered by the constraints — just not presented
    // as a finding about them.
    expect(flat.matches).toHaveLength(6);
    expect(flat.matches.every((m) => m.match === 55)).toBe(true);
  });

  it("prints a reason and a real link on every card", async () => {
    const { matches } = await matchJobs(reader(["A", "E"]));
    for (const m of matches) {
      expect(m.href).toBe(`/kasb/${m.fieldSlug}/${m.id}`);
      const why = m.why as { uz: string; en: string };
      expect(why.uz.endsWith(".")).toBe(true);
      expect(why.en.endsWith(".")).toBe(true);
      expect(why.uz).not.toBe(why.en);
      expect(m.payUsd).toBeGreaterThan(0);
      expect(m.match).toBeGreaterThanOrEqual(40);
      expect(m.match).toBeLessThanOrEqual(99);
    }
  });

  it("does not print one reason six times", async () => {
    const { matches } = await matchJobs(reader(["S"], { study: 3 }));
    expect(new Set(matches.map((m) => (m.why as { uz: string }).uz)).size).toBeGreaterThanOrEqual(3);
  });

  it("scores a clear leaning well above a reader with none", async () => {
    // The old form of this compared a one-type reader against a four-type one
    // and expected the narrower to score higher. Under a fit measure that is
    // not true and should not be: a reader who embraced Investigative,
    // Artistic, Social and Enterprising and refused the other two has a broad
    // profile, not an absent one, and `marketing` genuinely looks like that.
    // The contract worth holding is against a reader who said nothing at all.
    const sharp = await matchJobs(reader(["I"], { study: 3 }));
    const broad = await matchJobs(reader(["I", "A", "S", "E"], { study: 3 }));
    const none = await matchJobs(CARDS.map((c) => (c.kind === "scene" ? 2 : 3)));
    expect(none.flat).toBe(true);
    expect(sharp.matches[0].match).toBeGreaterThan(none.matches[0].match);
    expect(broad.matches[0].match).toBeGreaterThan(none.matches[0].match);
    expect(sharp.matches[0].match).toBeGreaterThan(75);
  });

  it("prints the six in the order of the number on them", async () => {
    // Not one reader: the printed figure is the congruence plus a ±2 nudge
    // from the correlation, and because congruence is averaged over tied code
    // positions it is a real number rather than an integer — so between two
    // fields half a step apart the nudge *can* invert a pair. Two cards in
    // every twelve hundred did, before `matchPercent`'s running cap. One
    // reader would not have caught it.
    const readers: Answers[] = [
      reader(["I", "C"], { route: 0, study: 2 }),
      reader(["R"], { study: 0 }),
      reader(["S", "E"], { route: 2 }),
      reader(["A", "S"], { study: 3 }),
      reader(["R", "I", "C"], { route: 1, study: 2 }),
      reader(["E"], { study: 1 }, areaBit("business")),
    ];
    for (const answers of readers) {
      const pcts = (await matchJobs(answers)).matches.map((m) => m.match);
      expect([...pcts], JSON.stringify(pcts)).toEqual([...pcts].sort((a, b) => b - a));
    }
  });

  it("prints a number that varies rather than one that decorates", async () => {
    // The defect this replaced: a straight read of the correlation put every
    // reader's best plate between 81 and 97, median 91, so the figure said the
    // same thing to everybody. Congruence spreads, and the six cards no longer
    // carry one number between them.
    const seen = new Set<number>();
    let sameAcrossPage = 0;
    const readers: RiasecType[][] = [["R"], ["I"], ["A"], ["S"], ["E"], ["C"],
      ["R", "I"], ["S", "E"], ["A", "C"], ["I", "C"], ["R", "S"], ["A", "E"]];
    for (const types of readers) {
      const pcts = (await matchJobs(reader(types))).matches.map((m) => m.match);
      pcts.forEach((p) => seen.add(p));
      if (new Set(pcts).size === 1) sameAcrossPage++;
    }
    expect(seen.size).toBeGreaterThan(8);
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(15);
    expect(sameAcrossPage).toBeLessThan(readers.length / 4);
  });

  it("is deterministic — the same code always rebuilds the same page", async () => {
    const a = reader(["R", "C"], { route: 1, study: 2 });
    expect(await matchJobs(a)).toEqual(await matchJobs(a));
  });
});
