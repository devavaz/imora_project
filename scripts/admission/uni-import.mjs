// Take an answer pasted out of the Gemini web app and turn it into validated
// university records.
//
//   node scripts/admission/uni-import.mjs <file...>        # or: … < answer.txt
//   node scripts/admission/uni-import.mjs answer.txt --force
//   node scripts/admission/uni-import.mjs answer.txt --dry-run
//
// Input   whatever was copied out of the chat: a ```json fence, a bare array, a
//         single object, or several of any of those in one file, with prose
//         around them.
// Output  content/admission/universities/<id>.json, one per accepted record
// Then    npm run uni:build
//
// ## The validator is the whole point
//
// A record that arrives this way went through a browser and a person, not
// through `runResearchJson`'s retry loop — so nothing upstream has checked it.
// This script therefore runs the *same* `validateRecord` against the *same*
// target domain the CLI path uses, and writes nothing that fails: a fee cited
// to an agency, a deadline from a closed intake, an ISCED code the majors map
// does not carry, an id that names a university not on the target list. A
// rejection prints the reason so the next chat turn can be "fix these three".
//
// Two things are repaired rather than rejected, both of which the model gets
// wrong often enough to be noise rather than signal: "livingUsd" written into a
// source's `fields` where the label is "living", and a missing `packageSlug` /
// `updated`, which the target list and the clock already know.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseArgs, readJson, today, writeJson } from "../lib/opencode.mjs";
import { COUNTRY_CODES, splitRecordId, sameSite, validateRecord } from "./uni-schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const TARGETS = path.join(HERE, "uni-targets.json");
const OUT_DIR = path.join(ROOT, "content/admission/universities");

const args = parseArgs(process.argv.slice(2));
const files = args.rest.filter((a) => !a.startsWith("--"));

const targets = readJson(TARGETS, { targets: [] }).targets ?? [];
const targetById = new Map(targets.map((t) => [t.id, t]));
const targetByDomain = new Map(targets.map((t) => [normalizeDomain(t.domain), t]));

/**
 * Hosts that are never a university, however confidently a record names one.
 *
 * The open prompt (`uni-prompt.mjs --open`) lets the model choose the
 * universities, which means it also chooses the `domain` every citation is
 * checked against — and a record that declares an aggregator as its own domain
 * passes the on-domain check trivially, since the fee really is on that page.
 * That is the one hole self-declared provenance opens, and this list is the
 * patch: the domain must look like a university's, not like the places a fee
 * gets copied to. It is a floor, not a guarantee — a new target is printed for
 * review either way.
 */
const NOT_A_UNIVERSITY = [
  "wikipedia.org", "topuniversities.com", "timeshighereducation.com", "shanghairanking.com",
  "usnews.com", "studyportals.com", "mastersportal.com", "bachelorsportal.com",
  "studyabroad.com", "studyineurope.eu", "study.eu", "hotcoursesabroad.com", "idp.com",
  "britishcouncil.org", "daad.de", "campusfrance.org", "educations.com", "unipage.net",
  "keystoneacademic.com", "erudera.com", "leverageedu.com", "shiksha.com", "collegedunia.com",
  "facebook.com", "linkedin.com", "youtube.com", "instagram.com", "medium.com", "quora.com",
  "reddit.com", "google.com", "chatgpt.com", "gemini.google.com",
];

function normalizeDomain(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
}

/**
 * Turn a record for a university nobody has curated into a target, or reject it.
 *
 * Matching by DOMAIN before id is what stops the corpus growing two rows for
 * one university: the model slugs the same institution `tudublin` one run and
 * `tud` the next, and only the domain is stable. Where a domain is already
 * known, the record is re-filed under the id that target already has — the
 * file name is the id, so a second slug would be a second row of the same
 * university sitting beside itself in the list.
 */
function resolveTarget(record, id, split) {
  const known = targetById.get(split.target);
  if (known) return { target: known, id };

  const domain = normalizeDomain(record.domain || safeHost(record.website));
  if (!domain || !domain.includes(".")) {
    return { error: 'no usable "domain" — give the university\'s official host, e.g. "unibo.it"' };
  }
  if (NOT_A_UNIVERSITY.some((bad) => sameSite(domain, bad))) {
    return { error: `"${domain}" is an aggregator or a social site, not a university's own domain` };
  }

  const byDomain = targetByDomain.get(domain);
  if (byDomain) {
    /* Same university, different slug. Re-file it under the id the list
       already uses rather than shipping the same institution twice. */
    const refiled = `${byDomain.id}-${split.level === "master" ? "ma" : "ba"}`;
    return { target: byDomain, id: refiled, renamedFrom: id };
  }

  const country = String(record.country || "").toLowerCase();
  if (!COUNTRY_CODES.includes(country)) {
    return { error: `country "${record.country}" is not one this list supports` };
  }
  if (!record.name || !record.city) return { error: "a new university needs both name and city" };

  return {
    target: {
      id: split.target,
      name: String(record.name),
      city: String(record.city),
      country,
      domain,
    },
    id,
    isNew: true,
  };
}

function safeHost(url) {
  try {
    return new URL(String(url)).hostname;
  } catch {
    return "";
  }
}

function readInput() {
  if (files.length) return files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  if (process.stdin.isTTY) {
    console.error("usage: node scripts/admission/uni-import.mjs <file...>   (or pipe the answer in)");
    process.exit(1);
  }
  return fs.readFileSync(0, "utf8");
}

/**
 * Pull every JSON value out of a chat answer.
 *
 * Fenced blocks first, because that is what the prompt asks for and what the
 * copy button gives you. If there are none — the answer was pasted without its
 * fence, or the model dropped it — scan the raw text for balanced `[`/`{`
 * spans instead, so a copy that lost its formatting still imports. Strings are
 * tracked while scanning: a `}` inside a title or a URL is not a brace.
 */
function extractJson(text) {
  const found = [];
  const fences = [...text.matchAll(/```(?:json|jsonc)?\s*\n([\s\S]*?)```/g)].map((m) => m[1]);
  const bodies = fences.length ? fences : [text];

  for (const body of bodies) {
    let i = 0;
    while (i < body.length) {
      const ch = body[i];
      if (ch !== "[" && ch !== "{") {
        i += 1;
        continue;
      }
      const end = matchSpan(body, i);
      if (end === -1) break;
      const slice = body.slice(i, end + 1);
      try {
        found.push(JSON.parse(slice));
        i = end + 1;
        continue;
      } catch {
        /* Not a value on its own — most often the opening brace of an object
           inside an array we are about to reach. Step past it and keep going. */
        i += 1;
      }
    }
  }
  return found;
}

function matchSpan(s, start) {
  const open = s[start];
  const close = open === "[" ? "]" : "}";
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < s.length; i += 1) {
    const c = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === open) depth += 1;
    else if (c === close) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const raw = readInput();
const values = extractJson(raw).flatMap((v) => (Array.isArray(v) ? v : [v]));
const records = values.filter((v) => v && typeof v === "object" && !Array.isArray(v) && v.id);

if (records.length === 0) {
  console.error(
    "No records found in the input. Expected a ```json block holding an array of record objects" +
      " (or at least one object with an \"id\").",
  );
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const stats = { written: 0, skipped: 0, rejected: 0, unavailable: 0 };
const seen = new Set();
const discovered = [];

for (const value of records) {
  const id = String(value.id);
  if (seen.has(id)) continue;
  seen.add(id);

  const split = splitRecordId(id);
  if (!split) {
    stats.rejected += 1;
    console.warn(`✗ ${id} — id must end in -ba or -ma`);
    continue;
  }

  if (typeof value.unavailable === "string") {
    stats.unavailable += 1;
    console.warn(`· ${id} — not published: ${value.unavailable}`);
    continue;
  }

  const resolved = resolveTarget(value, id, split);
  if (resolved.error) {
    stats.rejected += 1;
    console.warn(`✗ ${id} — ${resolved.error}`);
    continue;
  }
  const { target } = resolved;
  const outId = resolved.id;
  if (resolved.renamedFrom) {
    console.log(`  ${resolved.renamedFrom} → ${outId} (${target.domain} is already on the list)`);
    value.id = outId;
  }

  /* The record key is "livingUsd", the source-field label is "living"; models
     copy the former into the latter often enough that the CLI runner folds it
     too, and a retry spent on it buys nothing. */
  if (Array.isArray(value.sources)) {
    for (const src of value.sources) {
      if (src && Array.isArray(src.fields)) {
        src.fields = src.fields.map((f) => (f === "livingUsd" ? "living" : f));
      }
    }
  }

  /* "domain" is how an open-mode answer states what its own citations must sit
     on. It is scaffolding for this step, not a field of the record — the schema
     rejects it — so it is read and removed before validation. */
  delete value.domain;

  let record;
  try {
    record = validateRecord(value, { domain: target.domain });
    if (record.level !== split.level) throw new Error(`level must be "${split.level}" for id "${outId}"`);
    if (!sameSite(new URL(record.website).hostname, target.domain)) {
      throw new Error(`website is not on ${target.domain} — a record must link its own university`);
    }
    /* The schema's window allows a date earlier this year — stale in the
       corpus, but plainly wrong at research time: the answer came off an
       archived intake page. */
    if (record.deadline < today()) {
      throw new Error(
        `deadline ${record.deadline} has already passed (today is ${today()})` +
          " — ask for the NEXT application deadline",
      );
    }
  } catch (err) {
    stats.rejected += 1;
    console.warn(`✗ ${id} — ${err.message || err}`);
    continue;
  }

  const file = path.join(OUT_DIR, `${outId}.json`);
  if (!args.force && fs.existsSync(file)) {
    stats.skipped += 1;
    console.log(`· ${outId} — already on disk (use --force to replace)`);
    continue;
  }

  if (target.packageSlug && !record.packageSlug) record.packageSlug = target.packageSlug;
  record.updated = record.updated || today();

  /* Registered before the dry-run bail, so a university arriving twice in one
     answer — its bachelor's record and its master's — is new once and known
     the second time, in a dry run exactly as in a real one. The list is only
     written to disk when something was actually written. */
  if (resolved.isNew) {
    targets.push(target);
    targetById.set(target.id, target);
    targetByDomain.set(normalizeDomain(target.domain), target);
    discovered.push(target);
  }

  if (args.dryRun) {
    console.log(
      `· ${outId} — would write${resolved.isNew ? " + add target" : ""}` +
        ` (IELTS ${record.band}, ${record.tuition.local}, ${record.deadline})`,
    );
    continue;
  }

  writeJson(file, record);
  stats.written += 1;
  console.log(
    `${resolved.isNew ? "+" : "✓"} ${outId} — IELTS ${record.band}, ${record.tuition.local},` +
      ` ${record.deadline} (${record.sources.length} sources)` +
      `${resolved.isNew ? ` — new target ${target.domain}` : ""}`,
  );
}

if (discovered.length && !args.dryRun) {
  /* Sorted so the file stays a readable diff — the whole reason discovery is
     kept in a checked-in list rather than derived on the fly. */
  targets.sort((a, b) => a.country.localeCompare(b.country) || a.id.localeCompare(b.id));
  writeJson(TARGETS, { targets });
  console.log(
    `\n${discovered.length} new target(s) added to uni-targets.json — review the diff:` +
      `\n${discovered.map((t) => `  ${t.id}  ${t.name} (${t.domain})`).join("\n")}`,
  );
}

console.log(
  `\ndone: ${stats.written} written, ${stats.skipped} skipped, ${stats.rejected} rejected,` +
    ` ${stats.unavailable} unpublished`,
);
if (stats.written > 0) console.log("next: npm run uni:build");
if (stats.rejected > 0) {
  console.log("rejected records were NOT written — paste the reasons back into the chat and re-ask.");
  process.exitCode = 1;
}
