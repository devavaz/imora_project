"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { fetchWithSessionRetry } from "@/lib/session-client";
import { TELEGRAM_BOT_URL } from "@/lib/telegram";

/**
 * Claim your Imora account for the Telegram Mini App.
 *
 * **The whole page exists because Google cannot run inside Telegram.**
 * `signInWithPopup` needs a popup the client blocks, and `signInWithRedirect`
 * is broken in the cross-origin iframe Telegram Desktop embeds a Mini App in.
 * So the Mini App sends the reader out here, where the site's own sign-in —
 * Google, email, all of it — already works, and the only new thing is one
 * button that binds the two identities together.
 *
 * It is deliberately **not** in `isPublicPath`: a signed-out visitor should
 * meet `AuthGate`'s modal, which is exactly the sign-in this page needs them
 * to complete. The page itself renders only once there is a user.
 */
export default function LinkTelegramPage() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}

type State =
  | { kind: "ready" }
  | { kind: "working" }
  | { kind: "done" }
  | { kind: "failed"; message: string };

function Body() {
  const params = useSearchParams();
  const token = params.get("t") ?? "";
  const { user, loading } = useAuth();
  const [state, setState] = useState<State>({ kind: "ready" });

  // Nothing to do without a token — someone has opened the bare URL. Derived
  // rather than set from an effect: it is a fact about the address bar, not a
  // thing that happens.
  const usable = /^[0-9a-f]{32}$/.test(token);
  const view: State = !usable
    ? { kind: "failed", message: "Open this from the Imora Mini App in Telegram." }
    : state;

  // No `useCallback`: the React Compiler is on in this app and memoizes for
  // itself, and a hand-written dependency list it cannot verify makes it skip
  // the whole component.
  async function claim() {
    setState({ kind: "working" });
    try {
      const res = await fetchWithSessionRetry("/api/auth/telegram/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setState({ kind: "failed", message: body.error ?? "Could not link that account." });
        return;
      }
      setState({ kind: "done" });
    } catch {
      setState({ kind: "failed", message: "Could not reach Imora. Try again." });
    }
  }

  if (loading || !user) return null;

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center gap-5 px-6 py-16">
      <h1 className="text-2xl font-bold tracking-tight">Link your Telegram</h1>

      {view.kind === "done" ? (
        <>
          <p className="text-muted leading-relaxed">
            Done. Reopen the Imora Mini App in Telegram — it will sign you in as{" "}
            <strong className="text-foreground">
              {user.displayName || user.email || "this account"}
            </strong>
            , with all your progress.
          </p>
          <a
            href={TELEGRAM_BOT_URL}
            className="rounded-xl bg-primary px-5 py-3 text-center font-semibold text-white"
          >
            Back to Telegram
          </a>
        </>
      ) : (
        <>
          <p className="text-muted leading-relaxed">
            You are signed in as{" "}
            <strong className="text-foreground">
              {user.displayName || user.email || "this account"}
            </strong>
            . Linking means the Imora Mini App opens on this account — the same
            plan, XP and streak — instead of making a separate one.
          </p>

          {view.kind === "failed" && (
            <p className="rounded-xl bg-coral/10 px-4 py-3 text-sm text-coral">{view.message}</p>
          )}

          <button
            type="button"
            disabled={view.kind === "working" || !usable}
            onClick={() => void claim()}
            className="rounded-xl bg-primary px-5 py-3 font-semibold text-white disabled:opacity-50"
          >
            {view.kind === "working" ? "Linking…" : "Link this account"}
          </button>

          <p className="text-sm text-muted">
            Signed in as the wrong account? Sign out, sign back in as the right
            one, and open this link again from the Mini App.
          </p>
        </>
      )}
    </main>
  );
}
