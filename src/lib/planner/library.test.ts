import { describe, expect, it } from "vitest";
import { PlanLibrary, questionTypeLabel } from "./library";
import type { PlanContentCatalog } from "./types";

const TYPES = ["true_false_not_given", "matching_headings", "multiple_choice", "short_answer"];

function catalog(over: Partial<PlanContentCatalog> = {}): PlanContentCatalog {
  return {
    tests: [
      {
        bookId: "cambridge-18",
        bookTitle: "Cambridge 18",
        testNumber: 1,
        parts: { reading: [1, 2, 3], listening: [1, 2, 3, 4], writing: [1, 2], speaking: [1, 2, 3] },
      },
      {
        bookId: "listening-only",
        bookTitle: "Listening Only",
        testNumber: 1,
        parts: { reading: [], listening: [1, 2, 3, 4], writing: [], speaking: [] },
      },
      // A reading-first book whose Listening was only half typed up and whose
      // Writing prompts are blank. Three books on the real shelf look exactly
      // like this: 80 sections with no questions, 40 tasks with no prompt.
      {
        bookId: "stub-book",
        bookTitle: "Stub Book",
        testNumber: 1,
        parts: { reading: [1, 2, 3], listening: [1, 2], writing: [], speaking: [] },
      },
    ],
    readingDrills: TYPES.flatMap((type) =>
      Array.from({ length: 6 }, (_, i) => ({
        id: `${type}-${i}`,
        slug: type.replace(/_/g, "-"),
        label: type,
        title: `${type} ${i}`,
        questionType: type,
        difficulty: (["easy", "medium", "hard"] as const)[i % 3],
      })),
    ),
    listeningDrills: [],
    lessons: [
      {
        key: "roadmap/environment/flashcards",
        href: "/roadmap?unit=environment&step=flashcards",
        title: "Planet Under Pressure · Word Bank",
        minutes: 4,
        skill: "writing",
        order: 0,
        family: "roadmap",
        criterion: "Lexical Resource",
      },
      {
        key: "reading/c/l1",
        href: "/courses/reading/c/l1",
        title: "Skimming",
        minutes: 10,
        skill: "reading",
        order: 0,
        family: "course",
      },
    ],
    ...over,
  };
}

const ask = (dayIdx: number, over: Partial<Parameters<PlanLibrary["pick"]>[0]> = {}) => ({
  rung: "drill" as const,
  skill: "reading" as const,
  minutes: 20,
  phase: "build" as const,
  dayIdx,
  ...over,
});

describe("PlanLibrary — what it can answer for", () => {
  it("reports the skills it has content for", () => {
    const lib = new PlanLibrary({ catalog: catalog() });
    // Writing and speaking come from the static type decks and drill kinds, so
    // they are available even with no books at all.
    expect([...lib.available].sort()).toEqual(["listening", "reading", "speaking", "writing"]);
  });

  it("never builds a paper the book does not carry", () => {
    const lib = new PlanLibrary({ catalog: catalog() });
    const picked = new Set<string>();
    for (let d = 0; d < 20; d++) {
      const item = lib.pick(ask(d, { rung: "section", skill: "listening", minutes: 12 }));
      if (item) picked.add(item.href);
    }
    expect([...picked].some((h) => h.includes("listening-only"))).toBe(true);
    const reading = new Set<string>();
    for (let d = 0; d < 20; d++) {
      const item = lib.pick(ask(d, { rung: "section", skill: "reading" }));
      if (item) reading.add(item.href);
    }
    // `listening-only` carries no Reading paper, so nothing reading-shaped may
    // ever point at it.
    expect([...reading].some((h) => h.includes("listening-only"))).toBe(false);
    expect(reading.size).toBeGreaterThan(0);
  });

  it("never offers a part that has nothing in it", () => {
    const lib = new PlanLibrary({ catalog: catalog(), seed: "x" });
    const seen: string[] = [];
    for (let d = 0; d < 40; d++) {
      for (const rung of ["section", "paper", "produce"] as const) {
        for (const skill of ["reading", "listening", "writing"] as const) {
          const item = lib.pick({ rung, skill, minutes: 20, phase: "build", dayIdx: d });
          if (item) seen.push(item.href);
        }
      }
    }
    // The stub book's Listening stops at section 2 and its Writing has no
    // prompts at all — neither may be scheduled.
    expect(seen.some((h) => /\/listening\/stub-book\/1\?part=[34]/.test(h))).toBe(false);
    expect(seen.some((h) => /\/listening\/stub-book\/1\?part=[12]/.test(h))).toBe(true);
    expect(seen.some((h) => h.includes("/writing/stub-book"))).toBe(false);
    // Its Reading is complete, so that half of the book stays usable.
    expect(seen.some((h) => h.includes("/reading/stub-book"))).toBe(true);
  });

  it("only calls it a full paper when the whole paper is there", () => {
    const lib = new PlanLibrary({ catalog: catalog(), seed: "x" });
    const papers: string[] = [];
    for (let d = 0; d < 30; d++) {
      const item = lib.pick({ rung: "paper", skill: "listening", minutes: 40, phase: "peak", dayIdx: d });
      if (item) papers.push(item.href);
    }
    // Two of four sections is not a Listening paper.
    expect(papers.some((h) => h.includes("stub-book"))).toBe(false);
    expect(papers.length).toBeGreaterThan(0);
  });

  it("falls back through the rungs a skill actually has", () => {
    const lib = new PlanLibrary({
      catalog: catalog({ tests: [], lessons: [] }),
    });
    expect(lib.resolveRung("reading", ["paper", "section", "drill"])).toBe("drill");
    expect(lib.resolveRung("reading", ["study"])).toBeNull();
  });
});

describe("PlanLibrary — selection", () => {
  it("does not repeat a question type on back-to-back days", () => {
    const lib = new PlanLibrary({ catalog: catalog(), seed: "x" });
    let last: string | undefined;
    for (let d = 0; d < 12; d++) {
      const item = lib.pick(ask(d));
      expect(item).not.toBeNull();
      expect(item!.questionType).not.toBe(last);
      last = item!.questionType;
    }
  });

  it("gives a weak type more of the plan than a type the reader is fine at", () => {
    // A corpus wide enough for the bias to have somewhere to go: with four
    // types and twenty-four drills, twenty picks cover every type evenly
    // whatever the weighting says, which is the right answer for that pool
    // and tells you nothing about the rule.
    const wide = catalog({
      readingDrills: Array.from({ length: 10 }, (_, t) => `type-${t}`).flatMap((type) =>
        Array.from({ length: 10 }, (_, i) => ({
          id: `${type}-${i}`,
          slug: type,
          label: type,
          title: `${type} ${i}`,
          questionType: type,
          difficulty: "medium" as const,
        })),
      ),
    });
    const weak = new PlanLibrary({
      catalog: wide,
      weakTypes: [{ skill: "reading", type: "type-3", accuracy: 35, attempts: 20 }],
      seed: "x",
    });
    const even = new PlanLibrary({ catalog: wide, seed: "x" });
    const count = (lib: PlanLibrary) => {
      let n = 0;
      for (let d = 0; d < 20; d++) {
        if (lib.pick(ask(d))?.questionType === "type-3") n++;
      }
      return n;
    };
    expect(count(weak)).toBeGreaterThan(count(even));
  });

  it("saturates: a weak type does not become the entire plan", () => {
    const lib = new PlanLibrary({
      catalog: catalog(),
      weakTypes: [{ skill: "reading", type: "matching_headings", accuracy: 20, attempts: 40 }],
      seed: "x",
    });
    const seen: string[] = [];
    for (let d = 0; d < 20; d++) {
      const item = lib.pick(ask(d));
      if (item?.questionType) seen.push(item.questionType);
    }
    const headings = seen.filter((t) => t === "matching_headings").length;
    expect(headings).toBeGreaterThan(1);
    // The exam sets the other sixteen types too.
    expect(headings).toBeLessThan(seen.length * 0.6);
    expect(new Set(seen).size).toBeGreaterThan(2);
  });

  it("avoids work the reader has already finished", () => {
    const done = catalog().readingDrills.filter((d) => d.questionType === "true_false_not_given");
    const lib = new PlanLibrary({
      catalog: catalog(),
      completed: { drillIds: done.map((d) => d.id) },
      seed: "x",
    });
    const picked: string[] = [];
    for (let d = 0; d < 12; d++) {
      const item = lib.pick(ask(d));
      if (item) picked.push(item.key);
    }
    expect(picked.some((k) => done.some((d) => k === `drill:${d.id}`))).toBe(false);
  });

  it("does not hand the same item back twice while the pool holds others", () => {
    const lib = new PlanLibrary({ catalog: catalog(), seed: "x" });
    const keys = new Set<string>();
    for (let d = 0; d < 20; d++) {
      const item = lib.pick(ask(d));
      if (item) keys.add(item.key);
    }
    expect(keys.size).toBe(20);
  });

  it("returns null rather than a placeholder when a pool is empty", () => {
    const lib = new PlanLibrary({ catalog: catalog({ readingDrills: [] }) });
    expect(lib.pick(ask(0))).toBeNull();
  });

  it("ramps difficulty with the phase", () => {
    const at = (phase: "diagnose" | "peak") => {
      const lib = new PlanLibrary({ catalog: catalog(), seed: "x" });
      const out: (string | null | undefined)[] = [];
      for (let d = 0; d < 8; d++) out.push(lib.pick(ask(d, { phase }))?.difficulty);
      return out;
    };
    const easy = at("diagnose").filter((d) => d === "easy").length;
    const hard = at("peak").filter((d) => d === "hard").length;
    expect(easy).toBeGreaterThan(0);
    expect(hard).toBeGreaterThan(0);
  });
});

describe("PlanLibrary — lessons", () => {
  const lessons = [
    ...Array.from({ length: 20 }, (_, i) => ({
      key: `roadmap/u${i}/flashcards`,
      href: `/roadmap?unit=u${i}&step=flashcards`,
      title: `unit ${i}`,
      minutes: 4,
      skill: "writing" as const,
      order: i,
      family: "roadmap" as const,
      criterion: "Lexical Resource",
    })),
    ...Array.from({ length: 40 }, (_, i) => ({
      key: `writing/c/l${i}`,
      href: `/courses/writing/c/l${i}`,
      title: `course ${i}`,
      minutes: 10,
      skill: "writing" as const,
      order: i,
      family: "course" as const,
    })),
  ];

  const studied = (criteria: { name: string; band: number }[]) => {
    const lib = new PlanLibrary({ catalog: catalog({ lessons }), criteria, seed: "s" });
    let roadmap = 0;
    for (let d = 0; d < 20; d++) {
      const item = lib.pick({ rung: "study", skill: "writing", minutes: 9, phase: "build", dayIdx: d * 2 });
      if (item?.family === "roadmap") roadmap++;
    }
    return roadmap;
  };

  it("leads with the roadmap's flashcards when vocabulary is the graded weakness", () => {
    const weakVocab = studied([
      { name: "Lexical Resource", band: 5.5 },
      { name: "Task Response", band: 6.5 },
    ]);
    const weakElsewhere = studied([
      { name: "Task Response", band: 5.5 },
      { name: "Coherence & Cohesion", band: 6 },
    ]);
    expect(weakVocab).toBeGreaterThan(weakElsewhere);
  });

  it("does not re-teach a lesson the reader has finished", () => {
    const lib = new PlanLibrary({
      catalog: catalog({ lessons }),
      completed: { lessonKeys: lessons.slice(0, 20).map((l) => l.key) },
      seed: "s",
    });
    for (let d = 0; d < 15; d++) {
      const item = lib.pick({ rung: "study", skill: "writing", minutes: 9, phase: "build", dayIdx: d });
      expect(item?.href.startsWith("/roadmap")).toBe(false);
    }
  });
});

describe("PlanLibrary — vocabulary", () => {
  it("adds words first, then reviews what is due, topping up as it goes", () => {
    const lib = new PlanLibrary({ catalog: catalog() });
    expect(lib.pickVocab(0, 10)!.href).toBe("/vocabulary");
    expect(lib.pickVocab(6, 10)!.href).toBe("/vocabulary/review");
    expect(lib.pickVocab(10, 10)!.href).toBe("/vocabulary");
  });
});

describe("questionTypeLabel", () => {
  it("writes a type the way the reader reads it", () => {
    expect(questionTypeLabel("reading", "true_false_not_given")).toBe("True / False / Not Given");
    expect(questionTypeLabel("listening", "map_labeling")).toBe("Map / Plan Labelling");
    expect(questionTypeLabel("writing", "line-graph")).toBe("Line graph");
    expect(questionTypeLabel("reading", "something_new")).toBe("something new");
  });
});
