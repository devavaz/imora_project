"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signInWithCustomToken } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { useTelegram } from "@/context/TelegramContext";

export function useTelegramAuth() {
  const { tg, isReady } = useTelegram();
  // Default to "loading" — until the Telegram SDK is ready and we've kicked
  // off the auth fetch, the gate should show a skeleton, not idle UI.
  const [status, setStatus] = useState<"loading" | "authenticated" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const didStart = useRef(false);
  const [retryNonce, setRetryNonce] = useState(0);

  const initData = tg?.initData;

  useEffect(() => {
    if (!isReady || !initData || didStart.current) return;
    didStart.current = true;

    const controller = new AbortController();

    fetch("/api/auth/telegram", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData }),
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) {
          const body = await r.json().catch(() => ({}));
          throw new Error(body.error || `Auth failed (${r.status})`);
        }
        return r.json();
      })
      .then(({ customToken }) => signInWithCustomToken(auth, customToken))
      .then(() => setStatus("authenticated"))
      .catch((err) => {
        if (err.name === "AbortError") return;
        console.error("Telegram auth error:", err);
        setError(err.message);
        setStatus("error");
        // Allow another attempt the next time the effect re-runs.
        didStart.current = false;
      });

    return () => controller.abort();
  }, [isReady, initData, retryNonce]);

  const retry = useCallback(() => {
    if (didStart.current) return;
    setStatus("loading");
    setError(null);
    setRetryNonce((n) => n + 1);
  }, []);

  return {
    status,
    isAuthenticated: status === "authenticated",
    isLoading: status === "loading",
    error,
    retry,
  };
}
