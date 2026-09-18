/**
 * The wire shape of a major's researched half.
 *
 * Pure, no imports beyond the bilingual vocabulary, because both halves read
 * it: the `server-only` loader that validates the corpus
 * (`src/lib/content/majors.ts`) and the client panel that prints it. It leaves
 * this app through `GET /api/majors/detail`, so it is declared here and kept
 * stable — content/README.md rule 5.
 *
 * ## Why a shape rather than prose
 *
 * `/job` researched its answers as paragraphs and made `kasb:validate` prove,
 * after the fact, that every number in one appears in the job's dossier. That
 * works because a dossier exists. Nothing here has one, so the guard has to be
 * in the shape instead: a figure is a **value, a label and the URL it came
 * from**, and prose may only repeat a number some figure already carries.
 * An earnings paragraph therefore cannot quietly acquire a salary nobody
 * looked up — which is the single most expensive thing this product could
 * print, and the reason both sections sat empty rather than guessing.
 *
 * `sourceUrl` points into `sources` rather than inlining the citation: one
 * publication usually backs three or four figures on the same plate, and a
 * copy per figure is three chances for the title to drift off the URL.
 */

import type { Bilingual } from "@/data/bilingual";

export type { Bilingual };

/** A publication. One entry per document, however many figures it backs. */
export interface MajorSource {
  /** The body that published it — "OECD", "Eurostat", "U.S. Bureau of Labor Statistics". */
  publisher: string;
  /** The document's own title, as printed on it. */
  title: string;
  /** Year of the edition or of the reference period, whichever the figure is keyed to. */
  year: number;
  url: string;
}

/**
 * One number, printed verbatim.
 *
 * `value` is a string and not a number on purpose: what a reader needs is the
 * figure as its publisher wrote it — `"$61,470"`, `"87%"`, `"+12% vs all
 * fields"` — and re-formatting a published number in our own units is the
 * first step of the rounding that `writing:fetch-figures` exists to prevent.
 */
export interface MajorFigure {
  label: Bilingual;
  value: string;
  /** What the figure actually measures, where the label cannot carry it. */
  note?: Bilingual;
  /** Must equal one of `MajorDetail.sources[].url`. */
  sourceUrl: string;
}

/**
 * How exposed the *work* is, not whether the job disappears.
 *
 * Three bands rather than a score, because the published indices disagree on
 * scale (ILO runs 0–1, the OECD scores tasks, WEF surveys employers) and
 * averaging them into one decimal would invent a precision none of them claim.
 * The band is the reading; the figures beneath it are the evidence.
 */
export type AiExposure = "low" | "moderate" | "high";

export interface MajorDetail {
  /** The major's id in `src/data/majors/majors.ts`. */
  id: string;
  /** ISCED-F 2013 detailed code — the key every figure here is looked up by. */
  isced: string;
  earnings: {
    summary: Bilingual;
    figures: MajorFigure[];
  };
  ai: {
    exposure: AiExposure;
    summary: Bilingual;
    /** Tasks in this field's work that the indices score as automatable. */
    exposed: Bilingual[];
    /** Tasks the same indices score as staying with a person. */
    durable: Bilingual[];
    figures: MajorFigure[];
  };
  sources: MajorSource[];
  /** When a person last checked this against its sources. */
  updated: string;
}

/** What `GET /api/majors/detail?id=` answers with. */
export interface MajorDetailResponse {
  detail: MajorDetail | null;
}
