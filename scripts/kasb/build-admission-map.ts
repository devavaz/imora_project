/**
 * Freeze the admission catalogue into the shape the career map needs.
 *
 * The career map's pay table lists exactly the countries `/admission` sells a
 * package for, so a salary row and a destination page are the same decision
 * seen twice. Linking them is the whole point — a student reading "$5,400 in
 * Germany" should reach the Germany package in one click, with the language
 * requirement that route actually asks for already on the row.
 *
 * **The language cell is not always IELTS, and that is the finding.** Austria
 * quotes German, Japan JLPT, China HSK, the United States TOEFL. A career map
 * that printed "IELTS" against all twenty-three would be telling a student the
 * one thing they most need to be told correctly, wrongly. So this reads
 * whichever language stat the package itself leads with, and carries its label.
 *
 * It is frozen rather than imported because `data/admission/packages.tsx`
 * pulls in all twenty-four lesson bodies, and the job modal is a client
 * component: importing it there would ship the entire admission course into
 * the career-map bundle. `src/data/kasb/kasb.test.ts` fails if the two drift.
 *
 * Usage: npm run kasb:admission-map
 */
import fs from "node:fs";
import path from "node:path";

import { ADMISSION_PACKAGES, type AdmissionPackage } from "../../src/data/admission/packages";
/* Imported rather than re-declared. `/admission`'s own list asks the same
   question of the same cell — "which of these three stats is the language
   one" — and two copies of that regex is how the pay table and the packages
   list end up disagreeing about which destinations run on IELTS. */
import { LANGUAGE_STAT as LANGUAGE } from "../../src/lib/admission/band-fit";

/**
 * The handful of stat labels that are a language rather than an exam.
 *
 * Exam names (IELTS, TOEFL, JLPT, HSK) are the same word in both readings and
 * need no entry. A language does not: "Nemis tili" in the middle of an
 * otherwise English pay table is the one cell that makes the whole row look
 * untranslated, and it sits on the row a reader is most likely to be checking
 * — the destination that does not run on IELTS.
 */
const LANG_LABEL_EN: Record<string, string> = {
  "Nemis tili": "German",
  "Fransuz tili": "French",
  "Ispan tili": "Spanish",
  "Chex tili": "Czech",
  "Chex tilida": "Czech",
};

export interface AdmissionLink {
  /** Package slug — the route is /admission/packages/<slug>. */
  slug: string;
  /** Uzbek package title, as the catalogue writes it. */
  title: string;
  /** The exam or language this destination is gated on: "IELTS", "JLPT", … */
  langLabel: string;
  /** The same, for the English reading. Identical for exam names. */
  langLabelEn: string;
  /** The level it asks for, e.g. "6.5", "N2", "B2". */
  langValue: string;
  /** Tuition as the strip quotes it, in the destination's own currency. */
  tuition: string;
  /** The same figure in USD, where the catalogue struck one. */
  tuitionUsd: string;
  /** When applications close, as the strip quotes it. */
  deadline: string;
}

/** A stat naming money the student pays. "Stipendiya" is income, not tuition. */
const TUITION = /to’lov|to'lov/i;

const pick = (pkg: AdmissionPackage, re: RegExp) =>
  pkg.stats.find((s) => re.test(s.label));

const map: Record<string, AdmissionLink> = {};
for (const pkg of ADMISSION_PACKAGES) {
  if (!pkg.country) continue; // the primer is not a destination
  const lang = pick(pkg, LANGUAGE);
  const fee = pick(pkg, TUITION);
  map[pkg.country] = {
    slug: pkg.slug,
    title: pkg.title,
    langLabel: lang?.label ?? "",
    langLabelEn: lang ? (LANG_LABEL_EN[lang.label] ?? lang.label) : "",
    langValue: lang?.value ?? "",
    tuition: fee?.value ?? "",
    tuitionUsd: fee?.usd ?? "",
    deadline: pkg.stats.find((s) => s.label === "Ariza muddati")?.value ?? "",
  };
}

const missing = Object.entries(map)
  .filter(([, v]) => !v.langLabel || !v.tuition)
  .map(([c, v]) => `${c}(${!v.langLabel ? "lang" : ""}${!v.tuition ? "fee" : ""})`);

const out = path.join(process.cwd(), "src/data/kasb/admission-map.json");
fs.writeFileSync(out, `${JSON.stringify(map, null, 2)}\n`);
console.log(
  `wrote ${path.relative(process.cwd(), out)} — ${Object.keys(map).length} destinations`,
);
if (missing.length) console.warn(`incomplete strips: ${missing.join(", ")}`);
