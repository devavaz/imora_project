// Extend the research target list for a country, via the research CLI's web search
// (agy by default — see scripts/lib/opencode.mjs).
//
//   node scripts/admission/uni-discover.mjs <country-code> [--limit=12] [--dry-run]
//   node scripts/admission/uni-discover.mjs de --limit=15
//   node scripts/admission/uni-discover.mjs kr --low-band   # IELTS 5.5 or below only
//
// `--low-band` asks only for universities whose published IELTS minimum is 5.5
// or lower, and tags what it adds `lowBand: true` — the research priority the
// Band-6 half of the list is built from (see UNIVERSITIES.md). The band that
// prints is still whatever research finds; the flag is a reason to look.
//
// Writes into `scripts/admission/uni-targets.json`. Discovery is deliberately
// a **separate step from research**, and the split is the point: a list of
// names and official domains is cheap, reviewable in a diff, and a human can
// delete the three that are language schools before an hour of research is
// spent on them. Merging never overwrites an existing target — a hand-fixed
// domain stays fixed.
//
// What discovery must NOT do is invent the numbers. It answers one question —
// "which universities in this country teach degrees in English to
// international students, accept IELTS, and what is their official domain" —
// and nothing on this screen is sourced from it.
//
// **Only universities that accept IELTS are added.** This list exists for
// IELTS candidates, and researching a university first to learn it takes only
// TOEFL (most Turkish undergraduate entry, for one) is a paid hour spent on a
// row nobody here can use. So each find must come with a page on the
// university's own domain that states an IELTS minimum, and that page is
// fetched and read before the university is written: no page, a page that
// never says "IELTS", or one that says IELTS is not accepted — dropped. The
// page is kept on the target as `ieltsUrl` for research to start from.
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
const country = (args.rest.find((a) => !a.startsWith("--")) || "").toLowerCase();
const limit = args.limit || 12;
const lowBand = args.rest.includes("--low-band");

/* `--major=<ISCED-F code>` swaps the question from "which universities in this
   country" to "which universities, anywhere on the list, teach THIS field in
   English" — the way a /majors plate with no university behind it gets one.
   The target keeps `focus` so research lists that programme first. */
const majorCode = (args.rest.find((a) => a.startsWith("--major=")) || "").slice(8);
const iscedFile = path.join(HERE, "../lib/isced-codes.json");
const majorEntry = majorCode
  ? readJson(iscedFile, []).find((e) => e.code === majorCode)
  : null;

if (majorCode && !majorEntry) {
  console.error(`--major=${majorCode} is not a code in scripts/lib/isced-codes.json`);
  process.exit(1);
}
if (!majorEntry && !COUNTRY_CODES.includes(country)) {
  console.error(
    `usage: node scripts/admission/uni-discover.mjs <country> [--limit=n]\n` +
      `       node scripts/admission/uni-discover.mjs --major=<isced> [--limit=n]\n` +
      `countries: ${COUNTRY_CODES.join(" ")}`,
  );
  process.exit(1);
}

assertResearchCli();

const store = readJson(TARGETS, { targets: [] });
const existing = new Map(store.targets.map((t) => [t.id, t]));
const domains = new Set(store.targets.map((t) => t.domain));

/* Worded as a criterion, not as a verification chore: asked to "check each
   page before listing it", the pro tier returned an empty list for Korea; asked
   plainly, core returned five that all publish 5.5. Research re-reads the
   page and cites the band either way, so discovery only has to aim well. */
const lowBandAsk = lowBand
  ? `
ONLY universities whose own admissions page accepts IELTS Academic 5.5 (or lower) as the
minimum English proof for English-taught bachelor's or master's entry. Return as many as you
can find that meet it.
`
  : "";

const scope = majorEntry
  ? `universities in any of these countries (ISO codes): ${COUNTRY_CODES.join(", ")}
that teach an English-taught BACHELOR'S degree in "${majorEntry.majors.join('" or "')}" (ISCED-F ${majorEntry.code}, ${majorEntry.cluster})`
  : `universities in the country with ISO code "${country}"
that teach BACHELOR'S degrees in ENGLISH`;

const prompt = `Use web search to list up to ${limit} ${scope}, admit international students from outside the EU,
and ACCEPT IELTS Academic as proof of English, with a minimum score stated on their own website.
Leave out any university that accepts only TOEFL, Duolingo, PTE or its own English test.
${lowBandAsk}
Prefer institutions an Uzbek school leaver could realistically enter and afford: public
universities, well-known private universities, and technical universities. Exclude language
schools, foundation-year providers, agency "study centres", and campuses that only teach
master's degrees.

For each one give its name in English, the city,${majorEntry ? " its two-letter ISO country code," : ""} its OFFICIAL domain — the university's own
website, not a portal, ranking site or agency page — the minimum IELTS Academic overall score,
and the URL of the page ON THAT DOMAIN where the score is stated.

Answer with ONLY this JSON, no commentary:

{"universities":[{"id":"short-lowercase-slug","name":"…","city":"…",${majorEntry ? '"country":"xx",' : ""}"domain":"example.edu","ieltsBand":6,"ieltsUrl":"https://example.edu/admissions/english"}]}

The id is a short slug a human would recognise ("tum", "sapienza", "kaist"), lowercase letters,
digits and hyphens only.`;

/* Every university already on the list, so the answer is spent on new ones. */
const known = store.targets.filter((t) => majorEntry || t.country === country).map((t) => t.name);
const exclude = known.length
  ? `\n\nAlready on the list — do NOT include these again:\n${known.map((n) => `- ${n}`).join("\n")}`
  : "";

const answer = runResearchJson(prompt + exclude, {
  timeoutMs: 600_000,
  parallelSchema: "discover",
  validate: (value) => {
    if (!value || !Array.isArray(value.universities)) throw new Error("expected {universities:[…]}");
    return value.universities.map((u, i) => {
      const id = String(u.id ?? "").trim().toLowerCase();
      const name = String(u.name ?? "").trim();
      const city = String(u.city ?? "").trim();
      const domain = String(u.domain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
      const found = majorEntry ? String(u.country ?? "").trim().toLowerCase() : country;
      if (!COUNTRY_CODES.includes(found)) throw new Error(`universities[${i}].country "${u.country}" is not a supported country`);
      if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`universities[${i}].id "${u.id}" is not a slug`);
      if (!name || !city) throw new Error(`universities[${i}] is missing name or city`);
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) throw new Error(`universities[${i}].domain "${u.domain}" is not a domain`);
      let ieltsUrl = null;
      try {
        const parsed = new URL(String(u.ieltsUrl ?? ""));
        if (/^https?:$/.test(parsed.protocol) && sameSite(parsed.hostname, domain)) ieltsUrl = parsed.toString();
      } catch {
        /* not a URL — the find is dropped below, not the whole answer */
      }
      return {
        id,
        name,
        city,
        country: found,
        domain,
        ieltsUrl,
        packageSlug: packageSlugFor(found) ?? undefined,
        ...(lowBand ? { lowBand: true } : {}),
        ...(majorEntry ? { focus: majorEntry.majors.join(" / "), focusIsced: majorEntry.code } : {}),
      };
    });
  },
});

/* Read the page the model says states the IELTS minimum. The check is on
   words, not the number: research re-reads the page and cites the band. It
   only has to prove the university takes IELTS at all. */
async function ieltsEvidence(url) {
  if (!url) return "no IELTS page on the university's own domain";
  let html;
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(45_000),
      /* A plain browser's headers: Dong-A's admissions CMS answers 400 to
         anything that does not ask for text/html, and several fee pages 403
         an unfamiliar user agent. */
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36",
        accept: "text/html,application/xhtml+xml",
        "accept-language": "en",
      },
    });
    if (!res.ok) return `IELTS page answered ${res.status}`;
    html = await res.text();
  } catch (err) {
    return `IELTS page did not load (${err.name})`;
  }
  const text = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
  const mentions = text.match(/.{0,80}IELTS.{0,80}/gi) || [];
  if (mentions.length === 0) return "IELTS page never mentions IELTS";
  /* The refusal has to be about IELTS itself: Saxion states "6.0 IELTS
     Academic" and then "we do not accept the MyBest" edition — a window match
     on "do not accept" dropped a university that takes IELTS. */
  const refused =
    /IELTS[^.]{0,60}\b(not|no longer)\b[^.]{0,20}(accept|recogni[sz])|(not|no longer)\s+(be\s+)?(accept|recogni[sz])\w*\s+(the\s+)?IELTS(?!\s+(Indicator|One Skill|Online))/i;
  if (mentions.every((m) => refused.test(m))) return `IELTS page says it is not accepted: "${mentions[0].trim()}"`;
  return null;
}

const added = [];
const skipped = [];
const dropped = [];
for (const found of answer) {
  const clash = existing.has(found.id) || [...domains].some((d) => sameSite(found.domain, d));
  if (clash) {
    skipped.push(found.id);
    continue;
  }
  const problem = await ieltsEvidence(found.ieltsUrl);
  if (problem) {
    dropped.push(`${found.id} — ${problem}`);
    continue;
  }
  added.push(found);
  existing.set(found.id, found);
  domains.add(found.domain);
}

console.log(`discover ${majorEntry ? `major ${majorCode}` : country} — model ${researchModel()}`);
for (const t of added) console.log(`+ ${t.id.padEnd(16)} ${t.name} (${t.domain})`);
if (skipped.length) console.log(`· already listed: ${skipped.join(", ")}`);
for (const d of dropped) console.log(`✗ ${d}`);

if (args.dryRun) {
  console.log(`\ndry run — ${added.length} target(s) not written`);
} else if (added.length > 0) {
  /* Re-read just before writing: a discovery run takes minutes, and two run
     side by side (Italy and Korea) each wrote back the list as it was when
     they STARTED — the second write silently dropped the first one's find. */
  const latest = readJson(TARGETS, { targets: [] }).targets;
  const fresh = added.filter((t) => !latest.some((l) => l.id === t.id));
  const targets = [...latest, ...fresh].sort(
    (a, b) => a.country.localeCompare(b.country) || a.id.localeCompare(b.id),
  );
  writeJson(TARGETS, { targets });
  console.log(`\n${added.length} added — ${targets.length} targets total`);
  console.log(`next: npm run uni:research -- --only=${added.map((t) => t.id).join(",")}`);
} else {
  console.log("\nnothing new");
}
