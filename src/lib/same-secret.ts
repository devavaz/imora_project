import "server-only";
import { timingSafeEqual } from "node:crypto";

/**
 * Compare a caller-supplied secret against the configured one in constant
 * time. `===` returns at the first differing byte, which leaks how much of a
 * guess was right through response timing.
 */
export function sameSecret(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  // `timingSafeEqual` throws on a length mismatch, which is itself the leak it
  // exists to prevent — so compare lengths without branching on the result.
  if (left.length !== right.length) {
    timingSafeEqual(left, left);
    return false;
  }
  return timingSafeEqual(left, right);
}
