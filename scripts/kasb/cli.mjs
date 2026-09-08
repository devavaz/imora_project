// Shared CLI runner for career-map research.
//
// Default `agy` (antigravity-cli), which is what the admission and courses
// pipelines are proven on, with `cursor-agent` as a fallback for when agy is
// rate-limited or its print mode times out mid-run. Override per invocation:
//
//   KASB_CLI=cursor npm run kasb:dossiers -- it
//   KASB_CLI=agy    npm run kasb:dossiers -- it     (the default)
//
// `--fallback` on the calling script retries a failed job on the other CLI
// rather than dropping it, which matters on a seventy-job run: losing four
// jobs to a transient 429 means hand-reconciling four files later.
//
// `KASB_MODEL` picks the model inside the chosen CLI, because "which CLI" and
// "which model" fail independently. A CLI whose *selected* model is out of
// quota returns a bare "Agent execution terminated due to error." on stderr
// while every other model on the same account still answers — so a run that
// dies on the first job is as often a model problem as a CLI one, and
// swapping CLIs (the `--fallback` path) does nothing for it:
//
//   KASB_MODEL=gemini-3.1-pro-high npm run kasb:dossiers -- dengiz
//
// Unset leaves the CLI on whatever model it is configured for. `agy models`
// lists the ids.
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";

const PRIMARY = (process.env.KASB_CLI || "agy").toLowerCase();
const MODEL_ENV = process.env.KASB_MODEL || "";

/**
 * The model override, for the CLI it was chosen for and no other.
 *
 * A model id belongs to one CLI. `gemini-3.8-flash-high` is an agy id; passing
 * it to the fallbacks is not a degraded run, it is a guaranteed failure —
 * cursor answers "Named models unavailable. Free plans can only use Auto." and
 * codex 400s with "not supported when using Codex with a ChatGPT account",
 * both instantly. So `KASB_MODEL` plus `--fallback` used to be strictly worse
 * than either alone: every retry of a capped agy died on arrival, and three of
 * those in a row trip the breaker in `gen-dossiers`, which stops the field.
 * Measured on the four-field `ai/parvarish/xizmat/hunar` run: 19 dossiers of
 * 64, all four fields stopped, and every stop was this and not the cap it
 * reported.
 *
 * A fallback CLI therefore runs on its own configured default. To name a model
 * for one, set `KASB_MODEL` and `KASB_CLI` together for that CLI.
 */
function modelFor(cli) {
  return cli === PRIMARY ? MODEL_ENV : "";
}

// opencode installs to ~/.opencode/bin, which is on an interactive shell's PATH
// and not on the one node inherits — `execFileSync` does not read a profile, so
// the bare name resolves for a human and ENOENTs for the pipeline.
const OPENCODE_BIN =
  process.env.KASB_OPENCODE_BIN || path.join(homedir(), ".opencode/bin/opencode");

/**
 * The answer out of an opencode `--format json` stream.
 *
 * The stream is JSONL of `{type, part}`. Assistant prose arrives as `text`
 * parts both before a tool call ("I'll check the register next") and after the
 * last one (the answer), so the rule that separates them is position: narration
 * always precedes a `tool_use`, the answer never does. Take the text parts
 * after the final tool call, and everything before it is thinking-aloud that
 * was never meant for the file.
 *
 * A turn that used no tools has no boundary and is entirely answer.
 */
export function extractOpencode(stdout) {
  const events = [];
  for (const line of String(stdout).split("\n")) {
    const t = line.trim();
    if (!t.startsWith("{")) continue;
    try {
      events.push(JSON.parse(t));
    } catch {
      // A truncated final line is the normal shape of a killed run, not a bug.
    }
  }
  let last = -1;
  events.forEach((e, i) => {
    if (e.type === "tool_use" || e.part?.type === "tool") last = i;
  });
  const text = events
    .slice(last + 1)
    .filter((e) => e.type === "text" && e.part?.text)
    .map((e) => e.part.text)
    .join("");
  return text.trim();
}

/**
 * A CLI that cannot answer for the rest of this run, whatever it is asked.
 *
 * Separate from `isQuotaError` because the two mean different things to the
 * ring. A cap is the *account* and clears on its own, so a capped CLI is worth
 * coming back to on the next run. These are configuration: the plan does not
 * include the thing being asked for, nobody is signed in, the binary is not
 * there. No retry anywhere in this process fixes one.
 */
function isFatalCliError(text) {
  return /named models unavailable|free plans can only use|not (?:logged in|authenticated|signed in)|ActionRequiredError|ENOENT|command not found|no such file/i.test(
    String(text),
  );
}

/** CLIs that have already proven dead in this process. */
const dead = new Set();

/**
 * The next CLI to try, skipping any that has already proven dead.
 *
 * The ring was itself the fix for a toggle: `agy ? cursor : agy` is fine until
 * the afternoon both are capped, when every retry goes from a dead CLI to
 * another dead CLI and loses each job twice. But a ring that only ever steps
 * *one* place has the same hole a step further along, and it is worse because
 * it is silent. With `cursor-agent` on a plan that refuses named models, every
 * agy retry in a seventy-job run went to a CLI that could not answer any of
 * them — and since the loop reports the *last* error, every log line blamed
 * cursor for a failure agy had caused, three of them in a row tripped the
 * breaker, and the field stopped with agy healthy the whole time.
 *
 * So a CLI that fails for a reason no retry can fix is struck off (`runCli`
 * records it) and the ring steps over it from then on. Returns null when
 * nothing else is left standing, which the callers read as "do not retry".
 */
export function otherCli(name) {
  const ring = ["agy", "cursor", "codex", "opencode"];
  const start = ring.indexOf(name);
  for (let step = 1; step <= ring.length; step += 1) {
    const next = ring[(Math.max(start, 0) + step) % ring.length];
    if (next !== name && !dead.has(next)) return next;
  }
  return null;
}

export function cliName() {
  return PRIMARY;
}

function argvFor(cli, promptText, timeout) {
  const MODEL = modelFor(cli);
  if (cli === "cursor") {
    // cursor-agent print mode. `-f` force-allows tool calls (it browses), and
    // text output keeps the parsing identical to agy's.
    return [
      "cursor-agent",
      [
        "-p",
        promptText,
        "--output-format",
        "text",
        "-f",
        ...(MODEL ? ["--model", MODEL] : []),
      ],
    ];
  }
  if (cli === "opencode") {
    // JSON rather than the default formatted output, because opencode narrates.
    // Its stdout interleaves "I'll search for the tuition page next." with the
    // answer itself, and `clean()` only strips code fences — so on the default
    // format a dossier ships with the model's thinking-aloud pasted into section
    // 1. The JSONL stream separates them properly; `extractOpencode` below takes
    // the answer back out.
    //
    // `--auto` (auto-approve every tool) is deliberately NOT passed: websearch
    // and webfetch are allowed without it, and those are the only tools a
    // research turn needs.
    return [
      OPENCODE_BIN,
      [
        "run",
        "--format",
        "json",
        ...(MODEL ? ["--model", MODEL] : []),
        promptText,
      ],
    ];
  }
  if (cli === "codex") {
    // The third CLI, added when agy and cursor-agent were capped on the same
    // afternoon and a field stalled at nine dossiers of sixteen.
    //
    // Web search is OFF by default and the dossier prompt is worthless without
    // it — an unsearched turn answers from memory, which is the one thing this
    // pipeline exists to prevent. `--search` is a flag on `codex` itself and is
    // rejected by `codex exec`, so it goes through the config override instead.
    // `--skip-git-repo-check` because the generators are run from wherever the
    // repo happens to sit, and codex otherwise refuses outside a git worktree.
    return [
      "codex",
      [
        "exec",
        "--skip-git-repo-check",
        "-c",
        "tools.web_search=true",
        ...(MODEL ? ["-c", `model="${MODEL}"`] : []),
        promptText,
      ],
    ];
  }
  if (cli === "gemini") {
    return [
      "gemini",
      ["-y", "--skip-trust", ...(MODEL ? ["-m", MODEL] : []), "-p", promptText],
    ];
  }
  // agy's own print timeout is 5m by default — far too short for a research
  // turn that browses a dozen registers — so it gets the same budget as node's.
  const printTimeout = `${Math.max(1, Math.ceil(timeout / 60_000))}m`;
  return [
    "agy",
    [
      "-p",
      promptText,
      "--dangerously-skip-permissions",
      "--add-dir",
      process.cwd(),
      "--print-timeout",
      printTimeout,
      ...(MODEL ? ["--model", MODEL] : []),
    ],
  ];
}

/**
 * Run one non-interactive prompt.
 *
 * @param {string} promptText
 * @param {{ timeoutMs?: number, cli?: string }} [opts]
 * @returns {string} stdout
 */
export function runCli(promptText, opts = {}) {
  const timeout = opts.timeoutMs ?? 600_000;
  const cli = (opts.cli || PRIMARY).toLowerCase();
  const [bin, args] = argvFor(cli, promptText, timeout);
  try {
    const stdout = execFileSync(bin, args, {
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      // stderr is captured rather than dropped: what a CLI prints there is the
      // only place "out of quota" ever appears, and a discarded one turns that
      // into a run that fails on every job for no stated reason.
      stdio: ["ignore", "pipe", "pipe"],
      timeout,
      killSignal: "SIGKILL",
    });
    return cli === "opencode" ? extractOpencode(stdout) : stdout;
  } catch (err) {
    // Node puts the whole prompt in `message`, which is two thousand words of
    // the thing that failed rather than the reason. Rewrite it to the reason.
    const stderr = String(err.stderr || "");
    const why =
      stderr.trim().split("\n").filter(Boolean).slice(-2).join(" ") ||
      err.code ||
      "no output";
    const clipped = new Error(`${cli}: ${why.slice(0, 300)}`);
    clipped.code = err.code;
    clipped.status = err.status;
    clipped.quota = isQuotaError(stderr);
    // Struck off for the rest of the run, so the ring stops handing jobs to it
    // and its error stops masking the one that actually killed them.
    if (isFatalCliError(stderr) || isFatalCliError(why)) {
      if (!dead.has(cli)) console.warn(`  ${cli} is unusable this run — skipping it from now on`);
      dead.add(cli);
    }
    throw clipped;
  }
}

/**
 * Whether a failure is the account's usage cap rather than this job.
 *
 * Worth separating because the two want opposite responses. A job that fails
 * on its own — a timeout, unparseable output — is one job to retry later, and
 * the loop should carry on. A quota wall fails *every* remaining job in
 * milliseconds, so carrying on marches through the rest of the field, then the
 * rest of the queue, writing FAILED against work that was never attempted and
 * burying the one line that says why. Stop instead, and the run is a pause.
 */
export function isQuotaError(text) {
  return /quota|RESOURCE_EXHAUSTED|out of usage|rate.?limit|429/i.test(String(text));
}

/**
 * A circuit breaker over a field's job loop.
 *
 * `isQuotaError` catches the cap when the CLI says so, and often it does not:
 * agy reports the same wall as a bare "Agent execution terminated due to
 * error." on most jobs and names the quota on roughly one in sixteen. So the
 * signal that actually generalises is not the wording, it is the *run* — three
 * jobs failing back to back is the account, the network or the CLI being down,
 * because an individually-doomed job is rare and uncorrelated with the next
 * one. It also catches expired auth and a dead connection, which the wording
 * test never would.
 *
 * A single failure still only costs that job: the breaker resets on any
 * success, so a field with one flaky job researches the other fifteen.
 */
export function createBreaker(limit = 3) {
  let run = 0;
  let sawQuota = false;
  return {
    /** Record a failure. True when the run should stop. */
    fail(err) {
      run += 1;
      if (err?.quota) sawQuota = true;
      return run >= limit;
    },
    /** Record a success — the run of failures is broken. */
    ok() {
      run = 0;
    },
    get reason() {
      return sawQuota
        ? "the account's usage cap is reached"
        : `${run} jobs failed back to back — the CLI, the account or the network is down`;
    },
  };
}

/**
 * Run a prompt, and on failure run it once more on the other CLI.
 *
 * Returns `{ text, cli }` so the caller can report which one actually
 * answered — a run where half the field came from the fallback is worth
 * knowing about before the output is trusted.
 */
export function runCliWithFallback(promptText, opts = {}) {
  const cli = (opts.cli || PRIMARY).toLowerCase();
  try {
    return { text: runCli(promptText, { ...opts, cli }), cli };
  } catch (err) {
    if (!opts.fallback) throw err;
    const alt = otherCli(cli);
    // Nothing left standing — every other CLI in the ring has already been
    // struck off. Re-raise the original rather than a confusing second one.
    if (!alt) throw err;
    process.stderr.write(`  ${cli} failed (${err.code || err.message}) — retrying on ${alt}\n`);
    return { text: runCli(promptText, { ...opts, cli: alt }), cli: alt };
  }
}
