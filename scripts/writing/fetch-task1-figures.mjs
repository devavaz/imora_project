#!/usr/bin/env node
/**
 * Fetch the real figures behind the Writing Task 1 drills.
 *
 *   node scripts/writing/fetch-task1-figures.mjs            # fetch everything
 *   node scripts/writing/fetch-task1-figures.mjs --only=co2-per-capita
 *   node scripts/writing/fetch-task1-figures.mjs --dry-run  # print, write nothing
 *
 * Writes `src/data/drills/productive/task1-figures.json`: for every job in
 * `sources.mjs`, the values at the exact years a chart prints, plus the
 * publisher, the indicator code, the API URL and the date fetched.
 *
 * Two rules that are the whole point of the file:
 *
 *   - **A value is stored raw and rounded separately.** The chart prints the
 *     rounded one (a Task 1 chart never prints 4.80505795730085) and the raw
 *     one is what a re-fetch is compared against, so a source revising its
 *     back series is visible rather than silent.
 *   - **A missing year is an error, not a gap.** The API answers with `null`
 *     for a year it has no observation for, and a chart built on that would
 *     print a hole. The job fails and names the year.
 *
 * Re-run it whenever a chart is added or a source publishes a revision;
 * `task1-figures.test.ts` is what fails if the drill content drifts from
 * what this wrote.
 */

import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JOBS } from "./sources.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "../../src/data/drills/productive/task1-figures.json");
const API = "https://api.worldbank.org/v2";

const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--only="))?.slice(7);
const dryRun = args.includes("--dry-run");

/** Round the way a Task 1 chart prints: whole numbers above 20, one decimal below. */
function chartRound(v) {
  if (v === null || v === undefined) return null;
  return Math.abs(v) >= 20 ? Math.round(v) : Math.round(v * 10) / 10;
}

async function wb(indicator, countries, years) {
  const from = Math.min(...years);
  const to = Math.max(...years);
  const url = `${API}/country/${countries.join(";")}/indicator/${indicator}?date=${from}:${to}&format=json&per_page=2000`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${indicator}: HTTP ${res.status}`);
  const body = await res.json();
  if (!Array.isArray(body) || !Array.isArray(body[1])) {
    throw new Error(`${indicator}: ${body?.[0]?.message?.[0]?.value ?? "unexpected response"}`);
  }
  return { url, meta: body[0], rows: body[1] };
}

async function runJob(job) {
  const indicators = { value: job.indicator, ...(job.also ?? {}) };
  const series = {};
  const names = {};
  let indicatorName = "";
  let lastUpdated = "";
  const urls = [];

  for (const [key, code] of Object.entries(indicators)) {
    const { url, meta, rows } = await wb(code, job.countries, job.years);
    urls.push(url);
    lastUpdated = meta.lastupdated ?? lastUpdated;
    for (const row of rows) {
      const year = Number(row.date);
      if (!job.years.includes(year)) continue;
      const country = row.country.value;
      // Name the *primary* indicator. A job with `also` reads several codes,
      // and taking whichever landed last labelled the world water pie
      // "domestic" when its lead share is agriculture.
      if (key === "value") indicatorName = row.indicator.value;
      names[key] = row.indicator.value;
      series[country] ??= {};
      series[country][key] ??= {};
      series[country][key][year] = { raw: row.value, value: chartRound(row.value) };
    }
  }

  // A pie has to close. WDI publishes category shares that leave a small
  // unclassified remainder (France's electricity sources sum to 99.0, Brazil's
  // export categories to 98.6), and `PieSvg` prints each slice as its share of
  // whatever the values happen to total — so a chart built on 99 would label
  // its biggest slice 76% when the publisher says 75. The remainder is real
  // and published; the honest move is to compute it and draw it, never to
  // round the named slices up until they close.
  if (job.residual) {
    for (const [country, keys] of Object.entries(series)) {
      for (const year of job.years) {
        const named = Object.keys(indicators).reduce((sum, key) => sum + (keys[key]?.[year]?.raw ?? 0), 0);
        const rest = 100 - named;
        if (rest < -0.5) throw new Error(`${job.id}: ${country} ${year} shares sum to ${named.toFixed(1)}, over 100`);
        series[country][job.residual] ??= {};
        series[country][job.residual][year] = { raw: rest, value: chartRound(Math.max(rest, 0)), derived: "100 - sum of the named shares" };
      }
    }
  }

  // Slices too small to label get merged into one, and the merge happens here
  // rather than in the drill so the printed number is still something the
  // script wrote. France's 1.2% oil and 0.6% unclassified are each a sliver
  // no pie can print a label on; "Oil and other, 1.8%" is one readable slice
  // and is still traceable digit for digit.
  for (const [into, parts] of Object.entries(job.combine ?? {})) {
    for (const [country, keys] of Object.entries(series)) {
      for (const year of job.years) {
        const raw = parts.reduce((sum, key) => sum + (keys[key]?.[year]?.raw ?? 0), 0);
        series[country][into] ??= {};
        series[country][into][year] = { raw, value: chartRound(raw), derived: `${parts.join(" + ")}` };
      }
    }
  }

  // A hole in a chart is worse than a missing chart. Fail loudly and say where.
  const missing = [];
  for (const country of Object.keys(series)) {
    for (const key of Object.keys(indicators)) {
      if (key === job.residual) continue;
      for (const year of job.years) {
        if (series[country]?.[key]?.[year]?.value === null || series[country]?.[key]?.[year] === undefined) {
          missing.push(`${country} ${key} ${year}`);
        }
      }
    }
  }
  if (missing.length > 0) throw new Error(`${job.id}: no observation for ${missing.join(", ")}`);

  return {
    id: job.id,
    publisher: "World Bank",
    collection: "World Development Indicators",
    indicator: job.indicator,
    indicatorName,
    indicatorNames: Object.keys(indicators).length > 1 ? names : undefined,
    indicators: Object.keys(indicators).length > 1 ? indicators : undefined,
    countries: job.countries,
    years: job.years,
    residual: job.residual,
    combine: job.combine,
    lastUpdated,
    urls,
    note: job.note,
    series,
  };
}

const jobs = only ? JOBS.filter((j) => j.id === only) : JOBS;
if (jobs.length === 0) {
  console.error(`No job named "${only}". Known: ${JOBS.map((j) => j.id).join(", ")}`);
  process.exit(1);
}

const previous = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { figures: {} };
const figures = { ...previous.figures };
const failed = [];

for (const job of jobs) {
  try {
    const result = await runJob(job);
    // Report a revision rather than swallowing it: a back series that moved is
    // a fact about the source, and the drill prose may quote the old number.
    const before = previous.figures?.[job.id];
    if (before) {
      const changes = [];
      for (const [country, keys] of Object.entries(result.series)) {
        for (const [key, years] of Object.entries(keys)) {
          for (const [year, cell] of Object.entries(years)) {
            const was = before.series?.[country]?.[key]?.[year]?.value;
            if (was !== undefined && was !== cell.value) changes.push(`${country} ${key} ${year}: ${was} → ${cell.value}`);
          }
        }
      }
      if (changes.length > 0) console.log(`  ! revised: ${changes.join("; ")}`);
    }
    figures[job.id] = result;
    const n = Object.keys(result.series).length;
    console.log(`✓ ${job.id.padEnd(24)} ${n} ${n === 1 ? "entity" : "entities"} × ${job.years.length} years  (${result.indicatorName})`);
  } catch (err) {
    failed.push(job.id);
    console.error(`✗ ${job.id}: ${err.message}`);
  }
}

if (dryRun) {
  console.log("\n--dry-run: nothing written.");
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(
    OUT,
    JSON.stringify(
      {
        $comment:
          "Generated by scripts/writing/fetch-task1-figures.mjs. Every number a Task 1 drill chart prints must appear here. Do not edit by hand — re-run the script.",
        retrieved: new Date().toISOString().slice(0, 10),
        figures,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`\nWrote ${OUT.replace(process.cwd() + "/", "")} — ${Object.keys(figures).length} figure sets.`);
}

process.exit(failed.length > 0 ? 1 : 0);
