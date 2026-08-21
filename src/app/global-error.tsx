"use client";

// Last-resort error boundary. Catches errors thrown in the ROOT layout itself
// (which the regular error.tsx cannot, since it lives inside that layout).
// Because it replaces the whole document, it must render its own <html>/<body>.

import { useEffect } from "react";
import { reportClientError } from "@/lib/report-error";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
          margin: 0,
          padding: "0 24px",
        }}
      >
        <div style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: "#0f172a" }}>
            The app hit an unexpected error
          </h1>
          <p style={{ marginTop: 12, fontSize: 14, color: "#475569", lineHeight: 1.6 }}>
            Please reload the page. If it keeps happening, contact support.
          </p>
          <button
            onClick={reset}
            style={{
              marginTop: 24,
              borderRadius: 6,
              background: "#1e293b",
              color: "#fff",
              border: "none",
              padding: "8px 16px",
              fontSize: 14,
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Reload
          </button>
        </div>
      </body>
    </html>
  );
}
