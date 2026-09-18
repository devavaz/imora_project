/**
 * The researched majors corpus parses, and every rule the loader carries is
 * exercised by a real file rather than only by a comment.
 *
 * `getClusterDetails` runs the whole validator — citations resolved, prose
 * numbers backed by a figure, the English not a copy of the Uzbek, ids and
 * ISCED codes agreeing with the hand-authored corpus — so a file that breaks
 * any of it fails here rather than rendering a plate with an invented salary
 * on it. That is the entire reason the two sections it feeds sat empty for as
 * long as they did.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { MAJORS } from "@/data/majors/majors";
import { CLUSTER_FILES, getClusterDetails, getMajorDetail, parseMajorCluster } from "./majors";

const DIR = join(process.cwd(), "content/majors");

describe("majors research corpus", () => {
  it("registers exactly the files on disk", () => {
    const onDisk = readdirSync(DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""))
      .sort();
    expect(onDisk).toEqual([...CLUSTER_FILES].sort());
  });

  it("every file parses and passes every rule", async () => {
    for (const cluster of CLUSTER_FILES) {
      await expect(getClusterDetails(cluster)).resolves.toBeInstanceOf(Array);
    }
  });

  it("resolves a researched major by id, and a bare one to null", async () => {
    const all = (await Promise.all(CLUSTER_FILES.map(getClusterDetails))).flat();
    for (const d of all) {
      await expect(getMajorDetail(d.id)).resolves.toMatchObject({ id: d.id });
    }
    await expect(getMajorDetail("no-such-major")).resolves.toBeNull();
  });

  /**
   * A source is a publication, so the same URL must not arrive under two
   * different titles on the same plate — that is a copy-paste of a citation
   * onto a figure it does not back, which is the failure this whole shape
   * exists to prevent and the one a URL check cannot see.
   */
  it("cites each URL under one title per major", async () => {
    const all = (await Promise.all(CLUSTER_FILES.map(getClusterDetails))).flat();
    for (const d of all) {
      const byUrl = new Map<string, string>();
      for (const s of d.sources) {
        const seen = byUrl.get(s.url);
        expect(seen === undefined || seen === s.title, `${d.id}: ${s.url}`).toBe(true);
        byUrl.set(s.url, s.title);
      }
    }
  });

  /**
   * One URL is one publication, everywhere.
   *
   * Four research passes wrote this corpus in parallel and two of them cited
   * the *same* stat.uz release under different titles and different years.
   * Per-plate checks cannot see that, because each file was internally
   * consistent — it only shows when the corpus is read as one thing, which is
   * how a reader reads it.
   */
  it("cites each URL under one title and year across the whole corpus", async () => {
    const all = (await Promise.all(CLUSTER_FILES.map(getClusterDetails))).flat();
    const seen = new Map<string, string>();
    for (const d of all) {
      for (const s of d.sources) {
        const stamp = `${s.publisher} | ${s.title} | ${s.year}`;
        const first = seen.get(s.url);
        if (first !== undefined) expect(stamp, `${d.id} cites ${s.url}`).toBe(first);
        else seen.set(s.url, stamp);
      }
    }
  });

  /**
   * The Uzbek wage series is quoted at one release.
   *
   * stat.uz publishes this cumulatively — January–June, January–September,
   * January–December — so three perfectly valid releases carry three different
   * "national average" figures. The corpus shipped all three at once, and a
   * reader comparing Teaching with Accounting saw two different averages for
   * their own country. Specific by necessity: no general rule can tell a
   * superseded vintage from a different series.
   */
  it("quotes the stat.uz wage series at one release", async () => {
    const all = (await Promise.all(CLUSTER_FILES.map(getClusterDetails))).flat();
    const releases = new Set(
      all.flatMap((d) => d.sources.map((s) => s.url)).filter((u) => u.includes("ish-haqi")),
    );
    expect([...releases]).toEqual([
      "https://stat.uz/img/news/ish-haqi--eng-21_01_p73184.pdf",
    ]);
  });

  /** Every plate is somewhere, so nothing can be researched into a gap. */
  it("carries no major the map does not", async () => {
    const ids = new Set(MAJORS.map((m) => m.id));
    const all = (await Promise.all(CLUSTER_FILES.map(getClusterDetails))).flat();
    for (const d of all) expect(ids.has(d.id), d.id).toBe(true);
  });
});

/**
 * The guards, against files built to break them.
 *
 * These are the checks that let two sections which printed "nothing invented
 * is printed here" start printing salaries instead, so each one is exercised
 * rather than described. A guard nothing has ever seen fail is a guard nobody
 * knows works — and this whole shape exists because a number that arrives
 * slightly wrong reads exactly like one that is right.
 */
describe("the anti-fabrication rules", () => {
  const URL = "https://www.bls.gov/ooh/computer-and-information-technology/software-developers.htm";

  const sources = [
    {
      publisher: "U.S. Bureau of Labor Statistics",
      title: "Occupational Outlook Handbook: Software Developers",
      year: 2024,
      url: URL,
    },
  ];

  const figure = {
    label: { uz: "AQSH: oʻrtacha yillik maosh", en: "US: median annual wage" },
    value: "$133,080",
    sourceUrl: URL,
  };

  const words = (n: number, w: string) => Array.from({ length: n }, () => w).join(" ");

  const base = {
    id: "software-engineering",
    isced: "0613",
    earnings: {
      summary: { uz: words(40, "maosh"), en: words(40, "wage") },
      figures: [figure],
    },
    ai: {
      exposure: "moderate",
      summary: { uz: words(40, "vazifa"), en: words(40, "task") },
      exposed: [{ uz: "andoza kod yozish", en: "writing boilerplate code" }],
      durable: [{ uz: "arxitekturani tanlash", en: "choosing an architecture" }],
      figures: [],
    },
    sources,
    updated: "2026-09-14",
  };

  const parse = (major: unknown) =>
    parseMajorCluster("ict", { cluster: "ict", majors: { "software-engineering": major } });

  it("accepts a well-formed major", () => {
    expect(parse(base).get("software-engineering")?.id).toBe("software-engineering");
  });

  it("refuses a number the figures do not carry", () => {
    const sharpened = {
      ...base,
      earnings: {
        ...base.earnings,
        // "about $130,000" beside a published $133,080 — reads identically,
        // and is the rounding this rule exists to catch.
        summary: { uz: `${words(39, "maosh")} $130,000`, en: `${words(39, "wage")} $130,000` },
      },
    };
    expect(() => parse(sharpened)).toThrow(/130000/);
  });

  it("allows a number some figure does carry", () => {
    const cited = {
      ...base,
      earnings: {
        ...base.earnings,
        summary: { uz: `${words(39, "maosh")} $133,080`, en: `${words(39, "wage")} $133,080` },
      },
    };
    expect(() => parse(cited)).not.toThrow();
  });

  it("refuses a figure citing a source the file does not list", () => {
    const orphan = {
      ...base,
      earnings: {
        ...base.earnings,
        figures: [{ ...figure, sourceUrl: "https://example.com/not-listed" }],
      },
    };
    expect(() => parse(orphan)).toThrow(/not in sources/);
  });

  it("refuses an English half that is the Uzbek", () => {
    const untranslated = {
      ...base,
      ai: { ...base.ai, summary: { uz: words(40, "task"), en: words(40, "task") } },
    };
    expect(() => parse(untranslated)).toThrow(/byte-identical/);
  });

  it("refuses an ISCED code the corpus disagrees with", () => {
    expect(() => parse({ ...base, isced: "0611" })).toThrow(/the corpus says 0613/);
  });

  it("refuses a major filed under the wrong cluster", () => {
    expect(() =>
      parseMajorCluster("ict", { cluster: "ict", majors: { medicine: { ...base, id: "medicine" } } }),
    ).toThrow(/no major "medicine" in the ict section/);
  });

  it("refuses an earnings section with no figure, and a verdict with no tasks", () => {
    expect(() => parse({ ...base, earnings: { ...base.earnings, figures: [] } })).toThrow(
      /no figure is prose/,
    );
    expect(() => parse({ ...base, ai: { ...base.ai, durable: [] } })).toThrow(/name both/);
  });

  it("holds the prose to a band at both ends", () => {
    const short = { ...base, earnings: { ...base.earnings, summary: { uz: "qisqa", en: "short" } } };
    expect(() => parse(short)).toThrow(/expected 30–110 words/);
    const long = {
      ...base,
      earnings: { ...base.earnings, summary: { uz: words(200, "maosh"), en: words(200, "wage") } },
    };
    expect(() => parse(long)).toThrow(/expected 30–110 words/);
  });
});
