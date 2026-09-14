/**
 * The **list** shape for `/admission/universities`, and the citation that
 * backs each figure in it.
 *
 * Pure and dependency-free on purpose: the researched corpus
 * (`src/lib/content/universities.ts`, `server-only`), the sample fixture
 * (`src/data/admission/universities-mock.ts`) and the client list component
 * all need this type, and only the corpus loader may touch `content/`.
 *
 * This is deliberately *not* the `University` type in
 * `lib/admission/universities.ts`. That one is a detail-page record — FAQs,
 * student body, prose policy notes. A list needs the opposite: a small set of
 * fields a reader can read down a column and compare, every one of them either
 * a number or a short label. Anything that only makes sense as a sentence
 * belongs in the expanded row.
 */

import type { CountryCode } from "@/components/admission/country-flags";

/**
 * The figures one page is evidence for.
 *
 * A source is attached to the *fields it backs*, not to the university, because
 * that is the only form in which a reader can check one number: a university
 * publishes its fees, its entry requirements and its calendar on three
 * different pages, and "here are four links, one of them says something about
 * the deadline" is not a citation.
 */
export type SourceField =
  | "band"
  | "altProof"
  | "tuition"
  | "scholarship"
  | "living"
  | "deadline"
  | "intake"
  | "language"
  | "acceptance"
  | "programs";

export type UniSource = {
  /** Which of the row's figures this page is the evidence for. */
  fields: SourceField[];
  /** The page's own title, as a reader would recognise it. */
  title: string;
  url: string;
  /** `YYYY-MM-DD` the page was last read by the pipeline. */
  checked: string;
};

/**
 * Which degree the row's figures describe.
 *
 * A university is not one set of numbers. Its bachelor's entry band, its
 * master's tuition and their two application deadlines are different figures
 * published on different pages, and putting a master's fee in the same column
 * as a bachelor's fee is exactly the comparison this screen exists to make
 * impossible. So **the row is a university *at a level*** — TUM appears twice,
 * with its own citations each time — and the toolbar's degree filter is what
 * keeps a column comparable.
 */
export type DegreeLevel = "bachelor" | "master";

/**
 * One programme taught in English, and the field of education it belongs to.
 *
 * `name` is the university's own wording, which is what a reader recognises and
 * what the list searches. `isced` is the ISCED-F 2013 detailed code, and it is
 * the *only* thing that joins this corpus to the majors map: `/majors` asks
 * "which universities teach 0613" and gets a row back. It is optional because
 * a programme can be genuinely off our map — there is no materials-engineering
 * plate — and because the records researched before the join existed carry
 * none. An uncoded programme still lists and still searches; it simply reaches
 * no major, which is the honest answer rather than a guessed one.
 */
export type UniProgram = {
  name: string;
  /** ISCED-F detailed code, validated against `src/data/majors/isced.ts`. */
  isced?: string;
};

export type UniRow = {
  /** `<university>-ba` or `<university>-ma`; unique across the corpus. */
  id: string;
  name: string;
  city: string;
  country: CountryCode;
  type: "public" | "private";
  level: DegreeLevel;
  /** Published IELTS overall minimum for English-taught entry at this level. */
  band: number;
  /** English proof accepted *instead of* IELTS. Empty = IELTS or nothing. */
  altProof: string[];
  /**
   * Annual international tuition.
   *
   * `usd` sorts, `local` is what the university actually bills. Nobody holds
   * the euro, forint, won, yen and pound rates in their head at once, so a
   * column of local currencies cannot be read down. The dollar can.
   */
  tuition: { usd: number; local: string };
  /** Best broadly available university-funded award; null when none is published. */
  scholarship: {
    name: string;
    usd: number;
    local: string;
    /** Maximum share of one year's tuition covered, as a whole percent. */
    coveragePercent: number;
  } | null;
  /** Typical monthly living cost for a student, USD. */
  livingUsd: number;
  /**
   * Next application deadline, ISO `YYYY-MM-DD`.
   *
   * Formatted by splitting the string, never through `new Date()` — an instant
   * puts the same deadline on different days for a reader in Tashkent and one
   * in London, and a locale-formatted date breaks hydration. Same rule as
   * `lib/news-core.ts`.
   */
  deadline: string;
  intake: string;
  language: string;
  /** Percent, or null where the university publishes none. */
  acceptance: number | null;
  /** Subjects taught in English at this level — short labels, not full titles. */
  programs: UniProgram[];
  /**
   * The admission package that teaches this country's route.
   *
   * A slug, not an import. The package catalogue is ~115KB and has no place in
   * a client component — the same reason `/kasb` freezes its admission join
   * into `admission-map.json` rather than importing `packages.tsx`.
   */
  packageSlug?: string;
  website: string;
  /**
   * Where every figure above came from. Absent on the sample fixture, which is
   * exactly what the UI keys "Sample data" off — a row with no citation cannot
   * be presented as researched.
   */
  sources?: UniSource[];
  /** `YYYY-MM-DD` the record was last researched. */
  updated?: string;
};
