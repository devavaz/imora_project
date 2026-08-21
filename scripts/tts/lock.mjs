/**
 * Exclusive file lock for short read-modify-write sections
 * (episodes.json, tts-studio/meta.json) when several studio jobs run at once.
 */
import { openSync, closeSync, unlinkSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export function withLock(lockPath, fn, timeoutMs = 30_000) {
  mkdirSync(dirname(lockPath), { recursive: true });
  const start = Date.now();
  while (true) {
    try {
      const fd = openSync(lockPath, "wx");
      try {
        return fn();
      } finally {
        try {
          closeSync(fd);
        } catch {
          /* already closed */
        }
        try {
          unlinkSync(lockPath);
        } catch {
          /* already gone */
        }
      }
    } catch {
      if (Date.now() - start > timeoutMs) {
        throw new Error(`Timed out waiting for lock ${lockPath}`);
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 80);
    }
  }
}
