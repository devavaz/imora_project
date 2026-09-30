/** Format a band like 6.5 → "6.5", 7 → "7.0". */
export function formatBand(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "N/A";
  return n.toFixed(1);
}
