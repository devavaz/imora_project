// The one definition of a researched university record, shared by every step
// of the pipeline: `uni-research.mjs` validates the model's answer with it,
// `uni-index.mjs` refuses to fold a file that fails it, and `uni-validate.mjs`
// re-checks what is on disk. The app-side twin is `src/lib/content/
// universities.ts`, which validates again at load — a script and a loader that
// disagree is how a corpus ships a field the page cannot read.
//
// The checks here are the ones that catch a *plausible* wrong answer, not a
// malformed one. A model asked for a tuition figure will happily return the
// domestic fee, last year's deadline, or a band of 10.5; JSON.parse is happy
// with all three.

import ISCED_CODES from "../lib/isced-codes.json" with { type: "json" };
import ADMISSION_PACKAGES from "../../src/data/kasb/admission-map.json" with { type: "json" };

/**
 * The field-of-education codes the majors map can resolve, frozen from the
 * corpus by `npm run majors:isced-index`.
 *
 * A programme carries one so that `/majors` can answer "which universities
 * teach this" — see `src/lib/majors/universities.ts`. It is deliberately *not*
 * in `CITED_FIELDS`: an ISCED classification is a judgement about a taxonomy,
 * not a figure the university publishes, so demanding a citation on the
 * university's own domain would be demanding evidence that does not exist. It
 * is checked against this list instead, which is the only check that means
 * anything — a code nothing on the map carries joins to nothing and would sit
 * in the corpus looking correct forever.
 */
export const MAPPED_ISCED = new Set(ISCED_CODES.map((r) => r.code));

/** One line per code for a prompt: `0613 — Software engineering / Data science`. */
export function iscedMenu() {
  return ISCED_CODES.map((r) => `${r.code} — ${r.majors.join(" / ")}`).join("\n");
}

/** Country codes the flag set and the list filter already know. */
export const COUNTRY_CODES = [
  "it", "ch", "de", "gb", "kr", "tr", "us", "ca", "au", "at", "pl", "hu",
  "cn", "jp", "nl", "fr", "es", "ie", "cz", "lv", "lt", "ae", "my", "fi",
  "se", "hk", "tw", "nz", "no", "sg", "dk", "be", "sa",
];

/**
 * The admission package each country's rows link to ("How to apply to Japan").
 *
 * Derived from the country code rather than carried per target, because every
 * one of the 33 countries the list supports is already sold as a package and a
 * target list edited by hand had 24 entries with the field simply left off —
 * which costs those rows the only link there is from the list into the paid
 * product, silently and only in the expanded row.
 */
export function packageSlugFor(country) {
  return ADMISSION_PACKAGES[String(country || "").toLowerCase()]?.slug ?? null;
}

export const SOURCE_FIELDS = [
  "band", "altProof", "tuition", "scholarship", "living", "deadline", "intake", "language",
  "acceptance", "programs",
];

/** Figures nobody should publish without a citation. */
export const CITED_FIELDS = ["band", "tuition", "deadline"];

/**
 * The two levels the corpus carries, and the suffix each record id ends in.
 *
 * A university is two records, not one: its bachelor's and master's entry
 * bands, fees and deadlines are separate figures on separate pages, and the
 * list compares a column down its length. `tum-ba` and `tum-ma` are therefore
 * different rows with their own citations, and the file name is the id.
 */
export const LEVELS = {
  bachelor: { suffix: "ba", label: "bachelor's" },
  master: { suffix: "ma", label: "master's" },
};

/** `tum-ma` → `{ target: "tum", level: "master" }`; null if it is neither. */
export function splitRecordId(id) {
  for (const [level, { suffix }] of Object.entries(LEVELS)) {
    if (id.endsWith(`-${suffix}`)) return { target: id.slice(0, -suffix.length - 1), level };
  }
  return null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[a-z0-9-]+$/;

class Reject extends Error {}

function fail(msg) {
  throw new Reject(msg);
}

function str(value, name, { max = 200 } = {}) {
  if (typeof value !== "string" || value.trim() === "") fail(`${name} must be a non-empty string`);
  if (value.length > max) fail(`${name} is longer than ${max} characters`);
  return value.trim();
}

/**
 * A programme, in either of the two shapes the corpus carries.
 *
 * The nineteen records researched before the majors join existed wrote a bare
 * string, and they stay valid: a name with no code is a programme we have not
 * classified, which joins to nothing and is honest about it. New research
 * writes `{ name, isced }`. Same accept-both migration `validate.mjs` runs for
 * a TTS script's `speakers`/`voices`, and for the same reason — a corpus that
 * has to be rewritten in one go is a corpus that does not get migrated.
 */
function programArray(value, name, { max = 12 } = {}) {
  if (!Array.isArray(value)) fail(`${name} must be an array`);
  if (value.length > max) fail(`${name} has more than ${max} entries`);
  return value.map((v, i) => {
    const at = `${name}[${i}]`;
    if (typeof v === "string") return { name: str(v, at, { max: 80 }) };
    if (typeof v !== "object" || v === null || Array.isArray(v)) {
      fail(`${at} must be a string or { name, isced }`);
    }
    for (const key of Object.keys(v)) {
      if (key !== "name" && key !== "isced") fail(`${at} has unknown field "${key}"`);
    }
    const out = { name: str(v.name, `${at}.name`, { max: 80 }) };
    if (v.isced != null) {
      const code = str(v.isced, `${at}.isced`, { max: 4 });
      if (!MAPPED_ISCED.has(code)) {
        fail(
          `${at}.isced "${code}" is not a field the majors map carries — ` +
            `omit it if this programme has no plate, or run npm run majors:isced-index`,
        );
      }
      out.isced = code;
    }
    return out;
  });
}

function strArray(value, name, { max = 12 } = {}) {
  if (!Array.isArray(value)) fail(`${name} must be an array`);
  if (value.length > max) fail(`${name} has more than ${max} entries`);
  return value.map((v, i) => str(v, `${name}[${i}]`, { max: 80 }));
}

function num(value, name, { min, max, integer = false }) {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(`${name} must be a number`);
  if (integer && !Number.isInteger(value)) fail(`${name} must be a whole number`);
  if (min != null && value < min) fail(`${name} must be at least ${min}`);
  if (max != null && value > max) fail(`${name} must be at most ${max}`);
  return value;
}

/* The limit applies to the STORED form, which is what the next validate run
   reads. `new URL` percent-encodes non-ASCII paths — a Korean PDF name
   triples in length — so a 390-character link passed here, was written back
   at 415, and the same validator then rejected its own output. 1000 still
   refuses a pasted blob; it does not refuse a real university's file link. */
const URL_MAX = 1000;

function url(value, name, { host } = {}) {
  const raw = str(value, name, { max: URL_MAX });
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return fail(`${name} is not a URL`);
  }
  if (parsed.protocol !== "https:") fail(`${name} must be https`);
  if (host && !sameSite(parsed.hostname, host)) {
    fail(`${name} must be on ${host} (got ${parsed.hostname})`);
  }
  const out = parsed.toString();
  if (out.length > URL_MAX) fail(`${name} is longer than ${URL_MAX} characters once encoded`);
  return out;
}

/** `www.tum.de` and `tum.de` are the same site; `tum.de.agency.uz` is not. */
export function sameSite(hostname, host) {
  const a = hostname.replace(/^www\./, "").toLowerCase();
  const b = String(host).replace(/^www\./, "").toLowerCase();
  return a === b || a.endsWith(`.${b}`);
}

/**
 * Validate one researched record.
 *
 * `domain` is the university's official host from the target list. Citations
 * for the three load-bearing figures must live on it: a fee copied off a
 * study-abroad agency is exactly the failure this corpus exists to replace,
 * and it is indistinguishable from a good answer without this check.
 */
export function validateRecord(value, { domain, requireSources = true } = {}) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail("record must be an object");
  }
  const r = value;

  const known = new Set([
    "id", "name", "city", "country", "type", "level", "band", "englishNote", "altProof",
    "tuition", "scholarship", "livingUsd", "deadline", "rounds", "intake", "language",
    "acceptance", "programs", "packageSlug", "website", "sources", "updated",
  ]);
  for (const key of Object.keys(r)) {
    if (!known.has(key)) fail(`unknown field "${key}"`);
  }

  const out = {
    id: str(r.id, "id", { max: 60 }),
    name: str(r.name, "name"),
    city: str(r.city, "city", { max: 80 }),
    country: str(r.country, "country", { max: 2 }).toLowerCase(),
    type: str(r.type, "type", { max: 10 }),
    level: str(r.level, "level", { max: 10 }),
    /* null when the university publishes no IELTS number at all — "CEFR B2",
       "adequate English" — and then `englishNote` says what it does ask. Such
       a row still cites the page for "band": the claim is "this is what they
       require", and that claim needs a source like any figure. */
    band: r.band == null ? null : num(r.band, "band", { min: 4, max: 9 }),
    englishNote: r.englishNote == null ? null : str(r.englishNote, "englishNote", { max: 80 }),
    altProof: strArray(r.altProof ?? [], "altProof"),
    tuition: null,
    scholarship: null,
    livingUsd: num(r.livingUsd, "livingUsd", { min: 50, max: 5000 }),
    deadline: str(r.deadline, "deadline", { max: 10 }),
    intake: str(r.intake, "intake", { max: 60 }),
    language: str(r.language, "language", { max: 80 }),
    acceptance: r.acceptance == null ? null : num(r.acceptance, "acceptance", { min: 1, max: 100 }),
    programs: programArray(r.programs ?? [], "programs"),
    website: url(r.website, "website", { host: domain }),
    sources: [],
    updated: r.updated ? str(r.updated, "updated", { max: 10 }) : null,
  };

  if (!ID.test(out.id)) fail("id must be lowercase letters, digits and hyphens");
  if (!(out.level in LEVELS)) fail('level must be "bachelor" or "master"');
  /* The id carries the level, so a record cannot disagree with its own file
     name — the one way two levels of the same university overwrite each other. */
  const split = splitRecordId(out.id);
  if (!split) fail(`id must end in -${LEVELS.bachelor.suffix} or -${LEVELS.master.suffix}`);
  else if (split.level !== out.level) fail(`id "${out.id}" does not match level "${out.level}"`);
  if (!COUNTRY_CODES.includes(out.country)) fail(`country "${out.country}" is not a supported code`);
  if (out.type !== "public" && out.type !== "private") fail('type must be "public" or "private"');
  if (out.band != null && out.band * 2 !== Math.round(out.band * 2)) {
    fail("band must be a whole or half point");
  }
  if (out.band == null && !out.englishNote) fail("band is null, so englishNote must say what is required");
  if (out.band != null) out.englishNote = null;
  if (!ISO_DATE.test(out.deadline)) fail("deadline must be YYYY-MM-DD");
  /* Every round of the published cycle — optional, because records researched
     before rounds were collected carry only `deadline`. When present,
     `deadline` must be one of them: two date fields that disagree would put
     one date in the column and another in the round list. */
  if (r.rounds != null) {
    if (!Array.isArray(r.rounds) || r.rounds.length === 0) fail("rounds must be a non-empty array");
    out.rounds = r.rounds.map((round, i) => {
      if (typeof round !== "object" || round === null) fail(`rounds[${i}] must be an object`);
      const name = str(round.name, `rounds[${i}].name`, { max: 80 });
      const deadline = str(round.deadline, `rounds[${i}].deadline`, { max: 10 });
      if (!ISO_DATE.test(deadline)) fail(`rounds[${i}].deadline must be YYYY-MM-DD`);
      return { name, deadline };
    });
    out.rounds.sort((a, b) => a.deadline.localeCompare(b.deadline));
    if (!out.rounds.some((round) => round.deadline === out.deadline)) {
      fail(`deadline ${out.deadline} is not one of the rounds`);
    }
  }
  if (out.programs.length < 2) fail("programs needs at least 2 entries");

  /* A deadline in the past is the single most common bad answer: the model
     finds an archived intake page and reports it as current. */
  /* The window reaches back a year because a closed cycle is now a valid
     answer — the page rolls its first round forward and labels it expected. */
  const year = Number(out.deadline.slice(0, 4));
  const thisYear = new Date().getUTCFullYear();
  if (year < thisYear - 1 || year > thisYear + 3) {
    fail(`deadline ${out.deadline} is outside ${thisYear - 1}–${thisYear + 3} — find the latest intake`);
  }

  if (typeof r.tuition !== "object" || r.tuition === null) fail("tuition must be an object");
  out.tuition = {
    usd: num(r.tuition.usd, "tuition.usd", { min: 0, max: 100_000 }),
    local: str(r.tuition.local, "tuition.local", { max: 40 }),
  };

  if (r.scholarship != null) {
    if (typeof r.scholarship !== "object" || Array.isArray(r.scholarship)) {
      fail("scholarship must be null or an object");
    }
    out.scholarship = {
      name: str(r.scholarship.name, "scholarship.name", { max: 120 }),
      local: str(r.scholarship.local, "scholarship.local", { max: 60 }),
      usd: num(r.scholarship.usd, "scholarship.usd", { min: 0, max: 100_000 }),
      coveragePercent: num(r.scholarship.coveragePercent, "scholarship.coveragePercent", {
        min: 1,
        max: 100,
        integer: true,
      }),
    };
  }

  if (r.packageSlug != null) out.packageSlug = str(r.packageSlug, "packageSlug", { max: 40 });

  if (!Array.isArray(r.sources)) fail("sources must be an array");
  out.sources = r.sources.map((s, i) => {
    if (typeof s !== "object" || s === null) fail(`sources[${i}] must be an object`);
    const fields = strArray(s.fields ?? [], `sources[${i}].fields`);
    for (const f of fields) {
      if (!SOURCE_FIELDS.includes(f)) fail(`sources[${i}].fields has unknown field "${f}"`);
    }
    if (fields.length === 0) fail(`sources[${i}].fields must say what the page backs`);
    return {
      fields,
      title: str(s.title, `sources[${i}].title`, { max: 160 }),
      url: url(s.url, `sources[${i}].url`),
      checked: str(s.checked, `sources[${i}].checked`, { max: 10 }),
    };
  });
  for (const s of out.sources) {
    if (!ISO_DATE.test(s.checked)) fail("source.checked must be YYYY-MM-DD");
  }

  if (requireSources) {
    for (const field of CITED_FIELDS) {
      const backing = out.sources.filter((s) => s.fields.includes(field));
      if (backing.length === 0) fail(`no source cited for "${field}"`);
      if (domain && !backing.some((s) => sameSite(new URL(s.url).hostname, domain))) {
        fail(`"${field}" is cited only off-site — one source must be on ${domain}`);
      }
    }
    if (out.scholarship) {
      const backing = out.sources.filter((s) => s.fields.includes("scholarship"));
      if (backing.length === 0) fail('no source cited for "scholarship"');
      if (domain && !backing.some((s) => sameSite(new URL(s.url).hostname, domain))) {
        fail(`"scholarship" is cited only off-site — one source must be on ${domain}`);
      }
    }
  }

  return out;
}

/** Reduce a record to what ships in the index, in a stable key order. */
export function toIndexRow(record) {
  const row = {
    id: record.id,
    name: record.name,
    city: record.city,
    country: record.country,
    type: record.type,
    level: record.level,
    band: record.band,
    ...(record.englishNote ? { englishNote: record.englishNote } : {}),
    altProof: record.altProof,
    tuition: record.tuition,
    scholarship: record.scholarship,
    livingUsd: record.livingUsd,
    deadline: record.deadline,
    ...(record.rounds ? { rounds: record.rounds } : {}),
    intake: record.intake,
    language: record.language,
    acceptance: record.acceptance,
    programs: record.programs,
    website: record.website,
    sources: record.sources,
  };
  if (record.packageSlug) row.packageSlug = record.packageSlug;
  if (record.updated) row.updated = record.updated;
  return row;
}
