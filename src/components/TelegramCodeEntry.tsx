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
} from "@phosphor-icons/react";
import { TELEGRAM_LOGIN_URL, TELEGRAM_BOT_USERNAME } from "@/lib/telegram";

const LEN = 6;
const POLL_MS = 1500;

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
export default function TelegramCodeEntry({ onSuccess }: { onSuccess: () => void }) {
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
      await signInWithCustomToken(auth, customToken);
      onSuccess();
    },
    [onSuccess],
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
              ? "Telegramda bekor qilindi. / Cancelled in Telegram."
              : "So'rov muddati tugadi. Qaytadan urining. / That request expired — try again.",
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
      <div className="flex flex-col items-center py-6">
        <CheckCircle size={40} weight="fill" className="text-[#2AABEE]" />
        <p className="mt-3 text-sm font-semibold text-foreground">
          Kirildi / Signed in
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {/* One tap — open the bot on a nonce deep link */}
      <a
        href={link?.url ?? TELEGRAM_LOGIN_URL}
        target="_blank"
        rel="noreferrer"
        onClick={link ? onTap : undefined}
        aria-disabled={!link}
        className={`group flex w-full items-center justify-center gap-2 rounded-xl bg-[#2AABEE] py-3 text-sm font-bold text-white transition-all hover:bg-[#1c9ce0] hover:shadow-[0_8px_24px_rgba(42,171,238,0.35)] active:scale-[0.98] ${
          link ? "" : "pointer-events-none opacity-60"
        }`}
      >
        <PaperPlaneTilt size={18} weight="fill" />
        Telegram bilan kirish / Sign in with Telegram
        <ArrowSquareOut size={15} weight="bold" className="opacity-70 transition-transform group-hover:translate-x-0.5" />
      </a>

      {waiting ? (
        <div className="mt-3.5 flex flex-col items-center gap-1.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <CircleNotch size={14} weight="bold" className="animate-spin text-[#2AABEE]" />
            Telegramda tasdiqlang / Waiting for your confirmation
          </span>
          <p className="text-center text-xs leading-relaxed text-muted">
            Telegramda{" "}
            <span className="font-semibold text-foreground">Start</span> (agar chiqsa) va{" "}
            <span className="font-semibold text-foreground">✅ Ha, bu men</span> tugmalarini bosing — keyin shu sahifaga qayting.
          </p>
        </div>
      ) : (
        <p className="mt-2.5 text-center text-xs leading-relaxed text-muted">
          Tugmani bosing, so&apos;ng Telegramda{" "}
          <span className="rounded bg-surface px-1 py-0.5 font-semibold text-foreground">
            ✅ Ha, bu men
          </span>{" "}
          tugmasini bosing. Kod kiritish shart emas — sayt o&apos;zi kiritadi.
        </p>
      )}

      {tapError && (
        <p className="mt-2 text-center text-xs font-medium text-red-500">{tapError}</p>
      )}

      {/* Fallback — the original 6-digit code path */}
      {showCode ? (
        <CodeEntry onSuccess={onSuccess} />
      ) : (
        <button
          type="button"
          onClick={() => setShowCode(true)}
          className="mt-5 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-foreground"
        >
          <Keyboard size={15} weight="bold" />
          Kod bilan kirish / Use a 6-digit code instead
        </button>
      )}
    </div>
  );
}

/**
 * The 6-digit fallback: open the bot → /login → get a code → type it.
 * Kept because the deep link needs a browser that can hand off to Telegram.
 */
function CodeEntry({ onSuccess }: { onSuccess: () => void }) {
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
    <div className="mt-6 flex w-full flex-col items-center border-t border-border pt-5">
      <p className="text-center text-xs leading-relaxed text-muted">
        <a
          href={TELEGRAM_LOGIN_URL}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-[#2AABEE] hover:underline"
        >
          @{TELEGRAM_BOT_USERNAME}
        </a>{" "}
        botiga <span className="rounded bg-surface px-1 py-0.5 font-mono font-semibold text-foreground">/login</span> yuboring va 6 xonali kodni kiriting
      </p>

      <div className="mt-4 flex items-center gap-2" dir="ltr">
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
            className={`h-13 w-11 rounded-xl border-[1.5px] bg-white text-center font-mono text-xl font-bold text-foreground transition-all focus:outline-none focus:ring-2 focus:ring-[#2AABEE]/20 disabled:opacity-50 ${
              d ? "border-[#2AABEE]" : "border-border"
            } focus:border-[#2AABEE]`}
            style={{ height: "3.25rem" }}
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
    </div>
  );
}
