/**
 * Client error reporter. Posts a short digest to /api/client-error so
 * production crashes show up in server logs. If Sentry is loaded on
 * window (NEXT_PUBLIC_SENTRY_DSN + snippet), it is also forwarded there.
 */

export function reportClientError(error: unknown, extras?: Record<string, unknown>): void {
  const message = error instanceof Error ? error.message : String(error ?? "unknown");
  const stack = error instanceof Error ? error.stack : undefined;
  const digest =
    error && typeof error === "object" && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";

  console.error("Client error:", error);

  const sentry = (globalThis as { Sentry?: { captureException: (e: unknown) => void } }).Sentry;
  try {
    sentry?.captureException(error);
  } catch {
    /* ignore */
  }

  if (typeof fetch !== "function") return;
  try {
    void fetch("/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        message: message.slice(0, 500),
        stack: stack?.slice(0, 2000),
        digest: digest.slice(0, 80),
        path: typeof window !== "undefined" ? window.location.pathname : undefined,
        extras,
      }),
    });
  } catch {
    /* ignore */
  }
}
