// Shared plumbing for the career-map research scripts: where things live, how
// a field's map is read, and the argument shape every script accepts.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));

/** The fields the pipeline has been pointed at so far. */
/** Every field in the catalogue is now wired to the pipeline. */
export const LIVE_FIELDS = [
  "it",
  "moliya",
  "tibbiyot",
  "talim",
  "turizm",
  "qurilish",
  "huquq",
  "marketing",
  "logistika",
  "sanoat",
  "kadrlar",
  "jurnalistika",
  "dizayn",
  "energetika",
  "aviatsiya",
  "psixologiya",
  "tadqiqot",
  "ekologiya",
  "dengiz",
  "oyin",
  "kino",
  "veterinariya",
  "moda",
  "diplomatiya",
  "sport",
  "arxitektura",
  "aktuar",
  "musiqa",
  "kosmik",
  "mehmonxona",
  "sotsial",
  "patent",
  "oziqovqat",
  "yadro",
  "farmatsevt",
  "radiologiya",
  "klimat",
  "robotika",
  "gemmologiya",
  "bioinformatika",
  "logopediya",
  "geologiya",
  "kiberxavfsizlik",
  "shahar",
  "okyanografiya",
  "sanat",
  "perfuziya",
  "tarjimon",
  "fotografiya",
  "dietologiya",
  "ergoterapiya",
  "ai",
  "parvarish",
  "xizmat",
  "hunar",
];

export const briefDir = (field) => path.join(root, "scripts/kasb/briefs", field);
export const contentFile = (field) =>
  path.join(root, "src/data/kasb/content", `${field}.json`);
export const sourcesFile = (field) =>
  path.join(root, "src/data/kasb/sources", `${field}.json`);

/**
 * `<field> [--only=a,b] [--force] [--dry-run] [--fallback] [--shard=i/n]`
 *
 * `--shard` splits a field across concurrent terminals; `--only` names jobs by
 * id. Both are how a seventy-job run gets done in an afternoon rather than
 * overnight.
 */
export function parseArgs(argv) {
  const field = argv.find((a) => !a.startsWith("--"));
  const flag = (name) => argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
  const only = flag("only");
  const shard = flag("shard");
  return {
    field,
    only: only ? new Set(only.split(",").map((s) => s.trim())) : null,
    force: argv.includes("--force"),
    dryRun: argv.includes("--dry-run"),
    fallback: argv.includes("--fallback"),
    shard: shard ? shard.split("/").map(Number) : null,
    verbose: argv.includes("--verbose"),
  };
}

export function applyShard(items, shard) {
  if (!shard) return items;
  const [i, n] = shard;
  return items.filter((_, idx) => idx % n === i - 1);
}

/**
 * A field's map, straight out of the TypeScript.
 *
 * Read through `tsx` rather than parsed, because the coordinates and the whole
 * pay row are computed at load (`colX`, `priced`) — a regex over the source
 * would get the names right and everything else wrong.
 */
export function loadField(field) {
  const raw = execFileSync(
    "npx",
    ["tsx", "scripts/kasb/dump-jobs.ts", field],
    { cwd: root, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
  );
  return JSON.parse(raw);
}

export function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

/**
 * A dossier split into its numbered sections, keyed by number.
 *
 * Worth having in one place because the obvious inline version is wrong in a
 * way nothing reports: matching `^### \(n\)[\s\S]*?(?=^### \(|\Z)` reads as
 * "up to the next heading, or the end of the file", and `\Z` is not a
 * JavaScript escape — it is a literal Z. So the last section of a dossier
 * matches only if a capital Z happens to appear inside it, and otherwise
 * silently returns nothing. A caller asking for section (1) never notices,
 * because (1) always has a heading after it; a caller asking for the final
 * section gets an empty string and a model that answers the question anyway,
 * from no evidence at all.
 */
export function dossierSections(dossier) {
  const marks = [...String(dossier).matchAll(/^### \((\d+)\)/gm)];
  const out = new Map();
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : dossier.length;
    out.set(Number(m[1]), dossier.slice(m.index, end).trim());
  });
  return out;
}

export function dossierFor(field, jobId) {
  const file = path.join(briefDir(field), `${jobId}.md`);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
}

/** Pull the first JSON object or array out of a CLI answer. */
export function extractJson(raw, open = "{", close = "}") {
  let out = String(raw).trim();
  const fence = out.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
  if (fence) out = fence[1].trim();
  const start = out.indexOf(open);
  const end = out.lastIndexOf(close);
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(out.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** The destinations the career map prices, for the research prompt. */
export const DESTINATIONS =
  "Italy, Switzerland, Germany, the United Kingdom, South Korea, Türkiye, the United States, " +
  "Canada, Australia, Austria, Poland, Hungary, China, Japan, the Netherlands, France, Spain, " +
  "Ireland, Czechia, Latvia, Lithuania, the United Arab Emirates, Malaysia";
