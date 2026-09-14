/**
 * One-off: classify the programme names in the university records that were
 * researched before the majors join existed.
 *
 * ARCHIVED — this already ran. New records carry `programs[].isced` because
 * `uni-research.mjs` asks for it, classified by the model while it is looking
 * at the programme's own page, which is a better read than any table. This
 * exists as provenance: the nineteen records in the corpus on 2026-09-10 were
 * coded from the table below, by hand, and this is where those decisions are
 * written down.
 *
 * ## What this is and is not
 *
 * An ISCED-F code is a **classification**, not a figure the university
 * publishes — which is why `CITED_FIELDS` does not include it and why this was
 * safe to do without re-reading nineteen websites. "Computer Science" belongs
 * to ISCED-F 0613 whoever is asking. What it is *not* is researched: nobody
 * checked what ELTE's Computer Science BSc actually teaches, only what its
 * name says. Where a name was too vague to classify honestly it is mapped to
 * `null` and stays uncoded, which reads on the panel as "no researched
 * university teaches this yet" — the correct answer, rather than a plausible
 * one.
 *
 * Off the map on purpose (`null` below): materials engineering,
 * nanotechnology, biomedical engineering and "Integrated System Eng." The
 * first three are real fields the majors corpus has no plate for; the fourth
 * is a name that could be three different plates.
 *
 * Usage (do not re-run blind): node scripts/archive/uni-backfill-isced.mjs [--dry-run]
 */
import fs from "node:fs";
import path from "node:path";

import { MAPPED_ISCED } from "../admission/uni-schema.mjs";

const DIR = path.join(process.cwd(), "content/admission/universities");
const DRY = process.argv.includes("--dry-run");

/**
 * Programme name → ISCED-F 2013 detailed code, or `null` for "not on our map".
 *
 * Keyed on the exact string the record carries, deliberately: fuzzy matching
 * is how "Global Korean Studies" quietly becomes a language degree. A name not
 * in this table is left alone and reported.
 */
const CODES = {
  /* 06 ICT — our taxonomy is finer than ISCED's here, so a computing degree
     lands on all three 0613 plates. That is right: it leads to all three. */
  "Artificial Intelligence": "0613",
  "Computer Eng.": "0613",
  "Computer Engineering": "0613",
  "Computer Science": "0613",
  "Computer Science Engineering": "0613",
  "Data Science": "0613",
  Informatics: "0613",
  "Information Engineering": "0613",
  "Information Technology": "0613",
  "Management and Data Science": "0613",
  Software: "0613",

  /* 07 Engineering */
  Aerospace: "0716",
  "Civil Eng.": "0732",
  "Civil Engineering": "0732",
  "Electrical Eng.": "0713",
  "Electrical Engineering": "0713",
  "Electronics and Electrical Eng.": "0713",
  "Environmental Engineering": "0712",
  "Industrial Engineering": "0715",
  "Mechanical Eng.": "0715",
  "Mechanical Engineering": "0715",
  "Mechatronical Engineering": "0714",
  "Mechatronics & Robotics": "0714",

  /* 04 Business — "Management and Technology" is a business degree with a
     technical minor, not an engineering one. Classified by what it teaches. */
  "Business Administration": "0413",
  "Business Studies": "0413",
  "Global Business Administration": "0413",
  "International Business": "0413",
  "International Business & Trade": "0413",
  Management: "0413",
  "Management and Technology": "0413",
  "Start-up Entrepreneurship": "0413",
  "Finance and Accounting": "0412",

  /* 03 Social sciences */
  Economics: "0311",
  "Global Economics": "0311",
  "International Relations": "0312",
  "International Studies": "0312",
  "Political Science": "0312",
  Psychology: "0313",
  /* Area studies sit under ISCED-F 0314 (sociology and cultural studies), not
     under languages — the degree is a country, not a grammar. */
  "Global Korean Studies": "0314",

  /* 02 Arts & humanities */
  "English Language and Literature": "0232",

  /* 05 Natural sciences */
  "Biological Sciences": "0511",

  /* 09 Health */
  Dentistry: "0911",
  Medicine: "0912",

  /* 10 Services */
  "Hospitality and Tourism Management": "1013",

  /* No plate on the majors map. Left uncoded rather than forced into a
     neighbouring field — a wrong code puts a university in front of a student
     choosing a different subject, which is worse than showing nothing. */
  "Biomedical Eng. & Tech.": null,
  "Integrated System Eng.": null,
  "Materials Eng.": null,
  Nanotechnology: null,
};

for (const [name, code] of Object.entries(CODES)) {
  if (code !== null && !MAPPED_ISCED.has(code)) {
    throw new Error(`table maps "${name}" to ${code}, which the majors map does not carry`);
  }
}

const unknown = new Set();
let touched = 0;

for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith(".json") && f !== "index.json")) {
  const full = path.join(DIR, file);
  const record = JSON.parse(fs.readFileSync(full, "utf8"));
  if (!Array.isArray(record.programs)) continue;

  const next = record.programs.map((p) => {
    if (typeof p !== "string") return p; // already classified
    if (!(p in CODES)) {
      unknown.add(p);
      return { name: p };
    }
    const code = CODES[p];
    return code === null ? { name: p } : { name: p, isced: code };
  });

  if (JSON.stringify(next) === JSON.stringify(record.programs)) continue;
  record.programs = next;
  touched += 1;
  if (!DRY) fs.writeFileSync(full, `${JSON.stringify(record, null, 2)}\n`);
}

console.log(`${DRY ? "would patch" : "patched"} ${touched} record(s)`);
if (unknown.size) {
  console.warn(`not in the table, left uncoded:\n  ${[...unknown].sort().join("\n  ")}`);
}
if (!DRY) console.log("now run: npm run uni:build");
