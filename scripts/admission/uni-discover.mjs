// Extend the research target list for a country, via the research CLI's web search
// (agy by default — see scripts/lib/opencode.mjs).
//
//   node scripts/admission/uni-discover.mjs <country-code> [--limit=12] [--dry-run]
//   node scripts/admission/uni-discover.mjs de --limit=15
//
// Writes into `scripts/admission/uni-targets.json`. Discovery is deliberately
// a **separate step from research**, and the split is the point: a list of
// names and official domains is cheap, reviewable in a diff, and a human can
// delete the three that are language schools before an hour of research is
// spent on them. Merging never overwrites an existing target — a hand-fixed
// domain stays fixed.
//
// What discovery must NOT do is invent the numbers. It answers one question —
// "which universities in this country teach bachelor's degrees in English to
// international students, and what is their official domain" — and nothing on
// this screen is sourced from it.
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  assertResearchCli,
  researchModel,
  parseArgs,
  readJson,
  runResearchJson,
  writeJson,
} from "../lib/opencode.mjs";
import { COUNTRY_CODES, packageSlugFor, sameSite } from "./uni-schema.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TARGETS = path.join(HERE, "uni-targets.json");

const args = parseArgs(process.argv.slice(2));
const country = (args.rest[0] || "").toLowerCase();
const limit = args.limit || 12;

if (!COUNTRY_CODES.includes(country)) {
  console.error(
    `usage: node scripts/admission/uni-discover.mjs <country> [--limit=n]\n` +
      `countries: ${COUNTRY_CODES.join(" ")}`,
  );
  process.exit(1);
}

assertResearchCli();

const store = readJson(TARGETS, { targets: [] });
const existing = new Map(store.targets.map((t) => [t.id, t]));
const domains = new Set(store.targets.map((t) => t.domain));

const prompt = `Use web search to list up to ${limit} universities in the country with ISO code "${country}"
that teach BACHELOR'S degrees in ENGLISH and admit international students from outside the EU.

Prefer institutions an Uzbek school leaver could realistically enter and afford: public
universities, well-known private universities, and technical universities. Exclude language
schools, foundation-year providers, agency "study centres", and campuses that only teach
master's degrees.

For each one give its name in English, the city, and its OFFICIAL domain — the university's own
website, not a portal, ranking site or agency page. Verify the domain by searching for the
university's own admissions page.

Answer with ONLY this JSON, no commentary:

{"universities":[{"id":"short-lowercase-slug","name":"…","city":"…","domain":"example.edu"}]}

The id is a short slug a human would recognise ("tum", "sapienza", "kaist"), lowercase letters,
digits and hyphens only.`;

const answer = runResearchJson(prompt, {
  timeoutMs: 600_000,
  validate: (value) => {
    if (!value || !Array.isArray(value.universities)) throw new Error("expected {universities:[…]}");
    return value.universities.map((u, i) => {
      const id = String(u.id ?? "").trim().toLowerCase();
      const name = String(u.name ?? "").trim();
      const city = String(u.city ?? "").trim();
      const domain = String(u.domain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
      if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`universities[${i}].id "${u.id}" is not a slug`);
      if (!name || !city) throw new Error(`universities[${i}] is missing name or city`);
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw new Error(`universities[${i}].domain "${u.domain}" is not a domain`);
      return { id, name, city, country, domain, packageSlug: packageSlugFor(country) ?? undefined };
    });
  },
});

const added = [];
const skipped = [];
for (const found of answer) {
  const clash = existing.has(found.id) || [...domains].some((d) => sameSite(found.domain, d));
  if (clash) {
    skipped.push(found.id);
    continue;
  }
  added.push(found);
  existing.set(found.id, found);
  domains.add(found.domain);
}

console.log(`discover ${country} — model ${researchModel()}`);
for (const t of added) console.log(`+ ${t.id.padEnd(16)} ${t.name} (${t.domain})`);
if (skipped.length) console.log(`· already listed: ${skipped.join(", ")}`);

if (args.dryRun) {
  console.log(`\ndry run — ${added.length} target(s) not written`);
} else if (added.length > 0) {
  const targets = [...store.targets, ...added].sort(
    (a, b) => a.country.localeCompare(b.country) || a.id.localeCompare(b.id),
  );
  writeJson(TARGETS, { targets });
  console.log(`\n${added.length} added — ${targets.length} targets total`);
  console.log(`next: npm run uni:research -- --only=${added.map((t) => t.id).join(",")}`);
} else {
  console.log("\nnothing new");
}
