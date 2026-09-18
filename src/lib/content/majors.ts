import "server-only";

import { MAJORS } from "@/data/majors/majors";
import type { ClusterSlug } from "@/data/majors/layout";
import type {
  AiExposure,
  Bilingual,
  MajorDetail,
  MajorFigure,
  MajorSource,
} from "@/lib/majors/detail-wire";
import { arr, nonEmpty, num, obj, oneOf, opt, ContentError } from "./validate";

/**
 * The researched half of the majors map — `content/majors/<cluster>.json`, one
 * file per ISCED broad field, and this module is the only thing that opens one.
 *
 * The hand-authored corpus (`src/data/majors/majors.ts`) owns what a person
 * decided: the plate's name, where it sits, which subjects gate it, one honest
 * line about what you study. This owns what somebody looked up: what the field
 * pays, how many of its graduates are in work, and how exposed that work is to
 * automation. Same split as `/job`, and for the same reason — a regenerated
 * answer must never be able to move a plate.
 *
 * ## One `import()` per cluster, resolved for the plate that was opened
 *
 * The barrel rule, `src/data/content-barrels.test.ts`: a static import of all
 * ten files would compile into one chunk that every route touching any part of
 * it loads whole. A reader opens one major at a time, so this opens one file —
 * and the panel gets the answer from `GET /api/majors/detail`, never from an
 * import, because the panel is a client component (content/README.md rule 2).
 *
 * ## The validator is the anti-fabrication gate
 *
 * Two sections of this page were deliberately left empty for a year, printing
 * "nothing invented is printed here", because an invented salary is the most
 * expensive thing this product can publish. Filling them means the checks that
 * make a printed number checkable have to be in the loader, not in a reviewer's
 * attention:
 *
 * 1. **Every figure cites a source by URL**, and that URL must be one of the
 *    file's own `sources` — a citation that names nothing is a URL, not a
 *    source.
 * 2. **Prose may only repeat numbers the figures already carry.** Every
 *    digit-run in a summary must appear in some figure's value, label or note,
 *    or in a source's title or year. `EUR 726` reported as "about EUR 700"
 *    reads identically and destroys the page; this is the check that catches
 *    it, and it is the same rule `kasb:validate` enforces against a dossier.
 * 3. **The English must not be the Uzbek.** A byte-identical pair is an
 *    untranslated answer, and the UZ/EN switch appearing to do nothing is how
 *    a reader learns the switch is broken.
 * 4. **Every id is a plate and every ISCED code matches the corpus**, so a
 *    renamed major fails a test rather than silently losing its numbers.
 */

/* ── Validators ────────────────────────────────────────────────────────── */

const httpsUrl = (v: unknown, p: string) => {
  const s = nonEmpty(v, p);
  if (!s.startsWith("https://")) throw new ContentError(p, "expected an https URL");
  return s;
};

const isoDate = (v: unknown, p: string) => {
  const s = nonEmpty(v, p);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new ContentError(p, "expected YYYY-MM-DD");
  return s;
};

/**
 * A researched answer is bilingual — a bare string is not accepted here.
 *
 * `Bilingual` allows one, because the hand-authored corpus is Uzbek-only until
 * research reaches it. This *is* the research, so a missing English half is a
 * half-written file rather than an earlier stage.
 */
const pair = (v: unknown, p: string): { uz: string; en: string } => {
  const o = obj({ uz: nonEmpty, en: nonEmpty })(v, p);
  if (o.uz.trim() === o.en.trim()) {
    throw new ContentError(p, "the English is byte-identical to the Uzbek");
  }
  return o;
};

/** Prose has a floor and a ceiling: a one-line answer and an essay both fail. */
function band(min: number, max: number) {
  return (v: unknown, p: string) => {
    const o = pair(v, p);
    for (const [lang, text] of Object.entries(o)) {
      const words = text.trim().split(/\s+/).length;
      if (words < min || words > max) {
        throw new ContentError(`${p}.${lang}`, `expected ${min}–${max} words, got ${words}`);
      }
    }
    return o;
  };
}

const figure = obj({
  label: pair,
  value: nonEmpty,
  note: opt(pair),
  sourceUrl: httpsUrl,
});

const source = obj({
  publisher: nonEmpty,
  title: nonEmpty,
  year: num,
  url: httpsUrl,
});

const EXPOSURE = ["low", "moderate", "high"] as const;

const detail = obj({
  id: nonEmpty,
  isced: nonEmpty,
  earnings: obj({ summary: band(30, 110), figures: arr(figure) }),
  ai: obj({
    exposure: oneOf(EXPOSURE),
    summary: band(30, 110),
    exposed: arr(band(2, 20)),
    durable: arr(band(2, 20)),
    figures: arr(figure),
  }),
  sources: arr(source),
  updated: isoDate,
});

const file = obj({ cluster: nonEmpty, majors: (v: unknown, p: string) => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    throw new ContentError(p, "expected an object keyed by major id");
  }
  return v as Record<string, unknown>;
} });

/* ── The rules a shape cannot carry ────────────────────────────────────── */

const text = (b: Bilingual): string => (typeof b === "string" ? b : `${b.uz} ${b.en}`);

/** Every run of digits, with separators dropped: `$61,470` → `61470`. */
function numbers(s: string): string[] {
  return [...s.replace(/[\s,](?=\d)/g, "").matchAll(/\d+(?:\.\d+)?/g)].map((m) => m[0]);
}

/**
 * Numbers a summary is allowed to print: whatever its own figures and the
 * file's citations already carry.
 *
 * Deliberately generous about *where* the number comes from — a figure's note,
 * a source's title ("Education at a Glance 2024"), a year — because the check
 * is aimed at a figure appearing out of nowhere, not at an author mentioning
 * the edition they read it in.
 */
function permitted(figures: MajorFigure[], sources: MajorSource[]): Set<string> {
  const out = new Set<string>();
  for (const f of figures) {
    for (const part of [f.value, text(f.label), f.note ? text(f.note) : ""]) {
      for (const n of numbers(part)) out.add(n);
    }
  }
  for (const s of sources) {
    out.add(String(s.year));
    for (const n of numbers(s.title)) out.add(n);
  }
  return out;
}

function checkProse(
  summary: Bilingual,
  figures: MajorFigure[],
  sources: MajorSource[],
  path: string,
): void {
  const allowed = permitted(figures, sources);
  for (const n of numbers(text(summary))) {
    if (!allowed.has(n)) {
      throw new ContentError(
        path,
        `prints "${n}", which no figure on this plate and no source carries`,
      );
    }
  }
}

function checkCited(figures: MajorFigure[], sources: MajorSource[], path: string): void {
  const urls = new Set(sources.map((s) => s.url));
  figures.forEach((f, i) => {
    if (!urls.has(f.sourceUrl)) {
      throw new ContentError(`${path}[${i}].sourceUrl`, `"${f.sourceUrl}" is not in sources`);
    }
  });
}

/* ── The registry ──────────────────────────────────────────────────────── */

/**
 * One `import()` per cluster. Explicit, so a typo is a build error and a file
 * nobody registered is a test failure rather than a section that silently
 * stays empty.
 */
const FILES: Record<ClusterSlug, () => Promise<{ default: unknown }>> = {
  engineering: () => import("@content/majors/engineering.json"),
  ict: () => import("@content/majors/ict.json"),
  science: () => import("@content/majors/science.json"),
  agriculture: () => import("@content/majors/agriculture.json"),
  business: () => import("@content/majors/business.json"),
  arts: () => import("@content/majors/arts.json"),
  social: () => import("@content/majors/social.json"),
  services: () => import("@content/majors/services.json"),
  health: () => import("@content/majors/health.json"),
  education: () => import("@content/majors/education.json"),
};

export const CLUSTER_FILES = Object.keys(FILES) as ClusterSlug[];

const CLUSTER_OF = new Map(MAJORS.map((m) => [m.id, m.cluster]));
const ISCED_OF = new Map(MAJORS.map((m) => [m.id, m.isced]));

/** Parsed clusters, memoised per server instance — the files never change. */
const cache = new Map<ClusterSlug, Map<string, MajorDetail>>();

/**
 * Parse and check one cluster file. Exported for `majors.test.ts`, which
 * exercises each rule against a file built to break it — a guard nothing has
 * ever seen fail is a guard nobody knows works.
 */
export function parseMajorCluster(cluster: ClusterSlug, raw: unknown): Map<string, MajorDetail> {
  const where = `majors/${cluster}.json`;
  const parsed = file(raw, where);
  if (parsed.cluster !== cluster) {
    throw new ContentError(`${where}.cluster`, `says "${parsed.cluster}"`);
  }

  const out = new Map<string, MajorDetail>();
  for (const [id, value] of Object.entries(parsed.majors)) {
    const path = `${where}.majors.${id}`;
    const d = detail(value, path) as MajorDetail;

    if (d.id !== id) throw new ContentError(`${path}.id`, `says "${d.id}"`);
    if (CLUSTER_OF.get(id) !== cluster) {
      throw new ContentError(path, `no major "${id}" in the ${cluster} section`);
    }
    if (ISCED_OF.get(id) !== d.isced) {
      throw new ContentError(
        `${path}.isced`,
        `says ${d.isced}, the corpus says ${ISCED_OF.get(id)}`,
      );
    }
    if (d.earnings.figures.length === 0) {
      throw new ContentError(`${path}.earnings.figures`, "an earnings section with no figure is prose");
    }
    if (d.ai.exposed.length === 0 || d.ai.durable.length === 0) {
      throw new ContentError(
        `${path}.ai`,
        "name both what is exposed and what is not — a verdict on a whole job is not an answer",
      );
    }
    checkCited(d.earnings.figures, d.sources, `${path}.earnings.figures`);
    checkCited(d.ai.figures, d.sources, `${path}.ai.figures`);
    checkProse(d.earnings.summary, d.earnings.figures, d.sources, `${path}.earnings.summary`);
    checkProse(d.ai.summary, d.ai.figures, d.sources, `${path}.ai.summary`);

    out.set(id, d);
  }
  return out;
}

async function loadCluster(cluster: ClusterSlug): Promise<Map<string, MajorDetail>> {
  const hit = cache.get(cluster);
  if (hit) return hit;
  const mod = await FILES[cluster]();
  const parsed = parseMajorCluster(cluster, mod.default);
  cache.set(cluster, parsed);
  return parsed;
}

/**
 * One major's researched half, or `null` where nothing has been researched.
 *
 * `null` is a normal answer and the panel prints it as "this fills in from
 * research" — the same honest empty the section has shown since it shipped.
 */
export async function getMajorDetail(id: string): Promise<MajorDetail | null> {
  const cluster = CLUSTER_OF.get(id);
  if (!cluster) return null;
  const byId = await loadCluster(cluster);
  return byId.get(id) ?? null;
}

/** Every researched major in one cluster. Used by the tests and the CLI. */
export async function getClusterDetails(cluster: ClusterSlug): Promise<MajorDetail[]> {
  return [...(await loadCluster(cluster)).values()];
}

/**
 * How much of the map is researched. Derived, never typed — content/README.md
 * rule 4.
 */
export async function getMajorDetailStats(): Promise<{
  researched: number;
  total: number;
  sources: number;
}> {
  const all = (await Promise.all(CLUSTER_FILES.map(getClusterDetails))).flat();
  return {
    researched: all.length,
    total: MAJORS.length,
    sources: new Set(all.flatMap((d) => d.sources.map((s) => s.url))).size,
  };
}

export type { AiExposure, MajorDetail, MajorFigure, MajorSource };
