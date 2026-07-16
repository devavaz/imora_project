/**
 * Detect Firebase Admin / gRPC resource exhaustion so routes can soft-fail
 * (return empty/local fallbacks) instead of 500s that break the whole page.
 *
 * Admin SDK errors vary by version:
 *   { code: 8, details: "Quota exceeded." }
 *   { code: "resource-exhausted", message: "8 RESOURCE_EXHAUSTED: ..." }
 *   Error message only: "Error: 8 RESOURCE_EXHAUSTED: Quota exceeded."
 */

export function isFirestoreQuotaError(err: unknown): boolean {
  if (err == null) return false;

  // Flatten every common field + toString into one haystack.
  const parts: string[] = [];
  if (typeof err === "string") parts.push(err);
  if (err instanceof Error) {
    parts.push(err.message, err.name, String(err));
  }
  if (typeof err === "object") {
    const e = err as Record<string, unknown>;
    for (const k of ["code", "status", "statusCode", "details", "message", "name"]) {
      if (e[k] != null) parts.push(String(e[k]));
    }
    // Nested gRPC status
    const status = e.status as Record<string, unknown> | undefined;
    if (status && typeof status === "object") {
      if (status.code != null) parts.push(String(status.code));
      if (status.details != null) parts.push(String(status.details));
    }
    try {
      parts.push(JSON.stringify(err));
    } catch {
      // circular
    }
  }

  const hay = parts.join(" ").toLowerCase();

  // Numeric / string gRPC codes
  const code = typeof err === "object" && err !== null ? (err as { code?: unknown }).code : undefined;
  if (code === 8 || code === "8") return true;
  if (typeof code === "string" && code.toLowerCase().includes("resource-exhausted")) {
    return true;
  }

  return (
    hay.includes("quota exceeded") ||
    hay.includes("resource_exhausted") ||
    hay.includes("resource-exhausted") ||
    hay.includes("resourceexhausted") ||
    /\b8\b/.test(hay) && hay.includes("exhausted")
  );
}

/** Any Firestore/Admin failure we should treat as non-fatal for optional features. */
export function isFirestoreTransientError(err: unknown): boolean {
  if (isFirestoreQuotaError(err)) return true;
  if (err == null) return false;
  const hay = `${err instanceof Error ? err.message : ""} ${String(err)}`.toLowerCase();
  return (
    hay.includes("unavailable") ||
    hay.includes("deadline exceeded") ||
    hay.includes("timeout") ||
    hay.includes("econnreset") ||
    hay.includes("socket hang up")
  );
}
