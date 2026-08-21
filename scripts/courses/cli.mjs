// Shared CLI runner for course generation / verification.
// Default: agy (antigravity-cli). Override with COURSES_CLI=gemini|agy.
import { execFileSync } from "node:child_process";

const CLI = (process.env.COURSES_CLI || "agy").toLowerCase();

/**
 * Run a single non-interactive prompt against the configured courses CLI.
 * @param {string} promptText
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {string} stdout
 */
export function runCoursesCli(promptText, opts = {}) {
  const timeout = opts.timeoutMs ?? 180_000;
  if (CLI === "gemini") {
    return execFileSync("gemini", ["-y", "--skip-trust", "-p", promptText], {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
      timeout,
      killSignal: "SIGKILL",
    });
  }
  // agy = antigravity-cli (print mode). Default print-timeout is 5m — too short
  // for a full IELTS script rewrite, so pass the same budget as the node timeout.
  const printTimeout = `${Math.max(1, Math.ceil(timeout / 60_000))}m`;
  return execFileSync(
    "agy",
    [
      "-p",
      promptText,
      "--dangerously-skip-permissions",
      "--add-dir",
      process.cwd(),
      "--print-timeout",
      printTimeout,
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

export function coursesCliName() {
  return CLI === "gemini" ? "gemini" : "agy";
}
