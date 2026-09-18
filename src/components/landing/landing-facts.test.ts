import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import { admissionFor, isIelts } from "@/data/kasb/admission";
import { FIELDS, KASB_COUNTRIES, fieldEdges, fieldJobsBare } from "@/data/kasb/it";
import { DRILL_TYPES, LISTENING_DRILL_TYPES } from "@/lib/drills-wire";
import { XP_PER_LESSON } from "@/lib/curriculum-core";
import { XP_PER_CORRECT_CLIENT, XP_PER_CORRECT_SERVER } from "@/lib/session-xp";
import { MAX_FREEZE_RESCUE_DAYS, STREAK_MIN_PROBLEMS } from "@/lib/streak";
import { PLANS } from "@/lib/plans";
import { TASK1_TYPES, TASK2_TYPES } from "@/data/drills/productive/task-types";
import { MAJORS } from "@/data/majors/majors";
import { getUniversityStats } from "@/lib/content/universities";
import { CARD_COUNT } from "@/lib/kasb/quiz-core";
import { EARLY_EXIT_AFTER } from "@/data/kasb/quiz";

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
/* The habit block and the visible FAQ, both added to the page after the
   feature grid. `habit.tsx` prints the XP rates and the streak mechanics;
   `landing-faq.ts` is where the FAQ answers moved to when they stopped being
   a literal inside `page.tsx` (they were marked up there and shown nowhere),
   and it carries the destination and field counts with them. Neither would be
   scanned by the guards below if it were left out of `ALL`, which is the
   whole failure this list exists to prevent. */
const HABIT = read("src/components/landing/habit.tsx");
const FAQ = read("src/data/landing-faq.ts");
/* The footer runs site-wide and quotes the same two counts. */
const FOOTER = read("src/components/Footer.tsx");
/* The screenshot gallery between Pillars and the grid. It prints no counts
   today and its header says why — showing is its job, and Pillars owns the
   scope figures three inches above it. It is scanned anyway: a caption is the
   easiest place on the page for a stray "55 fields" to appear, and a surface
   that is only added to this list once it already carries a number is added
   after the number has had a chance to go stale. */
const SCREENS = read("src/components/landing/screens.tsx");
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
const ALL = [LANDING, PILLARS, GRID, PAGE, FOOTER, HABIT, FAQ, SCREENS].join("\n");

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
  "eighty-five": "85",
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

  it("the catalogue still sells 33 country tracks", () => {
    // Not an inequality: the number is printed as a word on the page, so a
    // change in either direction is a copy edit somebody has to make.
    expect(countries).toHaveLength(33);
    expect(KASB_COUNTRIES).toHaveLength(33);
  });

  it("every surface that names the count says 33", () => {
    // Any two-digit number attached to "destinations" or "countr…", with one
    // optional word between (the footer says "33 study destinations") — so a
    // stale "21 countries" is caught rather than merely a missing "33".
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
      expect(`${text} → ${n}`).toBe(`${text} → 33`);
    }
  });
});

/*
 * The shortlist funnel's own guards used to live here.
 *
 * Pillars drew eight working miniatures of the product — a band report, a
 * narrowing 29 → 1 shortlist funnel, a four-stage deadline timeline, two
 * scatter maps and two quiz result fans — and three of those carried numbers
 * that described only themselves: the funnel's stage counts, the quiz fan's
 * 85 → 6, and the three real jobs plotted on the career map. Each had its own
 * assertion here, because a count split across two elements (`n: "24"` beside
 * `label: "countries"`) is never adjacent in the text the guards below scan,
 * and one of them had in fact drifted to 24 against a catalogue of 29.
 *
 * The redesign replaced every figure with one illustration per card, so those
 * numbers are no longer printed anywhere and their guards came out with them
 * — the same way `free-vs-pro.tsx`'s did when that block left the page. What
 * did *not* leave is the section's claim to scope: 206 papers, 2,700+ drills,
 * 85 majors, 29 countries, 55 fields, 800+ jobs and the non-IELTS split all
 * still print in the card captions, and every one is still checked below
 * against the corpus it counts.
 *
 * If a figure with its own internal counts comes back to this section, its
 * assertion comes back in the same commit.
 */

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

describe("major-map counts on the landing page", () => {
  it("there are still 85 majors", () => {
    expect(MAJORS).toHaveLength(85);
  });

  it("every surface that names the major count says 85", () => {
    const claims = [
      ...ALL.matchAll(/(\d{2})\s+majors\b/gi),
      ...ALL.matchAll(new RegExp(`(${WORD_NUM_RE})\\s+majors\\b`, "gi")),
    ].map(([text, n]) => [text, WORD_NUM[n.toLowerCase()] ?? n] as const);
    expect(claims.length).toBeGreaterThan(0);
    for (const [text, n] of claims) {
      expect(`${text} → ${n}`).toBe(`${text} → 85`);
    }
  });

  /*
    Three guards used to sit here — "6 best matches", "12–28 adaptive
    questions" and "10 clusters", each pinning a figure the Choose card's
    caption printed to the constant it came from.

    Pillars went to five cards and every caption was cut to one line carrying
    one count, so the major card now prints `85 majors` and nothing else. The
    three mechanics are not on the page any more, and a guard that passes only
    because the number survives in an explanatory comment is a guard that has
    stopped checking copy. They are recorded here rather than deleted
    silently, the same way the shortlist funnel's were: **if one of these
    figures comes back to a caption, its assertion comes back in the same
    commit.**

      6 best matches            `SHOWN` in lib/majors/quiz-match.ts
      12–28 adaptive questions  MIN_ITEMS / MAX_ITEMS in lib/majors/quiz-deck.ts
      10 clusters               CLUSTERS.length in data/majors/layout.ts

    The one figure the card kept, `85 majors`, is asserted above and reserved
    against the grid below.
  */
});

describe("the Work pillar's quiz claims", () => {
  /*
    This block used to check the career map and quiz figures as well — the
    three real jobs they plotted (`hamshira`, `performance-marketolog`,
    `avia-texnik-inspektor`), each id resolved against its own field, each
    band label against `bandOf`, each fit percentage against the quiz's real
    55–96% range. Those two figures were replaced by one illustration when
    Pillars stopped drawing working miniatures of the product, so there are no
    plotted jobs left to check; the guards went with them rather than being
    left to pass against nothing. See the note above the career-map counts.

    What survives is the card's copy, which still describes the real deck.
  */
  it.skip("the '28-card quiz' and 'done in as few as 22' claims say the deck's own CARD_COUNT/EARLY_EXIT_AFTER", () => {
    /* Skipped, not deleted, for the reason given above the major-map block:
       the Work card's caption was cut to `800+ jobs across 55 fields` and the
       deck's two figures are no longer printed anywhere on the page. Unskip
       the day a caption or the FAQ quotes them again. */
    expect(ALL).toMatch(new RegExp(`${CARD_COUNT}-card quiz`));
    expect(ALL).toMatch(new RegExp(`as few as ${EARLY_EXIT_AFTER}`));
  });
});

describe("the non-IELTS destinations", () => {
  it("the seven non-IELTS destinations are still seven", () => {
    const nonIelts = KASB_COUNTRIES.filter((c) => {
      const link = admissionFor(c);
      return link && !isIelts(link);
    });
    expect(nonIelts).toHaveLength(7);

    /*
      The FAQ is where this claim is printed now. It used to be the Apply
      card's caption — "7 of the 29 aren't gated on IELTS" — and that caption
      was cut to one line and one count when Pillars went to five cards; the
      sentence survived in the FAQ, which is the right home for a
      qualification anyway.

      Spelled out, so the assertion is on the sentence a reader meets. If the
      count moves off seven the first expectation fails and this one is the
      line to retype with it.
    */
    expect(FAQ).toMatch(/Seven destinations are not gated on IELTS/);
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

describe("the habit block", () => {
  /*
    Every line under a cell in `habit.tsx` states a mechanic in the terms the
    code implements, which is the only reason to print one — a mechanic stated
    as a feeling is marketing, the same mechanic stated as a rule is a promise
    a reader can hold us to. A rule that has quietly drifted from the code is
    worse than no rule printed at all.
  */
  it("states the streak rule the code actually enforces", () => {
    expect(STREAK_MIN_PROBLEMS).toBe(1);
    expect(HABIT).toContain("One problem a day");
  });

  it("does not promise a freeze bank deeper than the one that exists", () => {
    expect(MAX_FREEZE_RESCUE_DAYS).toBe(2);
    expect(HABIT).toContain("a freeze bridges up to two");
  });

  /* The XP rates it prints are covered by the XP test above, which scans
     `ALL` — this block quotes the same pinned string on purpose rather than
     paraphrasing it into a second wording nobody would think to check. */
  it("quotes the XP rates in the pinned wording", () => {
    expect(HABIT).toContain(`Exam ${XP_PER_CORRECT_SERVER} XP a correct answer`);
  });
});

describe("the price anchor in the closing card", () => {
  /*
    The landing prints exactly one price, and it is the cheapest plan — a floor
    a reader can trust rather than an average they discover was optimistic at
    checkout. It is also the one stale figure that costs money in both
    directions: too low and every signup arrives with the wrong expectation,
    too high and the ones who would have paid never start.

    Formatted as it is typed on the page, from `PLANS`, so a plan repriced in
    som fails here rather than in a support message.
  */
  const cheapest = Math.min(...Object.values(PLANS).map((p) => p.amount));

  it("names the cheapest plan's real price", () => {
    expect(cheapest).toBe(PLANS["1month"].amount);
    expect(LANDING).toContain(`Pro from ${cheapest.toLocaleString("en-US")} UZS a month`);
  });

  it("sends the reader to the page that carries the comparison", () => {
    // The Free/Pro table was deliberately removed from this page; the anchor
    // is only honest if the full breakdown is one click away.
    expect(LANDING).toContain('href="/pricing"');
  });
});

describe("the FAQ", () => {
  /*
    The page shipped `FAQPage` JSON-LD for answers that appeared nowhere on it
    for its whole life — markup for invisible content, which is a structured
    data policy break and, since FAQ rich results were retired for ordinary
    sites, bought nothing in exchange for the risk.

    The fix was to move the text to `src/data/landing-faq.ts` and have both the
    markup and the visible block read that one array. These tests are what stop
    it being undone: a literal creeping back into `page.tsx`, or the visible
    block being dropped while the schema stays.
  */
  it("marks up the same array the page renders", () => {
    expect(PAGE).toContain("faqPageSchema()");
    // No second copy of the questions in the page's own source.
    expect(PAGE).not.toContain('"@type": "Question"');
  });

  it("is actually rendered", () => {
    expect(LANDING).toContain("<LandingFaq />");
    expect(read("src/components/landing/faq.tsx")).toContain("LANDING_FAQ.map");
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

      Matched on the **stem**, not the filename. The README briefs the master a
      person draws (`01-exams.png`, down to the `magick` line that sizes it);
      the card renders the `.webp` that `scripts/media/build-landing-art.mjs`
      builds from it. Those are the same slot in two formats, and pinning the
      extension here would have the brief go stale the day the delivered format
      changes — which is exactly what it did.
    */
    expect(cards).toHaveLength(6);
    expect(new Set(cards.map((c) => c.art)).size).toBe(6);
    const readme = read("public/landing/features/README.md");
    for (const c of cards) {
      const stem = c.art.replace("/landing/features/", "").replace(/\.[a-z0-9]+$/, "");
      expect(`${stem}: ${readme.includes(stem) ? "briefed" : "NOT IN THE README"}`).toBe(
        `${stem}: briefed`,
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
   * Exactly what Pillars prints, as the reader meets it: five titles and five
   * captions out of the `PILLARS` array, plus the section heading.
   *
   * Scoped to the array rather than the file, and this matters more than it
   * used to. Every figure the captions dropped in the five-card pass is still
   * *discussed* in this file's comments — the header explains that a caption
   * used to carry "206 papers and 2,700+ drills and four criteria" — so a
   * whole-file match would report that Pillars still owns the drill count and
   * the guard would pass against copy nobody can read.
   */
  function pillarsCopy(): string {
    const array = PILLARS_SRC.slice(
      PILLARS_SRC.indexOf("const PILLARS: PillarSpec[] = ["),
      PILLARS_SRC.indexOf("\n];", PILLARS_SRC.indexOf("const PILLARS: PillarSpec[] = [")),
    );
    const parts: string[] = [];
    for (const key of ["stepLabel", "title", "caption"]) {
      for (const m of array.matchAll(new RegExp(`\\n\\s+${key}:\\s*\\n?\\s*"([^"]+)"`, "g"))) {
        parts.push(m[1]);
      }
    }
    const heading = PILLARS_SRC.slice(PILLARS_SRC.indexOf("<h2 className"), PILLARS_SRC.indexOf("</h2>"));
    parts.push(heading.replace(/<[^>]*>/g, " ").replace(/\{[^}]*\}/g, " "));
    return parts.join("\n");
  }

  it("reads Pillars' five captions, so the reservations below can't pass vacuously", () => {
    const p = pillarsCopy();
    expect(p.length).toBeGreaterThan(200);
    expect(p).toContain("From the first mock to the first job");
  });

  /**
   * The counts Pillars prints — all five of them, one per card.
   *
   * Each is checked as a phrase rather than a bare numeral, because the
   * numeral alone appears in places that are not a restatement — "37 plans ·
   * 12 diagrams" is the grid's own, and a rule that banned every digit
   * Pillars uses would ban arithmetic.
   *
   * This list used to be twice as long. It reserved the drill count, the four
   * skills, the four official criteria, the non-IELTS split, the word
   * `mentor`, "rebuilt test-day screen" and "the job the degree is for" —
   * every one of them a phrase the old three-line captions printed. The
   * five-card pass cut each caption to one line carrying one count, so
   * Pillars no longer says any of them and there is nothing left to reserve:
   * a reservation is a rule about *which of two surfaces* prints a claim, and
   * it is meaningless once neither does. Where a dropped claim still matters
   * it is printed somewhere else and asserted there — the non-IELTS split in
   * the FAQ, the drill count and the four criteria in the FAQ's marking
   * answer, `mentor` in the footer and the page metadata.
   *
   * The grid is still free to pick any of them up. That is the point: the
   * mechanics were always the grid's to own.
   */
  const RESERVED: ReadonlyArray<[claim: string, pattern: RegExp]> = [
    ["the paper count", /\b(?:206|200\+)\s+\w*\s*(?:real\s+)?(?:exam\s+)?papers?\b/i],
    ["the major count", /\b(?:85|eighty-five)\s+majors\b/i],
    ["the destination count", /\b(?:33|thirty-three)\s+(?:\w+\s+)?(?:destinations?|countr(?:y|ies))/i],
    ["the university count", /\b\d[\d,]*\s+universities\b/i],
    ["the field count", /\b(?:55|fifty-five)\s+fields\b/i],
    ["the job count", /800\+\s+jobs/i],
  ];

  for (const [claim, pattern] of RESERVED) {
    it(`leaves ${claim} to Pillars`, () => {
      const hit = copy.match(pattern);
      expect(`${claim}: ${hit ? `grid also says "${hit[0]}"` : "grid stays quiet"}`).toBe(
        `${claim}: grid stays quiet`,
      );
      // …and it is still printed on the surface that owns it.
      expect(pillarsCopy()).toMatch(pattern);
    });
  }

  /*
    Seven real universities used to be drawn inside card 04's stage — Sapienza,
    RWTH, Kaunas and four more — with their band, fee and deadline read
    straight out of the corpus, and this is where that drawing was checked
    against it row by row.

    The stages are flat objects now rather than miniatures of the product (see
    the landmarks block in `pillars.tsx`), so card 04 draws a campus with a
    cited tag on it and prints no university's figures at all. Nothing is left
    to pin, and a guard that reads a component that no longer exists fails for
    the wrong reason.

    **The rule it enforced still stands**: any real figure drawn on this page
    is re-derived here from the corpus it came from. If a university, a fee or
    a deadline is ever drawn on a landing surface again, this assertion comes
    back in the same commit — it read the rows out of the component's source
    with a regex over `name` / `city` / `band` / `fee` / `close` and compared
    each against `getUniversities()` by id.

    The count in the caption is a corpus figure and is still checked, below.
  */

  /**
   * The universities count, against the corpus it counts.
   *
   * `landing-facts.test.ts` has had a guard since the list shipped saying no
   * *size* may be printed while `content/admission/universities/index.json`
   * was empty and the page served the invented fixture — "the day the corpus
   * is real, a count becomes printable and this test says so". The corpus is
   * real, the fourth Pillars card prints the count, and this is that test.
   *
   * Universities, not rows: a row is a university *at a level*, so `tum-ba`
   * and `tum-ma` are two rows and one university, and the page has always
   * counted the thing a reader would count.
   */

  it("the university count says the corpus's own distinct-university count", () => {
    const stats = getUniversityStats();
    expect(stats.source).toBe("corpus");

    const claim = pillarsCopy().match(/\b(\d[\d,]*)\s+universities\b/i);
    expect(claim?.[1]?.replace(/,/g, "")).toBe(String(stats.universities));
  });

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

    // Every one comes from the `PILLARS` array (`title: "..."`). An earlier
    // design hand-authored three of the cards with literal `<h3>`s, and this
    // read those too; every card is data-driven again, so the array is the
    // only source — and the length assertion below is what catches it if a
    // card's title ever moves back into JSX where this cannot see it.
    //
    // Scoped to that array rather than to the whole file, the same way
    // `gridTitles` is below. The stages in `pillars.tsx` draw real product UI
    // now and some of them carry their own `title:` rows — the Full Mock list
    // on card 01 holds five — so a file-wide match read nine "card titles" and
    // the length assertion fired on a file that was perfectly correct.
    const pillarsArray = PILLARS_SRC.slice(
      PILLARS_SRC.indexOf("const PILLARS: PillarSpec[] = ["),
      PILLARS_SRC.indexOf("\n];", PILLARS_SRC.indexOf("const PILLARS: PillarSpec[] = [")),
    );
    const pillarTitles = [...pillarsArray.matchAll(/\n\s+title: "([^"]+)",/g)].map((m) => m[1]);
    const gridTitles = [
      ...GRID.slice(GRID.indexOf("}[] = ["), GRID.indexOf("Adds `pillars-live`")).matchAll(
        /\n\s+title: "([^"]+)",/g,
      ),
    ].map((m) => m[1]);

    // Five while the fifth card is a placeholder holding a slot open; four
    // again the day it is either written or removed. The number is here to
    // catch a title moving back into JSX, not to freeze the card count.
    expect(pillarTitles).toHaveLength(5);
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
