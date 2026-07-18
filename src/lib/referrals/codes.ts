/**
 * Normalize + validate teacher referral codes.
 * Stored and compared as uppercase A–Z / 0–9 / hyphen.
 */

const CODE_RE = /^[A-Z0-9][A-Z0-9-]{1,18}[A-Z0-9]$|^[A-Z0-9]{3,20}$/;

/** Strip noise and uppercase. Returns empty string if nothing left. */
export function normalizeReferralCode(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9-]/g, "");
}

/** True if the normalized code has a valid product shape. */
export function isValidReferralCodeFormat(code: string): boolean {
  if (code.length < 3 || code.length > 20) return false;
  if (code.includes("--")) return false;
  if (code.startsWith("-") || code.endsWith("-")) return false;
  return CODE_RE.test(code);
}

/**
 * Apply a student discount to a plan total.
 * Rounds to the nearest 1 000 so'm so UzCard transfers stay clean.
 */
export function applyReferralDiscount(
  totalPrice: number,
  discountPct: number,
): {
  totalPrice: number;
  discountAmount: number;
  discountPct: number;
} {
  const pct = Math.min(50, Math.max(0, Math.round(discountPct)));
  if (pct <= 0 || totalPrice <= 0) {
    return { totalPrice, discountAmount: 0, discountPct: 0 };
  }
  const raw = totalPrice * (1 - pct / 100);
  const discounted = Math.max(1000, Math.round(raw / 1000) * 1000);
  const discountAmount = Math.max(0, totalPrice - discounted);
  return { totalPrice: discounted, discountAmount, discountPct: pct };
}
