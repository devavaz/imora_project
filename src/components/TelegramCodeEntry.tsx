"use client";

import { useRef, useState } from "react";
import { signInWithCustomToken } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { PaperPlaneTilt, ArrowSquareOut, CircleNotch } from "@phosphor-icons/react";

// TODO: create a dedicated IELTS Telegram bot and set its username here.
const BOT_URL = "https://t.me/imoraieltsbot";
const LEN = 6;

/**
 * Telegram 6-digit login: open the bot → /login → get a code → type it.
 * Shared by the sign-in modal and the standalone /login page.
 * Calls `onSuccess` once Firebase sign-in completes (caller handles redirect).
 */
export default function TelegramCodeEntry({ onSuccess }: { onSuccess: () => void }) {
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
    <div className="flex flex-col items-center">
      {/* Step 1 — open the bot */}
      <a
        href={BOT_URL}
        target="_blank"
        rel="noreferrer"
        className="group flex w-full items-center justify-center gap-2 rounded-xl bg-[#2AABEE] py-3 text-sm font-bold text-white transition-all hover:bg-[#1c9ce0] hover:shadow-[0_8px_24px_rgba(42,171,238,0.35)] active:scale-[0.98]"
      >
        <PaperPlaneTilt size={18} weight="fill" />
        Open @imoraieltsbot
        <ArrowSquareOut size={15} weight="bold" className="opacity-70 transition-transform group-hover:translate-x-0.5" />
      </a>
      <p className="mt-2.5 text-center text-xs leading-relaxed text-muted">
        Send <span className="rounded bg-surface px-1 py-0.5 font-mono font-semibold text-foreground">/login</span> to the bot and enter the 6-digit code below
      </p>

      {/* Step 2 — segmented code input */}
      <div className="mt-5 flex items-center gap-2" dir="ltr">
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

      {/* Status row */}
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
