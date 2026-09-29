// Non-interactive research runner for the universities pipeline.
//
// Two CLIs can drive it, chosen by `UNI_CLI`:
//
//   UNI_CLI=agy        antigravity-cli, web search built in   (the default)
//   UNI_CLI=codex      codex exec with web search on — the fallback that
//                      finished the low-band batch when agy hit its cap
//   UNI_CLI=opencode   opencode (https://opencode.ai), `websearch` + `webfetch`
//   UNI_CLI=parallel   Parallel Task API (paid, per run, no account cap) —
//                      see scripts/lib/parallel.mjs; needs PARALLEL_API_KEY
//   UNI_MODEL          model id inside the chosen CLI (`agy models`, or
//                      provider/model for opencode); unset = the CLI's default.
//                      For codex the model comes from KASB_MODEL, because that
//                      runner is borrowed from scripts/kasb/cli.mjs as is.
//
// "Which CLI" and "which model" fail separately, and an agy cap is invisible:
// every model answers "Agent execution terminated due to error" and the log
// file (`agy --log-file`) is the only place the 429 RESOURCE_EXHAUSTED shows.
// When a run starts failing with empty answers, probe `agy -p ok` first.
//
// agy became the default after opencode's free zen models stopped answering
// mid-run — the run "was off" for a whole session before anyone noticed the
// CLI, not the prompt, was the problem. agy is what the kasb, courses and
// admission-lesson pipelines already run on, through `runCoursesCli`, which
// carries the settle watchdog agy needs (it streams a finished answer and
// then, on some prompts, never exits).
//
// The opencode half is kept as a second opinion rather than deleted. It answers
// differently in the one way that matters to a caller: `--format json` streams
// the whole session as JSON events, so the answer can be lifted out exactly
// instead of scraped off a formatted transcript.
//
//   OPENCODE_MODEL   provider/model              (default: a free zen model)
//   OPENCODE_BIN     path to the binary          (default: "opencode")
//
// The two flags every call here carries, and why:
//
//   --auto     approves tool calls that are not explicitly denied. The whole
//              point of these prompts is `websearch` + `webfetch`; without it
//              the run sits at a permission prompt no one is there to answer.
//   --dir      a scratch directory, NOT the repo. opencode's agent has `read`,
//              `edit` and `write`, and a research prompt has no business in
//              the tree — pointing it at an empty temp dir is what makes
//              `--auto` safe to pass.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { runCoursesCli } from "../courses/cli.mjs";
import { runCli as runKasbCli } from "../kasb/cli.mjs";

const BIN = process.env.OPENCODE_BIN || "opencode";

/** Which CLI carries the research: "agy" (default) or "opencode". */
export const RESEARCH_CLI = (process.env.UNI_CLI || "agy").toLowerCase();

if (!["agy", "opencode", "codex", "parallel"].includes(RESEARCH_CLI)) {
  throw new Error(
    `UNI_CLI must be "agy", "codex", "opencode" or "parallel", not "${RESEARCH_CLI}"`,
  );
}

/**
 * Free zen model — no credentials, and this pipeline is a batch job.
 *
 * muse-spark over the lightning model on measured behaviour, not taste: the
 * lightning one read the right pages and then spent its whole budget
 * delegating the extraction to a sub-agent, timing out three runs in a row,
 * while this one follows the "answer with only the JSON" instruction and
 * finishes. Override with OPENCODE_MODEL for anything better.
 */
export const DEFAULT_MODEL =
  process.env.OPENCODE_MODEL || "opencode/muse-spark-1.3-contributor-free";

export function opencodeModel() {
  return DEFAULT_MODEL;
}

/** Human-readable "cli/model" for the run banner. */
export function researchModel() {
  if (RESEARCH_CLI === "opencode") return `opencode ${process.env.UNI_MODEL || DEFAULT_MODEL}`;
  if (RESEARCH_CLI === "parallel") {
    return `parallel ${process.env.UNI_PARALLEL_PROCESSOR || "core"}`;
  }
  if (RESEARCH_CLI === "codex") return `codex ${process.env.KASB_MODEL || "(default model)"}`;
  return `agy ${process.env.UNI_MODEL || "(default model)"}`;
}

/**
 * Is the chosen CLI installed? Fails in the first second with an install
 * line rather than as forty identical spawn errors an hour into a shard.
 */
export function assertResearchCli() {
  if (RESEARCH_CLI === "parallel") {
    if (!process.env.PARALLEL_API_KEY) {
      try {
        process.loadEnvFile(new URL("../../.env.local", import.meta.url));
      } catch {
        /* reported below */
      }
    }
    if (!process.env.PARALLEL_API_KEY) throw new Error("PARALLEL_API_KEY is not set (.env.local).");
    return;
  }
  if (RESEARCH_CLI === "opencode") return assertOpencode();
  if (RESEARCH_CLI === "codex") {
    try {
      execFileSync("codex", ["--version"], { stdio: "ignore", timeout: 30_000 });
      return;
    } catch {
      throw new Error("codex not found on PATH. Install it, or set UNI_CLI=agy.");
    }
  }
  try {
    execFileSync("agy", ["--help"], { stdio: "ignore", timeout: 30_000 });
  } catch {
    throw new Error(
      `agy (antigravity-cli) not found on PATH. Install it, or set UNI_CLI=opencode.`,
    );
  }
}

/**
 * Run one self-contained research prompt on the chosen CLI. Returns the
 * model's final text. `timeoutMs` is the whole budget: search, half a dozen
 * page reads on slow university hosts, then the answer.
 */
export function runResearch(promptText, opts = {}) {
  if (RESEARCH_CLI === "opencode") {
    return runOpencode(promptText, { ...opts, model: opts.model || process.env.UNI_MODEL });
  }
  if (RESEARCH_CLI === "parallel") {
    /* The API is async and this runner is not; the helper is its own CLI. */
    return execFileSync(
      process.execPath,
      [fileURLToPath(new URL("./parallel.mjs", import.meta.url)), opts.parallelSchema || "record"],
      {
        input: promptText,
        encoding: "utf8",
        timeout: (opts.timeoutMs ?? 900_000) + 60_000,
        maxBuffer: 16 * 1024 * 1024,
        stdio: ["pipe", "pipe", "inherit"],
        env: { ...process.env, UNI_RESEARCH_TIMEOUT_MS: String(opts.timeoutMs ?? 900_000) },
      },
    );
  }
  if (RESEARCH_CLI === "codex") {
    return runKasbCli(promptText, { timeoutMs: opts.timeoutMs ?? 600_000, cli: "codex" });
  }
  /* The courses watchdog accepts an answer once stdout has been still for
     20s. A research turn is not a dossier: the model may print a line, then
     spend a minute fetching a fees page. Under the default it was killed
     there and the fragment handed back as the answer. */
  return runCoursesCli(promptText, {
    timeoutMs: opts.timeoutMs ?? 600_000,
    settleS: Number(process.env.UNI_SETTLE_S) || 150,
    model: opts.model || process.env.UNI_MODEL || undefined,
  });
}

/**
 * Is the CLI installed and answering? Called once by each pipeline entry point
 * so a missing binary fails in the first second with an install line, rather
 * than as forty identical spawn errors an hour into a shard.
 */
export function assertOpencode() {
  try {
    execFileSync(BIN, ["--version"], { stdio: "ignore", timeout: 30_000 });
  } catch {
    throw new Error(
      `opencode not found (tried "${BIN}"). Install it — https://opencode.ai — or set OPENCODE_BIN.`,
    );
  }
}

/**
 * Pull the assistant's text out of `--format json`.
 *
 * The stream is one JSON object per line — `{"type":"text", "part":{"id":…,
 * "type":"text","text":…}}` between `step_start` and `step_finish`, with tool
 * calls as their own part types. Two details decide whether this works:
 *
 * - **Keyed by part id, last write wins.** A streamed answer arrives as
 *   repeated events for the *same* part, each carrying the text so far.
 *   Concatenating them returns the answer three times over, which parses as
 *   nothing.
 * - **Insertion order preserved**, so a multi-step answer (the model writes,
 *   fetches another page, writes again) reads in the order it was written.
 *
 * The part shape has moved between releases, so `event`, `event.part` and
 * `event.properties.part` are all inspected rather than one being pinned.
 */
function textFromEvents(raw) {
  const parts = new Map();
  let anonymous = 0;

  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    let event;
    try {
      event = JSON.parse(trimmed);
    } catch {
      continue;
    }
    for (const candidate of [event.part, event.properties?.part, event]) {
      if (!candidate || typeof candidate !== "object") continue;
      if (candidate.type !== "text") continue;
      if (typeof candidate.text !== "string") continue;
      const key = candidate.id ?? `anon-${(anonymous += 1)}`;
      parts.set(key, candidate.text);
      break;
    }
  }
  return [...parts.values()].join("").trim();
}

/**
 * Run one self-contained prompt. Returns the model's final text.
 *
 * `timeoutMs` is generous by default: a research prompt searches, then fetches
 * half a dozen university pages, several of them slow government hosts.
 */
export function runOpencode(promptText, opts = {}) {
  const timeout = opts.timeoutMs ?? 600_000;
  const model = opts.model || DEFAULT_MODEL;
  const dir = mkdtempSync(join(tmpdir(), "opencode-run-"));

  try {
    const raw = execFileSync(
      BIN,
      [
        "run",
        "--auto",
        "--format",
        "json",
        "--model",
        model,
        "--dir",
        dir,
        promptText,
      ],
      {
        encoding: "utf8",
        maxBuffer: 32 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
        timeout,
        killSignal: "SIGKILL",
      },
    );
    const text = textFromEvents(raw);
    /* Older builds ignore --format on some paths and print the transcript.
       A non-empty stdout with no parsable events is still an answer. */
    return text || raw.trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Run a prompt that must answer with JSON, and hand back the parsed value.
 *
 * Models fence JSON, prefix it with "Here is the record:", or append a note
 * after the closing brace no matter how the prompt is worded, so the text is
 * salvaged rather than trusted: strip fences, then take the outermost brace or
 * bracket span. `validate` is called on the result and may throw — a rejected
 * answer is retried with the validator's own message appended, which is what
 * turns "it returned prose again" into a self-correcting loop.
 */
export function runResearchJson(promptText, { validate, attempts = 3, ...opts } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    /* Say why the last attempt was thrown out. A research attempt costs
       minutes (and on Parallel, money), and a run that retries in silence
       looks exactly like one that is hung. */
    if (attempt > 1) console.warn(`  attempt ${attempt - 1} rejected: ${lastError}`);
    const suffix =
      attempt === 1
        ? ""
        : `\n\nYour previous answer was rejected: ${lastError}\nAnswer again with ONLY the JSON, nothing before or after it.`;
    let text;
    try {
      text = runResearch(promptText + suffix, opts);
    } catch (err) {
      lastError = err.code === "ETIMEDOUT" ? "the run timed out" : String(err.message || err);
      continue;
    }

    let parsed;
    try {
      parsed = JSON.parse(extractJson(text));
    } catch (err) {
      /* Keep what the CLI actually said. "Unexpected end of JSON input" is
         an empty answer, "Unexpected token 'L'" is prose — and which one it
         was is the whole diagnosis, so the text is kept rather than lost. */
      const dump = join(tmpdir(), `uni-research-${Date.now()}.txt`);
      writeFileSync(dump, text);
      lastError = `not valid JSON (${err.message}; ${text.length} chars, kept at ${dump})`;
      continue;
    }

    if (!validate) return parsed;
    try {
      return validate(parsed);
    } catch (err) {
      /* A refusal the caller asked for — "the university does not publish
         this" — is an answer, not a bad one. Retrying it burns another
         fifteen-minute research run to be told the same thing. */
      if (err.name === "Unavailable") throw err;
      lastError = err.message;
    }
  }
  throw new Error(lastError || "no answer");
}

/** @deprecated name — the runner is no longer opencode-only. */
export const runOpencodeJson = runResearchJson;

/** Fenced or prose-wrapped JSON → the JSON. */
export function extractJson(text) {
  let out = text.trim();
  const fence = out.match(/```(?:json)?\s*\n([\s\S]*?)\n```/i);
  if (fence) out = fence[1].trim();
  const first = Math.min(
    ...[out.indexOf("{"), out.indexOf("[")].filter((i) => i >= 0),
  );
  const last = Math.max(out.lastIndexOf("}"), out.lastIndexOf("]"));
  if (Number.isFinite(first) && last > first) out = out.slice(first, last + 1);
  return out;
}

/** Shared CLI argument parsing for the university pipeline scripts. */
export function parseArgs(argv) {
  const args = { force: false, dryRun: false, only: null, shard: null, limit: null, rest: [] };
  for (const arg of argv) {
    if (arg === "--force") args.force = true;
    else if (arg === "--dry-run" || arg === "--dry") args.dryRun = true;
    else if (arg.startsWith("--only=")) args.only = arg.slice(7).split(",").filter(Boolean);
    else if (arg.startsWith("--shard=")) args.shard = arg.slice(8);
    else if (arg.startsWith("--limit=")) args.limit = Number(arg.slice(8));
    else args.rest.push(arg);
  }
  return args;
}

/** `--shard=2/5` → every fifth item, offset one. Same semantics as the lesson pipelines. */
export function applyShard(items, shard) {
  if (!shard) return items;
  const [index, total] = shard.split("/").map(Number);
  if (!index || !total || index < 1 || index > total) {
    throw new Error(`bad --shard=${shard} (expected i/n, 1-based)`);
  }
  return items.filter((_, i) => i % total === index - 1);
}

/** `YYYY-MM-DD` for today, UTC — the date every citation is stamped with. */
export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function writeJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}
