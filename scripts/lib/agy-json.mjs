/**
 * Ask antigravity-cli (`agy -p`) for a JSON answer, many prompts at once, with
 * every answer cached on disk.
 *
 * `runCoursesCli` in scripts/courses/cli.mjs is the one-at-a-time runner and
 * the right tool for a pipeline that authors a lesson per call. The corpus
 * repairs under scripts/drills/ ask a small question of a thousand drills, at
 * ~12 s a call, so they need a pool — and they need a cache, because a run
 * that dies at drill 600 must not pay for the first 599 again, and because a
 * dry run followed by `--write` should write exactly what the dry run showed.
 *
 * The cache key is the task name plus a hash of the prompt, so editing a
 * prompt invalidates only what it changed. Cached answers live under
 * `.tmp/agy-cache/<task>/` (gitignored); delete the folder to re-ask.
 *
 * agy sometimes prints a finished answer and then never exits (the settle
 * problem runCoursesCli documents). Here that is handled by accepting the
 * answer once stdout holds parseable JSON and has been quiet for `settleMs`.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
/**
 * The agy binary itself, NOT the `antigravity-cli` wrapper: the wrapper always
 * adds `--dangerously-skip-permissions --mode=accept-edits`, which makes every
 * "reply with JSON" prompt an agent free to edit files in the repo. Called
 * bare, from an empty scratch directory, a tool request is refused instead.
 */
const BIN = process.env.AGY_PATH || join(homedir(), ".local/bin/agy");

/**
 * agy's usage cap is silent: it retries 429 RESOURCE_EXHAUSTED internally and
 * the call just stalls (docs note the same in scripts/lib/opencode.mjs). The
 * per-call log file is the only place it shows, so every call writes one and
 * a capped call stops the whole run instead of timing out a thousand times.
 */
export class QuotaError extends Error {}
let capped = false;

/** The first JSON object or array in a model reply, fences and prose ignored. */
export function parseJsonReply(raw) {
  const t = String(raw).trim().replace(/^```(json)?/im, "").replace(/```\s*$/m, "").trim();
  const starts = [t.indexOf("{"), t.indexOf("[")].filter((i) => i !== -1);
  if (!starts.length) throw new Error("no JSON in reply");
  const start = Math.min(...starts);
  const close = t[start] === "{" ? "}" : "]";
  // Trailing chatter after the JSON is common; walk back to the last closer
  // that still parses.
  for (let end = t.lastIndexOf(close); end > start; end = t.lastIndexOf(close, end - 1)) {
    try {
      return JSON.parse(t.slice(start, end + 1));
    } catch {
      /* try a shorter slice */
    }
  }
  throw new Error("reply JSON does not parse");
}

function tryParse(raw) {
  try {
    return parseJsonReply(raw);
  } catch {
    return undefined;
  }
}

/**
 * `AI_CLI=codex` asks the Codex CLI instead of agy — same prompts, same cache,
 * so a run agy's cap cut short resumes under codex without re-asking anything.
 * `codex exec` runs read-only (`--sandbox read-only`) from an empty scratch
 * directory: it can answer, it cannot touch the repo.
 */
/**
 * `AI_CLI=opencode` asks opencode (`OPENCODE_MODEL`, default a free zen model),
 * from an empty scratch directory for the same reason. With `AI_FALLBACK=opencode`
 * a codex usage cap switches the rest of the run to opencode rather than
 * ending it. Off by default: opencode writes far slower, and the user would
 * rather a capped run stop and resume from cache once codex is back.
 */
let ENGINE = ["codex", "opencode", "self"].includes(process.env.AI_CLI) ? process.env.AI_CLI : "agy";
const FALLBACK = ENGINE === "codex" && process.env.AI_FALLBACK === "opencode" ? "opencode" : null;
const OPENCODE_MODEL = process.env.OPENCODE_MODEL || "opencode/big-pickle";

/** The assistant text of `opencode run --format json`, keyed by part id, last write wins. */
function opencodeText(raw) {
  const parts = new Map();
  let anon = 0;
  for (const line of raw.split("\n")) {
    if (!line.trim().startsWith("{")) continue;
    let ev;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    for (const c of [ev.part, ev.properties?.part, ev]) {
      if (c && typeof c === "object" && c.type === "text" && typeof c.text === "string") {
        parts.set(c.id ?? `anon-${(anon += 1)}`, c.text);
        break;
      }
    }
  }
  return [...parts.values()].join("").trim();
}

function runOpencode(prompt, { timeoutMs }) {
  const dir = mkdtempSync(join(tmpdir(), "opencode-json-"));
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.OPENCODE_BIN || "opencode",
      ["run", "--format", "json", "--model", OPENCODE_MODEL, "--dir", dir, prompt],
      { cwd: dir, stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    let err = "";
    let done = false;
    const finish = (fn) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill("SIGKILL");
      rmSync(dir, { recursive: true, force: true });
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error("opencode timed out"))), timeoutMs);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      const text = opencodeText(out) || out;
      const parsed = tryParse(text);
      if (parsed !== undefined) finish(() => resolve(parsed));
      else if (/usage limit|rate limit|429 Too Many Requests|quota exceeded/i.test(err.slice(-4000)))
        finish(() => reject(new QuotaError("opencode usage cap reached")));
      else finish(() => reject(new Error(`opencode exit ${code}: ${(err || text).slice(-300)}`)));
    });
  });
}

function runCodex(prompt, { timeoutMs }) {
  const dir = mkdtempSync(join(tmpdir(), "codex-json-"));
  const outFile = join(dir, "last.txt");
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.CODEX_PATH || "codex",
      ["exec", "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral", "-C", dir, "-o", outFile, "-"],
      { cwd: dir, stdio: ["pipe", "pipe", "pipe"] },
    );
    let err = "";
    let done = false;
    const finish = (fn) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill("SIGKILL");
      fn();
      rmSync(dir, { recursive: true, force: true });
    };
    const timer = setTimeout(() => finish(() => reject(new Error("codex timed out"))), timeoutMs);
    child.stdout.on("data", () => {});
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      const out = existsSync(outFile) ? readFileSync(outFile, "utf8") : "";
      const parsed = tryParse(out);
      if (parsed !== undefined) finish(() => resolve(parsed));
      // Only codex's own cap message: stderr also echoes the prompt, and a
      // prompt about admissions says "quota" and "429" often enough to trip a
      // looser test (it switched a healthy run to opencode once).
      else if (/hit your usage limit|usage_limit_reached|rate_limit_exceeded|429 Too Many Requests/i.test(err.slice(-4000)))
        finish(() => reject(new QuotaError("codex usage cap reached")));
      else finish(() => reject(new Error(`codex exit ${code}: ${(err || out).slice(-300)}`)));
    });
    child.stdin.end(prompt);
  });
}

async function runOnce(prompt, opts) {
  const run = { codex: runCodex, opencode: runOpencode }[ENGINE] ?? runAgy;
  try {
    return await run(prompt, opts);
  } catch (e) {
    if (!(e instanceof QuotaError) || !FALLBACK || ENGINE === FALLBACK) throw e;
    if (ENGINE !== FALLBACK) console.error(`\n! ${e.message} — switching to ${FALLBACK} (${OPENCODE_MODEL})`);
    ENGINE = FALLBACK;
    return runOnce(prompt, opts);
  }
}

function runAgy(prompt, { timeoutMs, settleMs }) {
  const dir = mkdtempSync(join(tmpdir(), "agy-json-"));
  const log = join(dir, "agy.log");
  const quotaHit = () => existsSync(log) && readFileSync(log, "utf8").includes("RESOURCE_EXHAUSTED");
  return new Promise((resolve, reject) => {
    const child = spawn(BIN, ["--disable-slash-commands", "--log-file", log, "-p", prompt], {
      cwd: dir,
      stdio: ["ignore", "pipe", "pipe"],
    });
    // Poll the log: a capped call never finishes on its own.
    const watch = setInterval(() => {
      if (quotaHit()) finish(() => reject(new QuotaError("agy usage cap reached (429 RESOURCE_EXHAUSTED)")));
    }, 3_000);
    let out = "";
    let err = "";
    let settle;
    let settled = false;
    const finish = (fn) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(settle);
      clearInterval(watch);
      child.kill("SIGKILL");
      rmSync(dir, { recursive: true, force: true });
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error("agy timed out"))), timeoutMs);
    child.stdout.on("data", (d) => {
      out += d;
      clearTimeout(settle);
      settle = setTimeout(() => {
        const parsed = tryParse(out);
        if (parsed !== undefined) finish(() => resolve(parsed));
      }, settleMs);
    });
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      const parsed = tryParse(out);
      if (parsed !== undefined) finish(() => resolve(parsed));
      else if (quotaHit()) finish(() => reject(new QuotaError("agy usage cap reached (429 RESOURCE_EXHAUSTED)")));
      else finish(() => reject(new Error(`agy exit ${code}: ${(err || out).slice(-300)}`)));
    });
  });
}

/**
 * `AI_CLI=self` — the agent running the script IS the model (a Claude Code
 * cloud session, paid from its own credit rather than a CLI's account). No CLI
 * is called: an unanswered prompt is written to
 * `.tmp/ai-inbox/<task>/<hash>.prompt.txt` and the call fails with
 * PendingAnswer. The agent writes its JSON answer beside it as `<hash>.json`
 * and re-runs the script; the answer then goes through the caller's same
 * `validate` as a CLI's would. A rejected answer is left in place with the
 * reason in `<hash>.rejected.txt`, to be fixed and re-run.
 */
export class PendingAnswer extends Error {}
const INBOX = join(ROOT, ".tmp/ai-inbox");

function askSelf(task, hash, prompt, validate) {
  const base = join(INBOX, task, hash);
  mkdirSync(dirname(base), { recursive: true });
  if (!existsSync(`${base}.json`)) {
    writeFileSync(`${base}.prompt.txt`, prompt);
    throw new PendingAnswer(`answer needed: write ${base.slice(ROOT.length + 1)}.json (prompt: .prompt.txt)`);
  }
  const reply = parseJsonReply(readFileSync(`${base}.json`, "utf8"));
  const problem = validate?.(reply);
  if (problem) {
    writeFileSync(`${base}.rejected.txt`, problem + "\n");
    throw new Error(`bad reply shape: ${problem} — fix ${base.slice(ROOT.length + 1)}.json`);
  }
  rmSync(`${base}.rejected.txt`, { force: true });
  return reply;
}

/**
 * Ask one prompt, from cache when it has been asked before.
 * @returns {Promise<any>} the parsed JSON reply
 */
export async function askJson(task, prompt, opts = {}) {
  const { timeoutMs = 240_000, settleMs = 8_000, retries = 2, validate } = opts;
  const hash = createHash("sha256").update(prompt).digest("hex").slice(0, 20);
  const file = join(ROOT, ".tmp/agy-cache", task, `${hash}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  if (ENGINE === "self") {
    const reply = askSelf(task, hash, prompt, validate);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(reply, null, 2));
    return reply;
  }

  if (capped) throw new QuotaError(`${ENGINE} usage cap reached earlier in this run`);
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      // A retry says why the last answer was thrown out; asked blind, a model
      // repeats the same too-short or invented answer three times over.
      const ask = lastErr?.message?.startsWith("bad reply shape")
        ? `${prompt}\n\nYOUR PREVIOUS ANSWER WAS REJECTED: ${lastErr.message.slice(17)}\nFix exactly that and reply again.`
        : prompt;
      const reply = await runOnce(ask, { timeoutMs, settleMs });
      // A reply that parses but fails the caller's shape check is retried
      // rather than cached — caching it would make the bad answer permanent.
      if (validate) {
        const problem = validate(reply);
        if (problem) throw new Error(`bad reply shape: ${problem}`);
      }
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(reply, null, 2));
      return reply;
    } catch (e) {
      if (e instanceof QuotaError) {
        capped = true;
        throw e;
      }
      lastErr = e;
    }
  }
  throw lastErr;
}

/**
 * Map `fn` over `items` with at most `n` in flight; failures become `{ error }`.
 * A usage cap ends the run: what is cached is kept, and re-running resumes.
 * With `partial`, a cap instead turns every unasked item into `{ error }` and
 * the run finishes on what is cached — for tasks whose items stand alone.
 */
export async function pool(items, n, fn, { label = "", partial = false } = {}) {
  const results = new Array(items.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = await fn(items[i], i);
      } catch (e) {
        if (e instanceof QuotaError && !partial) {
          console.error(`\n✗ ${e.message} — ${done} done and cached; re-run once the cap lifts.`);
          process.exit(2);
        }
        results[i] = { error: e.message };
      }
      done++;
      if (done % 10 === 0 || done === items.length) {
        process.stderr.write(`  ${label} ${done}/${items.length}\n`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return results;
}
