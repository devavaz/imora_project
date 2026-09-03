import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import { admissionFor, isIelts } from "@/data/kasb/admission";
import { FIELDS, KASB_COUNTRIES, bandOf, fieldEdges, fieldJobs, say } from "@/data/kasb/it";

/**
 * The landing page prints counts.
 *
 * "23 destinations", "50 fields", "800+ jobs", "200+ mocks" are the whole of
 * its claim to be a guidance platform rather than a test-prep app, and every
 * one of them is a *hand-typed copy* of a number that lives in data — in
 * marketing copy, in JSON-LD, in a diagram caption. Nothing in the type system
 * connects the two. Add a fifty-first field and the page quietly starts
 * understating; retire a country package and it starts lying, which is worse
 * and which nobody would notice, because a landing page is the one screen the
 * team stops reading after launch.
 *
 * These tests are the wire between them. They read the components as text
 * rather than rendering them — vitest runs in a node environment here with no
 * JSX transform for `.tsx` under test — which is the same technique
 * `game-switcher.test.ts` uses, and it is enough: a count is a literal in the
 * source, so a literal is what we check.
 */

const root = process.cwd();

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

const LANDING = read("src/components/ImoraLanding.tsx");
const PILLARS = read("src/components/landing/pillars.tsx");
const TILES = read("src/components/landing/tiles.tsx");
const PAGE = read("src/app/page.tsx");
/* The footer runs site-wide and quotes the same two counts. */
const FOOTER = read("src/components/Footer.tsx");
const PILLARS_SRC = PILLARS;

/** Every surface that quotes a count, so a new one cannot be forgotten. */
const ALL = [LANDING, PILLARS, TILES, PAGE, FOOTER].join("\n");

describe("destination counts on the landing page", () => {
  const countries = ADMISSION_PACKAGES.filter((p) => p.country);

  it("the catalogue still sells 23 country tracks", () => {
    // Not an inequality: the number is printed as a word on the page, so a
    // change in either direction is a copy edit somebody has to make.
    expect(countries).toHaveLength(23);
    expect(KASB_COUNTRIES).toHaveLength(23);
  });

  it("every surface that names the count says 23", () => {
    // Any two-digit number attached to "destinations" or "countr…", with one
    // optional word between (the footer says "23 study destinations") — so a
    // stale "21 countries" is caught rather than merely a missing "23".
    const claims = [...ALL.matchAll(/(\d{2})\s+(?:\w+\s+)?(?:destinations?|countr(?:y|ies))/gi)];
    expect(claims.length).toBeGreaterThan(0);
    for (const [text, n] of claims) {
      expect(`${text} → ${n}`).toBe(`${text} → 23`);
    }
  });
});

describe("career-map counts on the landing page", () => {
  const jobs = FIELDS.reduce((n, f) => n + fieldJobs(f.slug).length, 0);

  it("there are still 50 fields", () => {
    expect(FIELDS).toHaveLength(50);
  });

  it("every surface that names the field count says 50", () => {
    // "50 fields" and the footer's "50 career maps" — one map per field.
    const claims = [...ALL.matchAll(/(\d{2})\s+(?:fields|career maps)/gi)];
    expect(claims.length).toBeGreaterThan(0);
    for (const [text, n] of claims) {
      expect(`${text} → ${n}`).toBe(`${text} → 50`);
    }
  });

  it("the '800+ jobs' claim is still true and still honest", () => {
    // True: at least what we say. Honest: not so far past it that the page is
    // underselling by a whole order — 900 jobs deserves the copy edit.
    expect(jobs).toBeGreaterThanOrEqual(800);
    expect(jobs).toBeLessThan(900);
    expect(ALL).toMatch(/800\+\s+jobs/);
  });

  it("the IT map crop names a real field with the job count it claims", () => {
    const it = fieldJobs("it");
    expect(TILES).toContain(`IT · ${it.length} jobs`);
  });

  it("every job the crop draws exists in the IT map, in the colour drawn", () => {
    // The tile's node ids are the map's own ids so this can be checked at all.
    // Renaming a job must not leave the landing drawing a ghost, and a job that
    // changes `kind` — the map's one data channel — must not leave the landing
    // painting the old answer.
    const byId = new Map(fieldJobs("it").map((j) => [j.id, j]));
    const drawn = [...TILES.matchAll(/\{ id: "([a-z0-9-]+)", label: "[^"]+", kind: "([a-z]+)"/g)];
    expect(drawn.length).toBeGreaterThan(0);
    for (const [, id, kind] of drawn) {
      expect(`${id}: ${byId.get(id)?.kind ?? "MISSING"}`).toBe(`${id}: ${kind}`);
    }
  });

  it("the crop draws all three job kinds", () => {
    // The legend prints three colours. A crop that used one of them would be
    // carrying a key to a code it never uses.
    const kinds = new Set(
      [...TILES.matchAll(/\{ id: "[a-z0-9-]+", label: "[^"]+", kind: "([a-z]+)"/g)].map((m) => m[1]),
    );
    expect([...kinds].sort()).toEqual(["abroad", "local", "remote"]);
  });

  it("every edge the crop draws is a move the IT map actually makes", () => {
    const real = new Set(fieldEdges("it").map((e) => `${e.from}→${e.to}`));
    const block = TILES.match(/const MAP_EDGES: \[string, string\]\[\] = \[([\s\S]*?)\n\];/);
    if (!block) throw new Error("MAP_EDGES not found in tiles.tsx");
    const drawn = [...block[1].matchAll(/\["([a-z0-9-]+)", "([a-z0-9-]+)"\]/g)].map(
      (m) => `${m[1]}→${m[2]}`,
    );
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.filter((e) => !real.has(e))).toEqual([]);
  });

  it("the plate quotes the selected job's researched answer verbatim", () => {
    /*
      The trap this exists for: job answers are researched, and the research is
      merged over the field module at load. `it.ts` still holds the pre-research
      first pass — "~10 oy" against a researched "14–24 months" — so anything
      the landing copies out of that file by eye can contradict the very page
      it links to. Read through `fieldJobs`, the same door the product uses.
    */
    const id = TILES.match(/const SELECTED = "([a-z0-9-]+)";/)?.[1];
    expect(id).toBeTruthy();
    const job = fieldJobs("it").find((j) => j.id === id);
    expect(job).toBeTruthy();

    // The plate's two structured cells.
    expect(job!.degree).toBe(false);
    expect(job!.kind).toBe("remote");

    // And the sentence, which must still be in the merged English answer.
    const quote = TILES.match(/&ldquo;([^&]+)&rdquo;/)?.[1];
    expect(quote).toBeTruthy();
    expect(String(say(job!.englishNote, "en"))).toContain(quote!);
  });
});

describe("the career ladder on the Work pillar", () => {
  /*
    Same failure mode as the tile, one altitude up: this diagram used to name a
    chain of jobs with invented year gaps and a colour the data contradicted.
    Nothing on a concept card is exempt from being true — a reader who clicks
    through lands on the same three jobs.
  */
  const rungs = [
    ...PILLARS_SRC.matchAll(
      /\{ id: "([a-z0-9-]+)", kind: "([a-z]+)", label: "[^"]+", note: "([^"]+)"/g,
    ),
  ].map((m) => ({ id: m[1], kind: m[2], note: m[3] }));

  it("names three real IT jobs, in the kind the map paints them", () => {
    expect(rungs).toHaveLength(3);
    const byId = new Map(fieldJobs("it").map((j) => [j.id, j]));
    for (const r of rungs) {
      expect(`${r.id}: ${byId.get(r.id)?.kind ?? "MISSING"}`).toBe(`${r.id}: ${r.kind}`);
    }
  });

  it("is a chain the map actually walks", () => {
    const real = new Set(fieldEdges("it").map((e) => `${e.from}→${e.to}`));
    for (let i = 1; i < rungs.length; i += 1) {
      const step = `${rungs[i - 1].id}→${rungs[i].id}`;
      expect(`${step}: ${real.has(step) ? "in IT_EDGES" : "invented"}`).toBe(
        `${step}: in IT_EDGES`,
      );
    }
  });

  it("labels each rung with the map's own y-axis band, not a made-up gap", () => {
    const byId = new Map(fieldJobs("it").map((j) => [j.id, j]));
    for (const r of rungs) {
      const band = say(bandOf(byId.get(r.id)!).label, "en");
      expect(`${r.id}: ${r.note}`).toBe(`${r.id}: ${r.note.startsWith(band) ? r.note : `should start "${band}"`}`);
    }
  });

  it("only claims 'no degree' where the job says so", () => {
    const byId = new Map(fieldJobs("it").map((j) => [j.id, j]));
    for (const r of rungs.filter((x) => /no degree/.test(x.note))) {
      expect(`${r.id} degree`).toBe(byId.get(r.id)!.degree ? "SHOULD NOT SAY no degree" : `${r.id} degree`);
    }
  });
});

describe("the destination comparison tile", () => {
  /** The four rows the tile draws, read off its own source. */
  const rows = (() => {
    const block = TILES.match(/const DESTINATIONS: CountryCode\[\] = \[([^\]]*)\]/);
    if (!block) throw new Error("DESTINATIONS not found in tiles.tsx");
    return [...block[1].matchAll(/"([a-z]{2})"/g)].map((m) => m[1]);
  })();

  it("draws four destinations", () => {
    expect(rows).toHaveLength(4);
  });

  it("every row resolves to a published package", () => {
    for (const code of rows) {
      expect(`${code}: ${admissionFor(code as never) ? "published" : "missing"}`).toBe(
        `${code}: published`,
      );
    }
  });

  it("every row is gated on IELTS", () => {
    /*
      The tile reads four rows against one IELTS band and dims the ones that
      band cannot open. Seven of the 23 destinations run on German, TOEFL,
      JLPT or HSK instead — putting one of those in this tile would compare a
      band against a number that is not a band, which is the single most
      misleading thing this card could do. (Japan's "N2" would even parse as
      NaN and quietly render as open.)
    */
    for (const code of rows) {
      const link = admissionFor(code as never)!;
      expect(`${code}: ${link.langLabel}`).toBe(`${code}: IELTS`);
      expect(Number.isFinite(Number(link.langValue))).toBe(true);
    }
  });

  it("the band the tile compares against opens some rows and closes others", () => {
    // A tile where every row is open, or none is, has lost its whole subject.
    const band = Number(TILES.match(/const READER_BAND = ([\d.]+);/)?.[1]);
    expect(Number.isFinite(band)).toBe(true);
    const open = rows.filter((c) => Number(admissionFor(c as never)!.langValue) <= band);
    expect(open.length).toBeGreaterThan(0);
    expect(open.length).toBeLessThan(rows.length);
  });

  it("the seven non-IELTS destinations are still seven", () => {
    // Quoted in the copy of the destinations row and in the FAQ schema.
    const nonIelts = KASB_COUNTRIES.filter((c) => {
      const link = admissionFor(c);
      return link && !isIelts(link);
    });
    expect(nonIelts).toHaveLength(7);
    expect(ALL).toMatch(/[Ss]even of (?:them|the twenty-three)/);
  });
});
