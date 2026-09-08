import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import { admissionFor, isIelts } from "@/data/kasb/admission";
import { FIELDS, KASB_COUNTRIES, bandOf, fieldEdges, fieldJobsBare, say } from "@/data/kasb/it";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/lib/drills-wire";
import { XP_PER_LESSON } from "@/lib/curriculum-core";
import { XP_PER_CORRECT_CLIENT, XP_PER_CORRECT_SERVER } from "@/lib/session-xp";
import { TASK1_TYPES, TASK2_TYPES } from "@/data/drills/productive/task-types";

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
const GRID = read("src/components/landing/feature-grid.tsx");
/* `free-vs-pro.tsx` was read here — the Free/Pro table printed the pricing
   page's counts on a marketing surface, so it was pinned like everything else.
   The block was removed from the landing and the file with it; `/pricing` is
   now the only surface carrying those figures, and it counts them from the
   data rather than typing them. If a comparison comes back to a marketing
   surface, it goes back into `ALL` in the same commit. */
const PAGE = read("src/app/page.tsx");
/* The footer runs site-wide and quotes the same two counts. */
const FOOTER = read("src/components/Footer.tsx");
const PILLARS_SRC = PILLARS;

/**
 * Every surface that quotes a count, so a new one cannot be forgotten.
 *
 * `tiles.tsx` used to be in here. The feature rows and their tiles were
 * removed from the landing; what replaced them is the feature inventory
 * comment in `ImoraLanding.tsx`, which quotes the same figures and is scanned
 * as part of `LANDING`. A comment stating a wrong count misleads the next
 * person to trust it exactly as loudly as wrong copy does, which is why the
 * guards below were kept rather than deleted with the rows.
 *
 * `free-vs-pro.tsx` left the same way and for the same reason it is not
 * mourned here: the counts it printed live on `/pricing`, which reads them
 * from the data instead of restating them.
 *
 * `feature-grid.tsx` is the block that finally filled the slot the rows left.
 * It prints more counts than they did — the grammar road's level split, the
 * vocabulary corpus, the podcast library, the XP rates — so it joins `ALL`
 * and gets its own assertions below, each against the data it describes.
 */
const ALL = [LANDING, PILLARS, GRID, PAGE, FOOTER].join("\n");

/**
 * Spelled-out counts, normalised to digits before comparison.
 *
 * Only the hyphenated twenties-to-fifties appear on the page, and only those
 * are listed: a table covering every English numeral would be a second thing
 * to keep in step with the copy. An unlisted word falls through as itself and
 * fails the assertion loudly, which is the safe direction.
 */
const WORD_NUM: Record<string, string> = {
  "twenty-one": "21",
  "twenty-three": "23",
  "twenty-five": "25",
  "twenty-nine": "29",
  "fifty-one": "51",
  "fifty-three": "53",
  "fifty-five": "55",
};

/**
 * The numeral words, as one alternation, built from the table above so the
 * pattern and the lookup cannot drift. Built rather than written out because
 * a hand-written `\w+-\w+` matches "four-row destination" in a comment and
 * fails the suite on prose.
 */
const WORD_NUM_RE = Object.keys(WORD_NUM).join("|");

describe("destination counts on the landing page", () => {
  const countries = ADMISSION_PACKAGES.filter((p) => p.country);

  it("the catalogue still sells 29 country tracks", () => {
    // Not an inequality: the number is printed as a word on the page, so a
    // change in either direction is a copy edit somebody has to make.
    expect(countries).toHaveLength(29);
    expect(KASB_COUNTRIES).toHaveLength(29);
  });

  it("every surface that names the count says 29", () => {
    // Any two-digit number attached to "destinations" or "countr…", with one
    // optional word between (the footer says "29 study destinations") — so a
    // stale "21 countries" is caught rather than merely a missing "29".
    //
    // Numerals AND words. The Pillars bodies spell theirs out, so a digits-only
    // pattern read straight past a card whose own fact chip said "29 countries"
    // one line under a body that spelled the old count out in full — the exact
    // contradiction this test exists to prevent, shipped and live.
    //
    // Prose and comments are scanned too, deliberately: the stale phrase also
    // sat in a tiles.tsx header comment explaining why the exam name is read
    // off the row, and a comment stating a wrong count misleads the next
    // person to trust it.
    const claims = [
      ...ALL.matchAll(/(\d{2})\s+(?:\w+\s+)?(?:destinations?|countr(?:y|ies))/gi),
      ...ALL.matchAll(
        new RegExp(`(${WORD_NUM_RE})\\s+(?:\\w+\\s+)?(?:destinations?|countr(?:y|ies))`, "gi")
      ),
    ].map(([text, n]) => [text, WORD_NUM[n.toLowerCase()] ?? n] as const);
    expect(claims.length).toBeGreaterThan(0);
    for (const [text, n] of claims) {
      expect(`${text} → ${n}`).toBe(`${text} → 29`);
    }
  });
});

describe("the shortlist funnel on the Choose pillar", () => {
  /*
    The funnel's top number is the catalogue count, and it drifted for months
    without anything noticing: the diagram read 24 with its caption saying
    23 while the catalogue sold 29. The count guard above could not see it —
    the number and its noun live in two separate elements (`n: "24"` and
    `label: "countries"`), so they are never adjacent in the source it scans.
    A diagram that carries a count needs its own assertion, against the data.
  */
  const countries = ADMISSION_PACKAGES.filter((p) => p.country);

  it("starts at the number of country tracks the catalogue sells", () => {
    const top = PILLARS_SRC.match(/\{ label: "countries", n: "(\d+)"/);
    expect(top?.[1] ?? "MISSING").toBe(String(countries.length));
  });

  it("narrows, and its caption says where it starts and ends", () => {
    const stages = [...PILLARS_SRC.matchAll(/\{ label: "[^"]+", n: "(\d+)", width: (\d+)/g)].map(
      (m) => ({ n: Number(m[1]), width: Number(m[2]) }),
    );
    expect(stages).toHaveLength(3);
    for (let i = 1; i < stages.length; i += 1) {
      expect(stages[i].n).toBeLessThan(stages[i - 1].n);
      expect(stages[i].width).toBeLessThan(stages[i - 1].width);
    }
    // The caption is the funnel's own two ends, so it cannot describe a
    // narrowing the bars do not draw.
    expect(PILLARS_SRC).toContain(`stat="${stages[0].n} \u2192 ${stages[2].n}"`);
  });
});

describe("career-map counts on the landing page", () => {
  const jobs = FIELDS.reduce((n, f) => n + fieldJobsBare(f.slug).length, 0);

  it("there are still 55 fields", () => {
    expect(FIELDS).toHaveLength(55);
  });

  it("every surface that names the field count says 55", () => {
    // "55 fields" and the footer's "55 career maps" — one map per field.
    // Words as well as numerals; see the destinations test for why.
    const claims = [
      ...ALL.matchAll(/(\d{2})\s+(?:fields|career maps)/gi),
      ...ALL.matchAll(new RegExp(`(${WORD_NUM_RE})\\s+(?:fields|career maps)`, "gi")),
    ].map(([text, n]) => [text, WORD_NUM[n.toLowerCase()] ?? n] as const);
    expect(claims.length).toBeGreaterThan(0);
    for (const [text, n] of claims) {
      expect(`${text} → ${n}`).toBe(`${text} → 55`);
    }
  });

  it("the '800+ jobs' claim is still true and still honest", () => {
    // True: at least what we say. Honest: not so far past it that the page is
    // underselling by a whole order — 900 jobs deserves the copy edit.
    expect(jobs).toBeGreaterThanOrEqual(800);
    expect(jobs).toBeLessThan(900);
    expect(ALL).toMatch(/800\+\s+jobs/);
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
    const byId = new Map(fieldJobsBare("it").map((j) => [j.id, j]));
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
    const byId = new Map(fieldJobsBare("it").map((j) => [j.id, j]));
    for (const r of rungs) {
      const band = say(bandOf(byId.get(r.id)!).label, "en");
      expect(`${r.id}: ${r.note}`).toBe(`${r.id}: ${r.note.startsWith(band) ? r.note : `should start "${band}"`}`);
    }
  });

  it("only claims 'no degree' where the job says so", () => {
    const byId = new Map(fieldJobsBare("it").map((j) => [j.id, j]));
    for (const r of rungs.filter((x) => /no degree/.test(x.note))) {
      expect(`${r.id} degree`).toBe(byId.get(r.id)!.degree ? "SHOULD NOT SAY no degree" : `${r.id} degree`);
    }
  });
});

describe("the non-IELTS destinations", () => {
  it("the seven non-IELTS destinations are still seven", () => {
    // Quoted in the copy of the destinations row and in the FAQ schema.
    const nonIelts = KASB_COUNTRIES.filter((c) => {
      const link = admissionFor(c);
      return link && !isIelts(link);
    });
    expect(nonIelts).toHaveLength(7);

    // The shortlist panel prints both numbers, so both ends of the claim are
    // checked against the data rather than against each other.
    const claim = PILLARS_SRC.match(/footnote="(\d+) of the (\d+) aren\u2019t gated on IELTS"/);
    expect(`${claim?.[1]} of ${claim?.[2]}`).toBe(`${nonIelts.length} of ${KASB_COUNTRIES.length}`);
  });
});

/*
 * The feature inventory, and the closing figures.
 *
 * These came in with the source lines under the old feature rows, borrowed
 * from lieflat-charts, whose card grammar ends every card with an all-caps
 * line naming where its numbers came from. The rows are gone; the figures
 * they cited are now written down in the inventory comment at the top of
 * `ImoraLanding.tsx`, which is the one place the whole product is described
 * in one screen and therefore the one most likely to be trusted and to rot.
 * So the guards moved with them: each number is re-derived from the thing it
 * describes — the books directory, the episode manifest, the drill type
 * catalogue, the XP policy, the admission catalogue, the career maps.
 *
 * The first thing they caught was the line they replaced. The page closed on
 * "200+ Cambridge mocks" for the whole of its life; 76 of the 206 papers are
 * Cambridge and the other 130 come from fourteen partner books.
 */

const BOOKS_DIR = path.join(root, "src/data/cambridge/books");

const books = fs
  .readdirSync(BOOKS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

const papers = books.reduce(
  (n, b) =>
    n + fs.readdirSync(path.join(BOOKS_DIR, b)).filter((f) => /^test-\d+\.json$/.test(f)).length,
  0,
);

const cambridgeBooks = books.filter((b) => /^cambridge-\d+$/.test(b));
const cambridgeHighest = Math.max(...cambridgeBooks.map((b) => Number(b.split("-")[1])));

describe("the feature inventory comment", () => {
  it("names the library it is actually drawn from, not just the Cambridge half", () => {
    expect(ALL).toContain(
      `Cambridge 1–${cambridgeHighest} and ${books.length - cambridgeBooks.length} partner books`,
    );
    expect(ALL).toContain(`${papers} practice papers`);
  });

  it("counts the question types the drill catalogue actually ships", () => {
    // Reading carries fifteen; listening adds map labelling, which has no
    // reading equivalent. The union is what a reader is being promised.
    const types = new Set([...DRILL_TYPES, ...LISTENING_DRILL_TYPES].map((t) => t.type));
    expect(ALL).toContain(`${types.size} question types`);
  });

  it("counts the podcast episodes the manifest actually holds", () => {
    const episodes = fs
      .readdirSync(path.join(root, "content/podcast/episodes"))
      .filter((f) => f.endsWith(".json"));
    expect(ALL).toContain(`${episodes.length} BBC Learning English episodes`);
  });

  it("quotes the XP policy rather than rounding it", () => {
    /*
      The three rates differ on purpose — a server-scored exam pays double a
      client-reported drill because only one of them can be trusted — and a
      source line that flattened them to one number would be advertising the
      higher rate for the cheaper work. See `session-xp.ts`.
    */
    expect(ALL).toContain(`Exam ${XP_PER_CORRECT_SERVER} XP a correct answer`);
    expect(ALL).toContain(`Drill ${XP_PER_CORRECT_CLIENT} XP`);
    expect(ALL).toContain(`Lesson ${XP_PER_LESSON} XP`);
  });

  it("counts the destinations and the fields off their own catalogues", () => {
    expect(ALL).toContain(
      `${ADMISSION_PACKAGES.filter((p) => p.country).length} country tracks`,
    );
    expect(ALL).toContain(`${FIELDS.length} fields`);
  });
});

describe("the closing figures", () => {
  const block = LANDING.match(/const CLOSING_FIGURES[^=]*= \[([\s\S]*?)\n\];/);
  if (!block) throw new Error("CLOSING_FIGURES not found in ImoraLanding.tsx");
  const figures = [...block[1].matchAll(/\["([^"]+)", "([^"]+)"\]/g)].map(
    (m) => [m[1], m[2]] as const,
  );

  it("is four rungs, one per step of the journey", () => {
    expect(figures).toHaveLength(4);
  });

  it("prints the counts their own data reports", () => {
    const by = new Map(figures.map(([n, caption]) => [caption, n]));
    expect(by.get("Practice papers")).toBe(String(papers));
    expect(by.get("Destinations")).toBe(String(ADMISSION_PACKAGES.filter((p) => p.country).length));
    expect(by.get("Career maps")).toBe(String(FIELDS.length));
    // The four skills are IELTS's, not ours, so this one is a constant — but
    // it still has to be four, and the AI has to mark all of them.
    expect(by.get("Skills marked by AI")).toBe("4");
  });

  it("never re-attributes the partner papers to Cambridge", () => {
    /*
      The claim that closed this page for years: "200+ Cambridge mocks", when
      206 is the whole library and only 76 of it is Cambridge. It survived so
      long because it is true of the *number* and false of the noun beside it,
      which is exactly the kind of sentence a source line makes impossible to
      write — you cannot cite a figure to a book that did not print it.

      One optional word is allowed between the count and "Cambridge" so that
      "200+ real Cambridge papers" is caught too; the FAQ's "200+ authentic
      Cambridge and partner practice tests" is not, and should not be — it
      names both halves.
    */
    const cambridgePapers = cambridgeBooks.reduce(
      (n, b) =>
        n +
        fs.readdirSync(path.join(BOOKS_DIR, b)).filter((f) => /^test-\d+\.json$/.test(f)).length,
      0,
    );
    expect(cambridgePapers).toBeLessThan(papers);

    for (const [text, n] of ALL.matchAll(
      /(\d{2,4})\+?\s+(?:\w+\s+)?Cambridge\s+(?:mocks|papers|tests)/gi,
    )) {
      const verdict =
        Number(n) <= cambridgePapers ? "ok" : `only ${cambridgePapers} papers are Cambridge`;
      expect(`${text} → ${verdict}`).toBe(`${text} → ok`);
    }
  });
});

describe("the Writing library's size", () => {
  /*
    The inventory quotes it — "7 Task 1 visual types + 5 Task 2 question types"
    — as two hand-typed copies of two array lengths. Adding an eighth Task 1
    type would leave the page understating it with nothing in the type system
    connecting the two. The row and tile that used to quote the same figures
    are gone; the guard is not, because the comment outlived them.
  */
  it("the hub still offers 7 Task 1 and 5 Task 2 types", () => {
    expect(TASK1_TYPES).toHaveLength(7);
    expect(TASK2_TYPES).toHaveLength(5);
  });

  it("every surface that names the Task 1 or Task 2 count agrees", () => {
    const claims = [...ALL.matchAll(/(\d+)\s+Task\s+([12])\s+(?:visuals?|question types?)/gi)];
    expect(claims.length).toBeGreaterThan(0);
    for (const [text, n, task] of claims) {
      const want = task === "1" ? TASK1_TYPES.length : TASK2_TYPES.length;
      expect(`${text} → ${n}`).toBe(`${text} → ${want}`);
    }
  });
});


/* ══════════════════════════════════════════════════════════════════════════
   The feature grid

   Six cards, and every one prints counts. These read the same way the rest of
   this file does — derive the figure from the thing it describes, then check
   the literal in the source — because the grid is one component away from the
   product and nothing in the type system connects a headline to a corpus.
   ══════════════════════════════════════════════════════════════════════════ */

describe("the feature grid", () => {
  const cards = [
    ...GRID.slice(GRID.indexOf("}[] = ["), GRID.indexOf("Adds `pillars-live`")).matchAll(
      /\n\s+title: "([^"]+)",\n\s+body: "([^"]+)",\n\s+artSrc: "([^"]+)",/g,
    ),
  ].map((m) => ({ title: m[1], body: m[2], art: m[3] }));

  it("is six cards, each with an art slot of its own", () => {
    /*
      The `artSrc` path is the card's identity — it is the React `key`, and it is
      the whole contract with `public/landing/features/`. Two cards sharing a
      path would render one image twice and drop a key warning; a card with no
      entry in that README is art nobody will know to draw.
    */
    expect(cards).toHaveLength(6);
    expect(new Set(cards.map((c) => c.art)).size).toBe(6);
    const readme = read("public/landing/features/README.md");
    for (const c of cards) {
      const file = c.art.replace("/landing/features/", "");
      expect(`${file}: ${readme.includes(file) ? "briefed" : "NOT IN THE README"}`).toBe(
        `${file}: briefed`,
      );
    }
  });

  it("prints no count on a card — the stages illustrate, Pillars counts", () => {
    /*
      A figure on a marketing surface has to be pinned to the corpus it counts
      (that is what the rest of this file does for Pillars), and a card body is
      one sentence with no room to say what a number measures. So bodies carry
      none. "1-on-1" is the Admission Center's own tab label, not a count.
    */
    for (const c of cards) {
      const stripped = `${c.title} ${c.body}`.replace(/1-on-1/g, "");
      expect(`${c.title}: ${/\d/.test(stripped) ? `prints "${stripped.match(/\S*\d\S*/)?.[0]}"` : "no figure"}`).toBe(
        `${c.title}: no figure`,
      );
    }
  });

  it("walks the grammar road through real nodes, in road order", () => {
    /*
      The stepper stage names lessons. Invented names would still render, so
      each title is checked against `nodes.ts`, and their order against the
      order the file declares them in — a road drawn out of order teaches the
      reader a sequence the product does not have.
    */
    const nodes = read("src/app/grammar/nodes.ts");
    const declared = [...nodes.matchAll(/\n\s+title: "([^"]+)",/g)].map((m) => m[1]);
    const stage = GRID.slice(GRID.indexOf("function GrammarStage"), GRID.indexOf("function AdmissionStage"));
    const steps = [...stage.matchAll(/\{ title: "([^"]+)", done: (?:true|false) \}/g)].map((m) => m[1]);
    expect(steps.length).toBeGreaterThanOrEqual(5);
    let last = -1;
    for (const t of steps) {
      const at = declared.indexOf(t, last + 1);
      expect(`${t}: ${at > last ? "on the road, in order" : "NOT FOUND after the previous step"}`).toBe(
        `${t}: on the road, in order`,
      );
      last = at;
    }
  });

  it("names three real IT jobs the career map actually links", () => {
    /*
      The same guard the career ladder on the Work pillar carries, because the
      stage makes the same kind of claim: a reader who clicks through lands on
      these three jobs, on this chain.
    */
    const rungs = [...GRID.matchAll(/\{ id: "([a-z0-9-]+)", label: "([^"]+)"/g)].map((m) => ({
      id: m[1],
      label: m[2],
    }));
    expect(rungs).toHaveLength(3);

    const byId = new Map(fieldJobsBare("it").map((j) => [j.id, j]));
    for (const r of rungs) {
      expect(`${r.id}: ${byId.has(r.id) ? "on the map" : "INVENTED"}`).toBe(
        `${r.id}: on the map`,
      );
    }

    const real = new Set(fieldEdges("it").map((e) => `${e.from}\u2192${e.to}`));
    for (let i = 1; i < rungs.length; i += 1) {
      const step = `${rungs[i - 1].id}\u2192${rungs[i].id}`;
      expect(`${step}: ${real.has(step) ? "in IT_EDGES" : "invented"}`).toBe(
        `${step}: in IT_EDGES`,
      );
    }
  });

  it("prints no pay figure, because none of the corpus pay is sourced", () => {
    /*
      `PAY_SOURCED` is false, so no salary may appear on a marketing surface.
      The career stage is the one place on this page that would be tempted.
    */
    const stage = GRID.slice(GRID.indexOf("function CareerStage"));
    expect(stage.slice(0, stage.indexOf("\n}"))).not.toMatch(/\$\s?\d|USD|so\u2018m|UZS/);
  });
});


/* ══════════════════════════════════════════════════════════════════════════
   Pillars and the feature grid must not say the same thing twice

   The two sections describe one product four screens apart, which makes
   restatement the default failure rather than an unlikely one: both were
   written from the same inventory comment, and the first cut of the grid
   shipped "The job the degree **was** for" under Pillars' "The job the degree
   **is** for", plus 206 / 2,700+ / 29 / 55 / 800+ / "four official criteria" /
   "1-on-1 strategy" printed in both places. A reader meeting the same sentence
   twice does not conclude the claim is important; they conclude the page is
   padded.

   The rule, stated once in `feature-grid.tsx` and enforced here:

     Pillars owns the headline counts. The grid owns the mechanics.

   These assertions read only the copy a reader actually sees — titles, bodies,
   chips, the heading — never the comments, which discuss the
   reserved phrases at length and would otherwise fail the suite for explaining
   the rule.
   ══════════════════════════════════════════════════════════════════════════ */

/** Every string the grid renders: card copy and the section heading. */
function gridCopy(): string {
  const parts: string[] = [];

  const features = GRID.slice(GRID.indexOf("}[] = ["), GRID.indexOf("Adds `pillars-live`"));
  for (const key of ["eyebrow", "title", "body"]) {
    for (const m of features.matchAll(new RegExp(`\n\\s+${key}:\\s*\n?\\s*"([^"]+)"`, "g"))) {
      parts.push(m[1]);
    }
  }
  for (const block of features.matchAll(/chips: \[([\s\S]*?)\n {4}\],/g)) {
    // Figure and label are joined the way the card renders them, so a guard
    // looking for "37 plans" matches the row a reader actually sees rather
    // than failing on the object literal that produces it.
    for (const c of block[1].matchAll(/\{ n: "([^"]+)", label: "([^"]+)" \}/g)) {
      parts.push(`${c[1]} ${c[2]}`);
    }
  }

  // The rendered <h2>, taken from the JSX rather than from a constant. It ends
  // at its own closing tag: the standfirst under it is gone, and `</p>` now
  // finds the first card's body instead — which would drag the whole grid's
  // JSX into the inventory and fail these guards on class names.
  const heading = GRID.slice(GRID.indexOf("<h2 className"), GRID.indexOf("</h2>"));
  parts.push(heading.replace(/<[^>]*>/g, " ").replace(/\{[^}]*\}/g, " "));

  return parts.join("\n");
}

describe("the grid does not restate Pillars", () => {
  const copy = gridCopy();

  it("reads a non-trivial amount of copy, so the guards below can't pass vacuously", () => {
    // If a refactor changes how `FEATURES` is written, every assertion in this
    // block would silently start checking an empty string. This is the canary.
    expect(copy.length).toBeGreaterThan(600);
    expect(copy).toContain("Admission Center");
  });

  /**
   * The counts Pillars prints. Each is checked as a phrase rather than a bare
   * numeral, because the numeral alone appears in places that are not a
   * restatement — "37 plans · 12 diagrams" is the grid's own, and a rule that
   * banned every digit Pillars uses would ban arithmetic.
   */
  const RESERVED: ReadonlyArray<[claim: string, pattern: RegExp]> = [
    ["the paper count", /\b(?:206|200\+)\s+\w*\s*(?:real\s+)?(?:exam\s+)?papers?\b/i],
    ["the drill count", /2,?700\+/],
    ["the four skills marked", /four\s+skills|4\s+skills/i],
    ["the four criteria", /(?:four|4)\s+official\s+criteria/i],
    ["the destination count", /\b(?:29|twenty-nine)\s+(?:\w+\s+)?(?:destinations?|countr(?:y|ies))/i],
    ["the field count", /\b(?:55|fifty-five)\s+fields\b/i],
    ["the job count", /800\+\s+jobs/i],
    ["the non-IELTS split", /gated on IELTS/i],
    /*
      `mentor` only. "1-on-1 Strategy" is deliberately NOT reserved: it is the
      Admission Center's own tab label, and the grid names all three of that
      hub's surfaces by the labels the product uses — a landing page that
      renames them teaches the reader the wrong thing to look for. Pillars card
      3 gave up its "1-on-1 strategy" fact chip in exchange and kept the
      *stages* its body walks through, so the phrase is printed once. The word
      `mentor` stays Pillars', which is why this card's body talks about the
      shape of the area rather than about the person.
    */
    ["the word mentor", /\bmentor\b/i],
    ["Pillars' careers title", /the job the degree/i],
    ["Pillars' exam title", /rebuilt test-day screen/i],
  ];

  for (const [claim, pattern] of RESERVED) {
    it(`leaves ${claim} to Pillars`, () => {
      const hit = copy.match(pattern);
      expect(`${claim}: ${hit ? `grid also says "${hit[0]}"` : "grid stays quiet"}`).toBe(
        `${claim}: grid stays quiet`,
      );
      // …and it is still on the surface that owns it.
      expect(PILLARS_SRC).toMatch(pattern);
    });
  }

  it("shares no card title with Pillars, even after normalising tense", () => {
    /*
      "The job the degree **is** for" / "The job the degree **was** for" is what
      this catches — two titles a diff would call different and a reader would
      call the same. Comparing on the content words only, with the verb dropped,
      is what makes them collide the way they do on the page.
    */
    const shape = (t: string) =>
      t
        .toLowerCase()
        .replace(/[^a-z\s]/g, "")
        .split(/\s+/)
        .filter((w) => w && !["the", "a", "an", "is", "was", "are", "of", "for", "to", "not", "it"].includes(w))
        .join(" ");

    const pillarTitles = [...PILLARS_SRC.matchAll(/\n\s+title: "([^"]+)",/g)].map((m) => m[1]);
    const gridTitles = [
      ...GRID.slice(GRID.indexOf("}[] = ["), GRID.indexOf("Adds `pillars-live`")).matchAll(
        /\n\s+title: "([^"]+)",/g,
      ),
    ].map((m) => m[1]);

    expect(pillarTitles).toHaveLength(4);
    expect(gridTitles).toHaveLength(6);

    const taken = new Set(pillarTitles.map(shape));
    for (const t of gridTitles) {
      expect(`${t} → ${taken.has(shape(t)) ? "COLLIDES with a Pillars title" : "distinct"}`).toBe(
        `${t} → distinct`,
      );
    }
  });

  it("prints no university count while the corpus is still filling", () => {
    /*
      The universities list is presented as a live surface, which is right — it
      ships, and `uni-schema.mjs` rejects any record whose band, tuition or
      deadline is cited anywhere but the university's own domain. What must
      never appear is a *size*: `content/admission/universities/index.json` is
      still filling, so the live page serves `universities-mock.ts` and reports
      `source: "sample"`, and a landing page printing "45 universities" off
      that would be advertising a number nobody has verified.

      What the card prints instead is the shape of a row — three cited figures
      — which is true on the first record and on the thousandth. The day the
      corpus is real, a count becomes printable and this test says so.
    */
    const index = JSON.parse(
      fs.readFileSync(path.join(root, "content/admission/universities/index.json"), "utf8"),
    );
    const published = Array.isArray(index) ? index.length : (index.universities?.length ?? 0);

    const copy = gridCopy();
    expect(copy).toMatch(/Universities/);

    if (published === 0) {
      const counted = copy.match(/(\d[\d,]*)\s+universit/i);
      expect(
        counted ? `grid prints "${counted[0]}" off an empty corpus` : "grid prints no count",
      ).toBe("grid prints no count");
    }
  });

  it("names the Admission Center's surfaces exactly as the product labels them", () => {
    /*
      These three strings are the hub's own departures row (`AdmissionTabs`),
      and naming them is only worth doing if the names match — a landing page
      that promises "Strategy sessions" and a product that ships "1-on-1
      Strategy" has taught the reader the wrong thing to look for. Read off the
      component rather than retyped, so a relabel there fails here.
    */
    const tabs = read("src/app/admission/admission-tabs.tsx");
    const labels = [...tabs.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
    expect(labels).toHaveLength(3);

    const copy = gridCopy();
    for (const label of labels) {
      expect(`${label}: ${copy.includes(label) ? "named" : "MISSING from the grid"}`).toBe(
        `${label}: named`,
      );
    }
  });
});
