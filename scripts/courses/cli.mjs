// Shared CLI runner for course generation / verification.
// Default: agy (antigravity-cli). Override with COURSES_CLI=gemini|agy.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = (process.env.COURSES_CLI || "agy").toLowerCase();

/**
 * How long stdout must stay unchanged before a finished answer is accepted.
 *
 * agy streams its answer and then, on some prompts, **never exits** — it writes
 * a complete 16KB dossier and sits there. Under `execFileSync` that is
 * indistinguishable from a hang: the timeout fires, the child is killed, and
 * the finished answer is thrown away with it. It cost seven of this course's
 * twenty dossiers, each "failing" three times over 25-minute budgets while
 * having produced a perfect result within the first minute.
 *
 * So completion is judged on the *output*, not on the process. Silence at zero
 * bytes never counts (that is the browsing phase, which can legitimately run
 * for minutes); silence after output has started, for this long, does.
 */
const SETTLE_S = Number(process.env.COURSES_CLI_SETTLE_S) || 20;

// Runs the CLI in the background, watches its stdout file, and kills it once
// the answer has stopped growing. Exit 7 means the hard timeout was reached.
const WATCHDOG = `
set -u
prompt_file="$1"; out_file="$2"; timeout_s="$3"; settle_s="$4"; shift 4
"$@" -p "$(cat "$prompt_file")" > "$out_file" 2>/dev/null &
pid=$!
last=0; stable=0; elapsed=0
while kill -0 "$pid" 2>/dev/null; do
  sleep 2
  elapsed=$((elapsed + 2))
  sz=$(wc -c < "$out_file" 2>/dev/null || echo 0)
  if [ "$sz" -gt 0 ] && [ "$sz" -eq "$last" ]; then
    stable=$((stable + 2))
  else
    stable=0
  fi
  last="$sz"
  if [ "$stable" -ge "$settle_s" ]; then kill -9 "$pid" 2>/dev/null; exit 0; fi
  if [ "$elapsed" -ge "$timeout_s" ]; then kill -9 "$pid" 2>/dev/null; exit 7; fi
done
exit 0
`;

/**
 * Run a single non-interactive prompt against the configured courses CLI.
 *
 * `workspace` decides whether the repo is handed to the CLI as a working
 * directory. **Default false, and that is not a detail.** Every prompt in this
 * pipeline is self-contained — the brief, the dossier and the lesson body are
 * all interpolated into the prompt text — so nothing here needs to read the
 * tree. Passing `--add-dir` on a repo this size (node_modules, .next, 13MB of
 * Cambridge JSON) makes agy index it before answering, and it hangs there:
 * measured on the software-engineering dossiers, the same prompt that returned
 * in 49s without `--add-dir` timed out at five and a half minutes with it. Turn
 * it on only for a prompt that genuinely has to open files.
 *
 * `model` names an agy model id (`agy models`); unset leaves the CLI on its
 * configured default. Ignored on gemini.
 *
 * @param {string} promptText
 * `settleS` overrides the settle window for a prompt whose output is not a
 * dossier — a research turn prints a line, then reads pages for a minute.
 *
 * @param {{ timeoutMs?: number, workspace?: boolean, model?: string, settleS?: number }} [opts]
 * @returns {string} stdout
 */
export function runCoursesCli(promptText, opts = {}) {
  const timeout = opts.timeoutMs ?? 180_000;

  if (CLI === "codex") {
    // Third CLI, added the afternoon agy started timing out on a one-word
    // prompt and the citations step stalled at three lessons of twenty.
    //
    // `codex exec` REJECTS `--search` (the flag lives on `codex` itself), so
    // web search goes through the config override. It is off by default here,
    // unlike the kasb ring: the only courses step that browses is
    // `gen-dossiers`, and searching on a prompt that already carries its whole
    // dossier inline turns a 60-second extraction into a 15-minute one. Set
    // COURSES_CODEX_SEARCH=1 for the steps that genuinely need the web.
    // `--skip-git-repo-check` because codex otherwise refuses to run outside a
    // git worktree, and these scripts are run from wherever the repo sits.
    return execFileSync(
      "codex",
      [
        "exec",
        "--skip-git-repo-check",
        ...(process.env.COURSES_CODEX_SEARCH ? ["-c", "tools.web_search=true"] : []),
        ...(opts.model ? ["-c", `model="${opts.model}"`] : []),
        promptText,
      ],
      {
        encoding: "utf8",
        maxBuffer: 10 * 1024 * 1024,
        stdio: ["ignore", "pipe", "ignore"],
        timeout,
        killSignal: "SIGKILL",
      },
    );
  }

  if (CLI === "gemini") {
    return execFileSync("gemini", ["-y", "--skip-trust", "-p", promptText], {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
      timeout,
      killSignal: "SIGKILL",
    });
  }

  // agy = antigravity-cli (print mode). Its own --print-timeout gets the same
  // budget as the watchdog, so neither can outlive the other by much.
  const printTimeout = `${Math.max(1, Math.ceil(timeout / 60_000))}m`;
  const dir = mkdtempSync(join(tmpdir(), "courses-cli-"));
  const promptFile = join(dir, "prompt.txt");
  const outFile = join(dir, "out.txt");
  writeFileSync(promptFile, promptText);
  writeFileSync(outFile, "");

  try {
    execFileSync(
      "sh",
      [
        "-c",
        WATCHDOG,
        "sh",
        promptFile,
        outFile,
        String(Math.ceil(timeout / 1000)),
        String(opts.settleS ?? SETTLE_S),
        "agy",
        "--dangerously-skip-permissions",
        ...(opts.workspace ? ["--add-dir", process.cwd()] : []),
        "--print-timeout",
        printTimeout,
        ...(opts.model ? ["--model", opts.model] : []),
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "ignore", "ignore"],
        // The watchdog enforces the real budget; this is only a backstop for a
        // wedged shell, so it is deliberately looser.
        timeout: timeout + 60_000,
        killSignal: "SIGKILL",
      },
    );
    return readFileSync(outFile, "utf8");
  } catch (err) {
    // Exit 7 is the watchdog's own timeout. Anything already written is still
    // worth returning — a settled-but-unexited answer lands here when the
    // budget is tight — but an empty file is a real failure.
    const partial = (() => {
      try {
        return readFileSync(outFile, "utf8");
      } catch {
        return "";
      }
    })();
    if (partial.trim().length > 200) return partial;
    err.code = err.code ?? "ETIMEDOUT";
    throw err;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function coursesCliName() {
  return CLI === "gemini" || CLI === "codex" ? CLI : "agy";
}
