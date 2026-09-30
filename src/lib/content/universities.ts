import "server-only";

import index from "@content/admission/universities/index.json";
/* From `country-meta`, never from `country-flags`: that module is
   `"use client"`, and a value imported across the boundary arrives as a
   client reference, not the object — `"gb" in COUNTRIES` was `false` in the
   production build and this validator rejected every row in the corpus. */
import { isCountryCode } from "@/components/admission/country-meta";
import {
  toListRow,
  type SourceField,
  type UniListRow,
  type UniProgram,
  type UniRow,
  type UniSource,
} from "@/lib/admission/university-row";
import { isMappedIsced } from "@/data/majors/isced";
import { MOCK_UNIVERSITIES } from "@/data/admission/universities-mock";
import { arr, nonEmpty, num, obj, oneOf, opt, str, ContentError } from "./validate";
import { readDeadlineOverrides } from "@/lib/admission/deadline-overrides";
import { applyDeadlineOverride, todayIso } from "@/lib/admission/university-deadline";

/**
 * The researched university corpus — `content/admission/universities/`, one
 * file per university, folded into `index.json` by `npm run uni:index`, and
 * this module is the only thing that opens it.
 *
 * One static import rather than a per-file `import()`, because the screen it
 * feeds needs the whole corpus at once: `/admission/universities` filters and
 * sorts across every row in the browser, which is the entire argument for the
 * list over a card grid. The browser gets each row without its citations
 * (`getUniversityListRows`); those come one university at a time
 * (`getUniversitySources`), when its dialog opens.
 *
 * ## The sample fallback is the interesting part
 *
 * Until the pipeline has researched enough universities, the page still has to
 * render something — and the something it rendered before this loader existed
 * was `universities-mock.ts`, whose figures are *invented*. So the fallback is
 * not silent: `source: "sample"` travels with the rows, the page prints the
 * sample-data notice from it, and `robots.noindex` is set from it too.
 * Publishing an invented tuition figure as fact is the one failure this
 * feature cannot survive, and a boolean nobody has to remember to flip is the
 * only version of that guarantee worth having.
 *
 * The corpus wins as soon as it has any records at all; a partially researched
 * list is honest (every row it shows is cited) in a way a half-invented one
 * never is.
 */

const isoDate = (v: unknown, p: string) => {
  const s = nonEmpty(v, p);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new ContentError(p, "expected YYYY-MM-DD");
  return s;
};

const httpsUrl = (v: unknown, p: string) => {
  const s = nonEmpty(v, p);
  if (!s.startsWith("https://")) throw new ContentError(p, "expected an https URL");
  return s;
};

const countryCode = (v: unknown, p: string) => {
  const s = nonEmpty(v, p);
  if (!isCountryCode(s)) throw new ContentError(p, `unknown country code "${s}"`);
  return s;
};

const SOURCE_FIELDS = [
  "band",
  "altProof",
  "tuition",
  "scholarship",
  "living",
  "deadline",
  "intake",
  "language",
  "acceptance",
  "programs",
] as const;

const source = obj({
  fields: arr(oneOf(SOURCE_FIELDS)),
  title: nonEmpty,
  url: httpsUrl,
  checked: isoDate,
});

/**
 * A programme, in either shape the corpus carries: a bare name, or a name with
 * the ISCED-F code that joins it to the majors map.
 *
 * Normalised to the object form here so that nothing downstream — the list, the
 * search, the majors join — has to know two shapes existed. The code is checked
 * against the map's own codes rather than against a regex: a well-formed code
 * nothing on the map carries joins to nothing and would sit here looking
 * correct indefinitely. Same check `uni-schema.mjs` runs on the way in; this is
 * the second gate, the one a hand-edited file also has to pass.
 */
const program = (v: unknown, p: string): UniProgram => {
  if (typeof v === "string") return { name: nonEmpty(v, p) };
  const o = obj({ name: nonEmpty, isced: opt(str) })(v, p);
  if (o.isced === undefined) return { name: o.name };
  if (!isMappedIsced(o.isced)) {
    throw new ContentError(`${p}.isced`, `"${o.isced}" is not a field the majors map carries`);
  }
  return { name: o.name, isced: o.isced };
};

const band = (v: unknown, p: string) => {
  const n = num(v, p);
  if (n < 4 || n > 9) throw new ContentError(p, "band must be between 4 and 9");
  if (n * 2 !== Math.round(n * 2)) throw new ContentError(p, "band must be a whole or half point");
  return n;
};

const percent = (v: unknown, p: string) => {
  const n = num(v, p);
  if (!Number.isInteger(n) || n < 1 || n > 100) {
    throw new ContentError(p, "expected a whole percentage between 1 and 100");
  }
  return n;
};

const row = obj({
  id: nonEmpty,
  name: nonEmpty,
  city: nonEmpty,
  country: countryCode,
  type: oneOf(["public", "private"] as const),
  level: oneOf(["bachelor", "master"] as const),
  /* null when the university publishes no IELTS number — see `englishNote`. */
  band: (v: unknown, p: string) => (v == null ? null : band(v, p)),
  englishNote: opt(str),
  altProof: arr(nonEmpty),
  tuition: obj({ usd: num, local: nonEmpty }),
  scholarship: (v: unknown, p: string) =>
    v == null
      ? null
      : obj({ name: nonEmpty, usd: num, local: nonEmpty, coveragePercent: percent })(v, p),
  livingUsd: num,
  deadline: isoDate,
  rounds: opt(arr(obj({ name: nonEmpty, deadline: isoDate }))),
  intake: nonEmpty,
  language: nonEmpty,
  acceptance: (v: unknown, p: string) => (v === null ? null : num(v, p)),
  programs: arr(program),
  packageSlug: opt(str),
  website: httpsUrl,
  sources: arr(source),
  updated: opt(isoDate),
});

/**
 * A citation is only worth shipping if it names what it backs, so the three
 * load-bearing figures must each have one. The research script enforces this
 * too — this is the second gate, the one a hand-edited file also has to pass.
 */
const CITED: SourceField[] = ["band", "tuition", "deadline"];

function parseCorpus(): UniRow[] {
  const raw = index as unknown[];
  return raw.map((value, i) => {
    const path = `admission/universities/index.json[${i}]`;
    const parsed = row(value, path);
    for (const field of CITED) {
      if (!parsed.sources.some((s: UniSource) => s.fields.includes(field))) {
        throw new ContentError(path, `no source cited for "${field}"`);
      }
    }
    if (
      parsed.scholarship &&
      !parsed.sources.some((s: UniSource) => s.fields.includes("scholarship"))
    ) {
      throw new ContentError(path, 'no source cited for "scholarship"');
    }
    return parsed as UniRow;
  });
}

let cached: { rows: UniRow[]; source: "corpus" | "sample" } | null = null;

/**
 * Every university the list can show, with where each row came from.
 *
 * Memoised per server instance: the file is parsed once and the rows are
 * immutable.
 */
export function getUniversities(): { rows: UniRow[]; source: "corpus" | "sample" } {
  if (!cached) {
    const rows = parseCorpus();
    cached =
      rows.length > 0
        ? { rows, source: "corpus" }
        : {
            /* The fixture is bachelor's throughout and says so by omission —
               see its own header. Stamping the level here keeps `level`
               required on the type the page and the corpus share, instead of
               an optional field every consumer has to default. */
            rows: MOCK_UNIVERSITIES.map((r) => ({
              ...r,
              level: "bachelor" as const,
              scholarship: null,
              programs: r.programs.map((name) => ({ name })),
            })),
            source: "sample",
          };
  }
  return cached;
}

/**
 * The corpus with hand-set deadlines laid over it — what the page renders.
 *
 * A deadline is the only figure on a row that expires without anyone touching
 * it, so it is the only one an admin may repair between research runs; see
 * `lib/admission/deadline-overrides.ts` for why that repair is a store row and
 * not an edit to the JSON file.
 *
 * The citation moves with the date. An override carries the university page it
 * was read on, and that page *replaces* the deadline's entry in `sources`
 * rather than joining it — leaving the researched citation there would leave
 * the Sources list pointing at a page showing a different date, which is a
 * citation that no longer backs its own figure.
 *
 * Only `deadline` is touched. `updated` is deliberately left alone: it records
 * when the row was *researched*, and a hand-edit is not a research run.
 */
export async function getUniversitiesWithDeadlines(): Promise<{
  rows: UniRow[];
  source: "corpus" | "sample";
}> {
  const base = getUniversities();
  // The fixture is invented end to end; overriding one figure on it would
  // dress an invented row up as a maintained one.
  if (base.source === "sample") return base;

  const overrides = await readDeadlineOverrides();
  if (overrides.size === 0) return base;

  return {
    source: base.source,
    rows: base.rows.map((row) => {
      const o = overrides.get(row.id);
      if (!o) return row;
      return applyDeadlineOverride(row, {
        deadline: o.deadline,
        sourceUrl: o.sourceUrl,
        checked: todayIso(new Date(o.updatedAt || Date.now())),
      }) as UniRow;
    }),
  };
}

/**
 * The rows as the list ships them — overrides applied first, so a hand-set
 * deadline's replacement citation is counted in `sourceCount`, then trimmed
 * by `toListRow`. What `/api/admission/universities` returns and what the
 * page's free preview is cut from.
 */
export async function getUniversityListRows(): Promise<{
  rows: UniListRow[];
  source: "corpus" | "sample";
}> {
  const { rows, source } = await getUniversitiesWithDeadlines();
  return { rows: rows.map(toListRow), source };
}

/**
 * One row's citations, overrides applied — what the dialog's "Sources" list
 * fetches. `null` when no row has that id; `[]` for a sample row.
 */
export async function getUniversitySources(id: string): Promise<UniSource[] | null> {
  const { rows } = await getUniversitiesWithDeadlines();
  const row = rows.find((r) => r.id === id);
  return row ? (row.sources ?? []) : null;
}

/**
 * Counts for copy that would otherwise be typed by hand and drift.
 *
 * `total` counts rows and `universities` counts institutions, and they are
 * different numbers: a university researched at both levels is two rows. Page
 * copy that says "universities" must use the second, or researching master's
 * entry somewhere already listed would advertise a new university.
 */
export function getUniversityStats() {
  const { rows, source } = getUniversities();
  return {
    total: rows.length,
    universities: new Set(rows.map((r) => r.name)).size,
    countries: new Set(rows.map((r) => r.country)).size,
    source,
  };
}
