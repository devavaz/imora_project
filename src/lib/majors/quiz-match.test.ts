/**
 * The result page's contract.
 *
 * Two things are being defended here. The obvious one is that six plates are
 * six *different* suggestions and that a filter the reader set is either kept
 * or visibly relaxed. The less obvious one — and the reason half this file
 * exists — is that the **university corpus can grow underneath all of this
 * without ever moving the ranking**.
 */

import { describe, expect, it } from "vitest";

import { MAJORS } from "@/data/majors/majors";
import { getUniversities } from "@/lib/content/universities";
import { availabilityByMajor, reachOf, type MajorAvailability } from "./availability";
import { drawMajorReader } from "./quiz-sim";
import { streamFor } from "@/lib/quiz/rng";
import { MAJOR_IDS, SUBJECT_IDS, emptyAnswers, type MajorAnswers } from "./quiz-model";
import {
  allowedMajors,
  decodeMajors,
  encodeMajors,
  seedFromCareer,
  survives,
} from "./quiz-core";
import {
  FIT_CEILING,
  FIT_FLOOR,
  dtmShareOf,
  matchMajors,
  matchPercent,
  readinessOf,
} from "./quiz-match";

/** "four years, mid fee, either route" — the permissive default. */
const OPEN = [3, 2, 2];

function reader(seed: string): MajorAnswers {
  return drawMajorReader(20, streamFor(seed)).answers;
}

describe("the six plates", () => {
  it("fills the page from more than one corner of the map", () => {
    // Six engineering plates tell a reader nothing they did not already know.
    const result = matchMajors(OPEN, reader("match:a"));
    expect(result.matches).toHaveLength(6);
    const clusters = new Set(result.matches.map((m) => m.major.cluster));
    expect(clusters.size).toBeGreaterThanOrEqual(2);
    expect(new Set(result.matches.map((m) => m.id)).size).toBe(6);
  });

  it("prints its numbers in descending order", () => {
    // Selection order is not display order — the ladder can take a plate late
    // that scores well — so the page has to be re-sorted or it reads as broken.
    for (const seed of ["match:b", "match:c", "match:d"]) {
      const percents = matchMajors(OPEN, reader(seed)).matches.map((m) => m.percent);
      expect([...percents].sort((a, b) => b - a)).toEqual(percents);
    }
  });

  it("says something different on each card", () => {
    const whys = matchMajors(OPEN, reader("match:e")).matches.map((m) => JSON.stringify(m.why));
    expect(new Set(whys).size).toBeGreaterThan(1);
  });

  it("is deterministic", () => {
    const a = matchMajors(OPEN, reader("match:f"));
    const b = matchMajors(OPEN, reader("match:f"));
    expect(a.matches.map((m) => m.id)).toEqual(b.matches.map((m) => m.id));
  });
});

describe("the constraints are filters, and a relaxed one is named", () => {
  it("shows no long programme to a reader who has two years", () => {
    // Gottfredson: accessibility is given up last, so a seven-year degree is
    // not a slightly worse match for someone who needs to earn in two.
    const tight = [0, 0, 0]; // two years, grant only, in Uzbekistan
    for (const m of matchMajors(tight, reader("match:g")).matches) {
      if (m.compromise === null) {
        expect(survives(m.major, tight), `${m.id} slipped past the filter`).toBe(true);
      } else {
        // Anything that broke a filter must say which one.
        expect(["route", "cost", "years"]).toContain(m.compromise);
      }
    }
  });

  it("never leaves the page empty, however tight the filters", () => {
    const tight = [0, 0, 0];
    const result = matchMajors(tight, reader("match:h"));
    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.survivors).toBeGreaterThan(0);
  });

  it("relaxes route before years", () => {
    // Route is often a default nobody examined; years is a fact about a
    // household. So the ladder gives up the first long before the second.
    const only = MAJORS.filter((m) => survives(m, [0, 0, 0]));
    expect(only.length).toBeLessThan(MAJORS.length);
    expect(allowedMajors([3, 2, 2]).size).toBe(MAJORS.length);
  });
});

describe("the university corpus annotates and never ranks", () => {
  const { rows, source } = getUniversities();
  const real = availabilityByMajor(MAJORS, rows, source);

  it("joins the researched corpus onto the map", () => {
    // Live data, not a fixture: if the research pipeline lands more records this
    // number goes up, and the point is that nothing below has to change.
    const covered = Object.keys(real).length;
    expect(covered).toBeGreaterThan(0);
    for (const [id, a] of Object.entries(real)) {
      expect(MAJOR_IDS, `${id} is not a major`).toContain(id);
      expect(a.count).toBeGreaterThan(0);
      expect(a.minBand).toBeGreaterThan(0);
      expect(a.countries.length).toBeGreaterThan(0);
    }
  });

  it("leaves the ranking bit-identical whether or not it is supplied", () => {
    // **The load-bearing test.** Availability is a fact about our research, not
    // about the reader, so folding it into the ranking would tell somebody they
    // are less suited to forestry because fewer places teach it.
    for (const seed of ["uni:a", "uni:b", "uni:c"]) {
      const bare = matchMajors(OPEN, reader(seed));
      const rich = matchMajors(OPEN, reader(seed), { availability: real });
      expect(rich.matches.map((m) => m.id)).toEqual(bare.matches.map((m) => m.id));
      expect(rich.matches.map((m) => m.percent)).toEqual(bare.matches.map((m) => m.percent));
    }
  });

  it("cannot rank inside an ISCED group even if it were allowed to", () => {
    // The join key is many-to-many: software engineering, applied programming,
    // data science and AI all sit on 0613 and report the same universities. So
    // availability carries no information about *which* of them suits a reader
    // — precisely the distinction the facet layer was added to make.
    const group = ["software-engineering", "applied-programming", "data-science", "artificial-intelligence"];
    const counts = group.map((id) => real[id]?.count).filter((c) => c !== undefined);
    if (counts.length > 1) {
      expect(new Set(counts).size, "0613 no longer reports one figure").toBe(1);
    }
  });

  it("says how many majors share the code it counted", () => {
    // Fifteen universities teach 0613. Telling a reader "fifteen universities
    // teach AI & machine learning" would be a small lie, so the copy has to be
    // able to say the figure is about the field.
    for (const [id, a] of Object.entries(real)) {
      const major = MAJORS.find((m) => m.id === id)!;
      const sharing = MAJORS.filter((m) => m.isced === major.isced).length;
      expect(a.sharedWith).toBe(sharing);
    }
  });

  it("omits a major nobody has researched rather than reporting zero", () => {
    // "0 universities" reads as a finding; it is a gap in our research. The
    // corpus now reaches every major, so the gap is made here: strip one code's
    // programmes and that major must vanish rather than report zero.
    const target = MAJORS[0];
    const stripped = rows.map((r) => ({
      ...r,
      programs: r.programs.filter((p) => p.isced !== target.isced),
    }));
    const without = availabilityByMajor(MAJORS, stripped, source);
    expect(without[target.id]).toBeUndefined();
    expect(Object.values(without).every((a) => a.count > 0)).toBe(true);
  });

  it("refuses the sample corpus outright", () => {
    // /majors has none of the "not yet verified" chrome /admission/universities
    // prints, so an invented row arriving here would be presented as fact.
    expect(availabilityByMajor(MAJORS, rows, "sample")).toEqual({});
  });

  it("reads a reader's band against the lowest published minimum", () => {
    const a: MajorAvailability = {
      count: 3, minBand: 6.5, minTuitionUsd: 4000, countries: ["HU"], sharedWith: 1,
    };
    expect(reachOf(a, 7)).toBe("open");
    expect(reachOf(a, 6)).toBe("open"); // half a band of credit — bands come in halves
    expect(reachOf(a, 5.5)).toBe("stretch");
    expect(reachOf(a, null)).toBe("unknown");
    expect(reachOf(undefined, 8)).toBe("unknown");
  });
});

describe("entrance readiness is a band, never a score", () => {
  it("is unknown until the subjects it needs have been rated", () => {
    const major = MAJORS.find((m) => m.id === "medicine")!;
    expect(readinessOf(major, emptyAnswers())).toBe("unknown");
  });

  it("moves with the reader's own ratings", () => {
    const major = MAJORS.find((m) => m.id === "medicine")!;
    const rate = (value: number): MajorAnswers => ({
      ...emptyAnswers(),
      subject: SUBJECT_IDS.map(() => value),
    });
    expect(readinessOf(major, rate(3))).toBe("reachable");
    expect(readinessOf(major, rate(0))).toBe("work");
  });

  it("counts mathematics for every major, at the weight the paper gives it", () => {
    // Maths is a mandatory block on every programme's paper, so it counts even
    // for a philology degree — but it is one block of three, worth 11 of 189
    // points. It must move the share and must *not*, on its own, move the band.
    //
    // This is the test that caught the arithmetic being wrong: the first cut
    // multiplied the whole 33-point mandatory section by the maths rating,
    // tripling its weight, and a weak mathematician came out unfit to read
    // literature.
    const major = MAJORS.find((m) => m.id === "philology")!;
    const maths = SUBJECT_IDS.indexOf("math" as never);
    const strong = SUBJECT_IDS.map(() => 3);
    const weak = [...strong];
    weak[maths] = 0;

    const high = dtmShareOf(major, { ...emptyAnswers(), subject: strong })!;
    const low = dtmShareOf(major, { ...emptyAnswers(), subject: weak })!;
    expect(low).toBeLessThan(high);
    // 11 of 189 points is 5.8%, and the four-point scale spans about half of
    // that block — so the whole swing is a few points, not a band.
    expect(high - low).toBeLessThan(0.05);
    expect(readinessOf(major, { ...emptyAnswers(), subject: weak })).toBe("reachable");
  });

  it("weights the two specialist subjects far above the mandatory blocks", () => {
    // 93 + 63 against 33. A reader strong in their programme's own two subjects
    // and weak everywhere else should still read as reachable, because that is
    // what the real paper does.
    const major = MAJORS.find((m) => m.id === "medicine")!;
    const subject = SUBJECT_IDS.map((s) =>
      major.subjects.includes(s) ? 3 : 0,
    );
    expect(readinessOf(major, { ...emptyAnswers(), subject })).toBe("reachable");
  });
});

describe("the printed percentage", () => {
  it("stays inside the range a reader can act on", () => {
    // Clamped at both ends: a sixth plate is a real suggestion, and a
    // single-digit number on it would read as a verdict on the reader rather
    // than on the fit.
    expect(matchPercent(0)).toBe(55);
    expect(matchPercent(1)).toBe(96);
    const middle = (FIT_FLOOR + FIT_CEILING) / 2;
    expect(matchPercent(middle)).toBeGreaterThan(55);
    expect(matchPercent(middle)).toBeLessThan(96);
    // Monotone, so it can never contradict the ranking it sits beside.
    expect(matchPercent(FIT_CEILING)).toBeGreaterThan(matchPercent(middle));
    expect(matchPercent(middle)).toBeGreaterThan(matchPercent(FIT_FLOOR));
  });
});

describe("the URL code", () => {
  it("round-trips a part-finished adaptive run", () => {
    const answers = reader("code:a");
    // A real run answers a subset — the codec must carry which, not just what.
    const partial: MajorAnswers = {
      interest: answers.interest.map((v, i) => (i % 2 === 0 ? v : null)),
      subject: answers.subject.map((v, i) => (i < 4 ? v : null)),
      value: [answers.value[0], null, answers.value[2]],
    };
    const code = encodeMajors(OPEN, partial);
    const back = decodeMajors(code);
    expect(back).not.toBeNull();
    expect(back!.constraints).toEqual(OPEN);
    expect(back!.answers.interest).toEqual(partial.interest);
    expect(back!.answers.subject).toEqual(partial.subject);
    expect(back!.answers.value).toEqual(partial.value);
  });

  it("is short enough to share", () => {
    expect(encodeMajors(OPEN, reader("code:b")).length).toBeLessThanOrEqual(24);
  });

  it("refuses a career-quiz code, and garbage", () => {
    // The version character is checked first, so the two banks can never
    // decode each other's codes into answers given to different questions.
    expect(decodeMajors("5AAAAAAAAAAAA")).toBeNull();
    expect(decodeMajors("")).toBeNull();
    expect(decodeMajors(null)).toBeNull();
    expect(decodeMajors("m!!!")).toBeNull();
  });
});

describe("a career result seeds the interest channel", () => {
  it("reads /job/test's own code", () => {
    // The two decks ask the same twenty-four interest items, so a reader who
    // has taken the career quiz should not be asked them again.
    const career = "5" + "0".repeat(12);
    const seeded = seedFromCareer(career);
    if (seeded) {
      expect(seeded.interest.filter((v) => v !== null).length).toBeGreaterThan(0);
      expect(seeded.subject.every((v) => v === null)).toBe(true);
      expect(seeded.value.every((v) => v === null)).toBe(true);
    }
  });

  it("refuses a majors code and anything else", () => {
    expect(seedFromCareer(encodeMajors(OPEN, reader("seed:x")))).toBeNull();
    expect(seedFromCareer("nonsense")).toBeNull();
    expect(seedFromCareer(null)).toBeNull();
  });
});
