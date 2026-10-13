"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { signInWithCustomToken } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import {
  PaperPlaneTilt,
  ArrowSquareOut,
  CircleNotch,
  Keyboard,
  CheckCircle,
  ArrowLeft,
} from "@phosphor-icons/react";
import { TELEGRAM_LOGIN_URL, TELEGRAM_BOT_USERNAME } from "@/lib/telegram";

const LEN = 6;
const POLL_MS = 1500;
const SIGN_IN_ATTEMPTS = 3;

/**
 * Telegram sign-in. Shared by the sign-in modal and the standalone /login page.
 * Calls `onSuccess` once Firebase sign-in completes (caller handles redirect).
 *
 * Two paths to the same `telegram:<id>` account:
 *   • One tap (default) — open the bot on a nonce deep link, press Confirm
 *     there, and this component's poll signs the browser in. No typing.
 *   • 6-digit code (fallback) — for a browser that can't hand off to Telegram
 *     (desktop with no Telegram installed, in-app webviews). Still needed:
 *     the deep link is useless if `t.me` can't open.
 */
export default function TelegramCodeEntry({
  onSuccess,
  onOtherWays,
}: {
  onSuccess: () => void;
  onOtherWays?: () => void;
}) {
  const [link, setLink] = useState<{ nonce: string; url: string } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [approved, setApproved] = useState(false);
  const [tapError, setTapError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const doneRef = useRef(false);

  // ── One-tap: mint a nonce up front ──────────────────────────────────────
  // Minted on mount, not on click: the tap has to navigate to t.me
  // synchronously or mobile popup blockers eat it.
  const mintLink = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/telegram/session", { method: "POST" });
      if (!res.ok) throw new Error("mint failed");
      const body = (await res.json()) as { nonce: string; url: string };
      setLink({ nonce: body.nonce, url: body.url });
    } catch {
      setLink(null); // the code fallback below still works
    }
  }, []);

  useEffect(() => {
    void mintLink();
  }, [mintLink]);

  const finish = useCallback(
    async (customToken: string) => {
      if (doneRef.current) return;
      doneRef.current = true;
      setApproved(true);
      // The approval lands as the reader switches back from the Telegram app,
      // which is exactly when a phone's connection is least settled. The token
      // is good for an hour, so a rejected sign-in is retried rather than left
      // as a "Signed in" screen that never goes anywhere.
      for (let attempt = 1; attempt <= SIGN_IN_ATTEMPTS; attempt++) {
        try {
          await signInWithCustomToken(auth, customToken);
          onSuccess();
          return;
        } catch {
          if (attempt < SIGN_IN_ATTEMPTS) {
            await new Promise((r) => setTimeout(r, 1200 * attempt));
          }
        }
      }
      // Still failing: hand the button back with a fresh nonce (this one is
      // burnt) instead of holding the reader on a success screen.
      doneRef.current = false;
      setApproved(false);
      setWaiting(false);
      setTapError("Couldn't finish signing in. Check your connection and try again.");
      void mintLink();
    },
    [onSuccess, mintLink],
  );

  // ── One-tap: poll the nonce until Telegram approves it ──────────────────
  useEffect(() => {
    if (!waiting || !link) return;
    let stopped = false;

    const poll = async () => {
      if (stopped || doneRef.current) return;
      try {
        const res = await fetch(
          `/api/auth/telegram/session?nonce=${encodeURIComponent(link.nonce)}`,
        );
        if (!res.ok) return; // rate limited or a blip — the next tick retries
        const body = (await res.json()) as { status: string; customToken?: string };

        if (body.status === "approved" && body.customToken) {
          stopped = true;
          await finish(body.customToken);
        } else if (body.status === "denied" || body.status === "expired") {
          stopped = true;
          setWaiting(false);
          setTapError(
            body.status === "denied"
              ? "Cancelled in Telegram. Try again if that was you."
              : "That request expired. Open Telegram again.",
          );
          void mintLink(); // a burnt nonce is dead; hand the button a fresh one
        }
      } catch {
        /* offline for a moment — the next tick retries */
      }
    };

    const id = setInterval(poll, POLL_MS);
    // Coming back from the Telegram app is the likeliest moment for the
    // approval to have landed, and background tabs get their timers throttled.
    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    void poll();

    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [waiting, link, finish, mintLink]);

  const onTap = () => {
    setTapError(null);
    setWaiting(true);
  };

  if (approved) {
    return (
      <div className="flex flex-col items-center py-8">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2AABEE]/10">
          <CheckCircle size={32} weight="fill" className="text-[#2AABEE]" />
        </span>
        <p className="mt-4 text-base font-bold text-foreground">Signed in</p>
        <p className="mt-1 text-sm text-muted">Taking you through…</p>
      </div>
    );
  }

  if (showCode) {
    return (
      <CodeEntry
        onSuccess={onSuccess}
        onBack={() => setShowCode(false)}
      />
    );
  }

  return (
    <div className="flex w-full flex-col">
      <a
        href={link?.url ?? TELEGRAM_LOGIN_URL}
        target="_blank"
        rel="noreferrer"
        onClick={link ? onTap : undefined}
        aria-disabled={!link}
        aria-busy={!link}
        className={`group flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#2AABEE] py-3.5 text-[15px] font-bold text-white shadow-[0_1px_0_rgba(255,255,255,0.2)_inset] transition-all hover:bg-[#1c9ce0] hover:shadow-[0_10px_28px_rgba(42,171,238,0.32)] active:scale-[0.98] ${
          link ? "" : "pointer-events-none opacity-60"
        }`}
      >
        {waiting ? (
          <CircleNotch size={18} weight="bold" className="animate-spin" />
        ) : (
          <PaperPlaneTilt size={18} weight="fill" />
        )}
        {waiting ? "Reopen Telegram" : "Open Telegram"}
        {!waiting && (
          <ArrowSquareOut
            size={15}
            weight="bold"
            className="opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        )}
      </a>

      {waiting ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 rounded-2xl bg-[#2AABEE]/[0.07] px-4 py-4 text-center ring-1 ring-[#2AABEE]/15"
        >
          <p className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#1a8fd1]">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2AABEE] opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#2AABEE]" />
            </span>
            Waiting — tap this in Telegram, then come back
          </p>
          <div className="mt-3 flex justify-center">
            <ConfirmChip size="lg" />
          </div>
        </div>
      ) : (
        <p className="mt-4 text-center text-[13px] leading-relaxed text-muted">
          You&apos;ll tap <ConfirmChip /> in the chat.
        </p>
      )}

      {tapError && (
        <p role="alert" className="mt-3 text-center text-xs font-medium text-red-500">
          {tapError}
        </p>
      )}

      <div className="mt-5 flex items-center gap-3">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-muted">or</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <button
        type="button"
        onClick={() => setShowCode(true)}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-muted transition-colors hover:bg-surface hover:text-foreground"
      >
        <Keyboard size={16} weight="bold" />
        Use a 6-digit code
      </button>
      {onOtherWays && (
        <button
          type="button"
          onClick={onOtherWays}
          className="mt-2 flex w-full items-center justify-center gap-1.5 py-2 text-xs font-semibold text-muted transition-colors hover:text-foreground"
        >
          <ArrowLeft size={15} weight="bold" />
          Other ways to sign in
        </button>
      )}
    </div>
  );
}

function ConfirmChip({ size = "sm" }: { size?: "sm" | "lg" }) {
  const large = size === "lg";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border border-border bg-white align-middle font-semibold tracking-tight text-foreground shadow-[0_1px_0_rgba(0,0,0,0.04)] ${
        large ? "px-3.5 py-2 text-sm" : "px-1.5 py-0.5 text-[11px]"
      }`}
    >
      <span aria-hidden>✅</span>
      Ha, bu men
    </span>
  );
}

/**
 * The 6-digit fallback: open the bot → /login → get a code → type it.
 * Kept because the deep link needs a browser that can hand off to Telegram.
 */
function CodeEntry({
  onSuccess,
  onBack,
}: {
  onSuccess: () => void;
  onBack: () => void;
}) {
  const [digits, setDigits] = useState<string[]>(Array(LEN).fill(""));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const focus = (i: number) => inputs.current[Math.max(0, Math.min(LEN - 1, i))]?.focus();

  const reset = () => {
    setDigits(Array(LEN).fill(""));
    focus(0);
  };

  const submit = async (code: string) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/telegram/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Login failed. Try again.");
      await signInWithCustomToken(auth, body.customToken);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed. Try again.");
      setSubmitting(false);
      reset();
    }
  };

  const place = (start: number, chars: string[]) => {
    const next = [...digits];
    chars.slice(0, LEN - start).forEach((c, k) => (next[start + k] = c));
    setDigits(next);
    const filled = next.join("");
    if (filled.length === LEN && !next.includes("")) submit(filled);
    else focus(start + chars.length);
  };

  const onChange = (i: number, raw: string) => {
    const d = raw.replace(/\D/g, "");
    if (!d) {
      const next = [...digits];
      next[i] = "";
      setDigits(next);
      return;
    }
    place(i, d.split("")); // handles single keypress and multi-digit paste alike
  };

  const onKeyDown = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i > 0) {
      e.preventDefault();
      const next = [...digits];
      next[i - 1] = "";
      setDigits(next);
      focus(i - 1);
    } else if (e.key === "ArrowLeft") focus(i - 1);
    else if (e.key === "ArrowRight") focus(i + 1);
  };

  return (
    <div className="flex w-full flex-col">
      <p className="text-center text-sm leading-relaxed text-muted">
        Message{" "}
        <span className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[13px] font-semibold text-foreground">
          /login
        </span>{" "}
        to{" "}
        <a
          href={TELEGRAM_LOGIN_URL}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-[#2AABEE] hover:underline"
        >
          @{TELEGRAM_BOT_USERNAME}
        </a>
        , then enter the code.
      </p>

      <div className="mt-5 flex items-center justify-center gap-1.5 sm:gap-2" dir="ltr">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => { inputs.current[i] = el; }}
            value={d}
            onChange={(e) => onChange(i, e.target.value)}
            onKeyDown={(e) => onKeyDown(i, e)}
            onFocus={(e) => e.target.select()}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={LEN}
            disabled={submitting}
            aria-label={`Digit ${i + 1}`}
            className={`h-12 w-10 rounded-xl border-[1.5px] bg-white text-center font-mono text-xl font-bold text-foreground transition-all focus:outline-none focus:ring-2 focus:ring-[#2AABEE]/20 disabled:opacity-50 sm:h-[3.25rem] sm:w-11 ${
              d ? "border-[#2AABEE]" : "border-border"
            } focus:border-[#2AABEE]`}
          />
        ))}
      </div>

      <div className="mt-3 min-h-[18px] text-center">
        {submitting ? (
          <span className="flex items-center justify-center gap-1.5 text-xs font-medium text-muted">
            <CircleNotch size={14} weight="bold" className="animate-spin" />
            Verifying…
          </span>
        ) : error ? (
          <p className="text-xs font-medium text-red-500">{error}</p>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onBack}
        className="mt-4 flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft size={15} weight="bold" />
        Back to one-tap
      </button>
    </div>
  );
}
