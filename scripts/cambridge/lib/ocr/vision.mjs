/**
 * Apple Vision OCR engine adapter.
 *
 * Vision is the primary engine for scanned pages: it is the same recogniser
 * behind Live Text, it needs no model download, it runs offline on the Neural
 * Engine, and — unlike Tesseract — it returns geometry, which is what
 * layout.mjs needs to find real column gutters.
 *
 * The Swift CLI is compiled on first use into ocr/bin/ and rebuilt whenever the
 * source is newer, so a checkout never carries a stale binary.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OCR_DIR = resolve(HERE, "../../ocr");
const SRC = join(OCR_DIR, "vision-ocr.swift");
const BIN = join(OCR_DIR, "bin", "vision-ocr");

/** Images per invocation — keeps peak memory bounded on large page ranges. */
const BATCH = 8;
const RETRIES = 3;
const RETRY_DELAY_MS = 400;

/** Block this thread; the CLI is synchronous throughout and has nothing else to do. */
function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function isAvailable() {
  return process.platform === "darwin" && existsSync(SRC);
}

export function ensureBuilt({ quiet = false } = {}) {
  if (!isAvailable()) {
    throw new Error("Apple Vision OCR requires macOS (and ocr/vision-ocr.swift)");
  }
  const fresh = existsSync(BIN) && statSync(BIN).mtimeMs >= statSync(SRC).mtimeMs;
  if (fresh) return BIN;
  mkdirSync(join(OCR_DIR, "bin"), { recursive: true });
  if (!quiet) console.log("  building vision-ocr (swiftc)…");
  try {
    execFileSync("swiftc", ["-O", "-o", BIN, SRC], { stdio: "pipe" });
  } catch (e) {
    const detail = e.stderr?.toString().trim() || e.message;
    throw new Error(`swiftc failed to build vision-ocr:\n${detail}`);
  }
  return BIN;
}

/**
 * OCR image files.
 *
 * `fast` and `correction` exist so the caller can take a genuinely independent
 * second reading of the same page: a different recognition level and no
 * language model is a different code path through Vision, not a rerun of the
 * identical computation, which is what makes it usable as a check.
 */
export function ocrImages(paths, { fast = false, correction = true, langs = ["en-US"] } = {}) {
  const bin = ensureBuilt();
  const flags = [];
  if (fast) flags.push("--fast");
  if (!correction) flags.push("--no-correction");
  if (langs?.length) flags.push(`--langs=${langs.join(",")}`);

  const run = (chunk) =>
    JSON.parse(
      execFileSync(bin, [...flags, ...chunk], {
        encoding: "utf8",
        maxBuffer: 256 * 1024 * 1024,
      }),
    );

  const out = [];
  for (let i = 0; i < paths.length; i += BATCH) {
    const res = run(paths.slice(i, i + BATCH));
    // Vision returns an empty result rather than an error when the system
    // recognition service is contended — another OCR run on the same machine
    // is enough, and the contention can persist for many pages. One immediate
    // retry is not sufficient: a whole book once came back blank from page 74
    // on. Back off and try again a few times before giving up on a page.
    for (let j = 0; j < res.length; j++) {
      if (res[j].lines.length > 0 || res[j].error) continue;
      for (let attempt = 0; attempt < RETRIES; attempt++) {
        sleepSync(RETRY_DELAY_MS * (attempt + 1));
        const retry = run([paths[i + j]]);
        if (retry[0]?.lines.length) {
          res[j] = retry[0];
          break;
        }
      }
    }
    out.push(...res);
  }
  return out;
}
