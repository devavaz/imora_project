"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CircleNotch,
  Tag,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import { normalizeReferralCode } from "@/lib/referrals/codes";
import { PENDING_REFERRAL_KEY } from "./config";
import { cn } from "@/lib/utils";

export type AppliedReferral = {
  code: string;
  discountPct: number;
  teacherDisplayName: string;
};

type Props = {
  /** Initial code from ?ref= */
  initialCode?: string | null;
  value: AppliedReferral | null;
  onChange: (next: AppliedReferral | null) => void;
};

function persistPending(code: string | null) {
  try {
    if (code) sessionStorage.setItem(PENDING_REFERRAL_KEY, code);
    else sessionStorage.removeItem(PENDING_REFERRAL_KEY);
  } catch {
    /* private mode */
  }
}

/** What the reader sees when the server refuses to link a code. */
function applyErrorMessage(status: number): string {
  if (status === 400) return "That's your own code. It's for your students.";
  if (status === 409) return "Your account already uses another teacher's code.";
  if (status === 429) return "Too many tries. Wait a minute and try again.";
  if (status === 404) return "That promo isn't active. Check spelling or ask your teacher.";
  return "Couldn't apply the code. Try again.";
}

function readPending(): string {
  try {
    return sessionStorage.getItem(PENDING_REFERRAL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function ReferralCodeBox({ initialCode, value, onChange }: Props) {
  const { user, sessionSyncing } = useAuth();
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const applyCode = useCallback(
    async (raw: string, opts?: { silent?: boolean }) => {
      const code = normalizeReferralCode(raw);
      if (!code) {
        if (!opts?.silent) setError("Enter a code");
        return false;
      }

      setLoading(true);
      setError(null);
      try {
        if (user && !sessionSyncing) {
          const res = await fetch("/api/referrals/apply", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code }),
          });
          const data = await res.json().catch(() => ({}));
          // Signed in, the server's link is the only thing that counts. The
          // discount used to fall back to the public check when linking
          // failed, so a teacher's own code, or a busy server, showed the
          // student price while no teacher was ever credited.
          if (!res.ok) {
            setError(applyErrorMessage(res.status));
            return false;
          }
          onChange({
            code: data.code,
            discountPct: data.discountPct,
            teacherDisplayName:
              typeof data.teacherDisplayName === "string"
                ? data.teacherDisplayName
                : "Partner",
          });
          persistPending(data.code);
          return true;
        }

        const res = await fetch(
          `/api/referrals/validate?code=${encodeURIComponent(code)}`,
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.valid) {
          if (!opts?.silent) setError(applyErrorMessage(res.ok ? 404 : res.status));
          return false;
        }
        onChange({
          code: data.code,
          discountPct: data.discountPct,
          // Public validate no longer returns teacher name
          teacherDisplayName: "Partner",
        });
        persistPending(data.code);
        return true;
      } catch {
        if (!opts?.silent) setError("Could not check code");
        return false;
      } finally {
        setLoading(false);
      }
    },
    [user, sessionSyncing, onChange],
  );

  useEffect(() => {
    if (bootstrapped) return;
    if (sessionSyncing) return;

    let cancelled = false;
    (async () => {
      if (user) {
        try {
          const res = await fetch("/api/referrals/me");
          if (res.ok) {
            const data = await res.json();
            if (data.applied?.code && !cancelled) {
              onChange({
                code: data.applied.code,
                discountPct: data.applied.discountPct,
                teacherDisplayName: data.applied.teacherDisplayName ?? "Teacher",
              });
              persistPending(data.applied.code);
              setBootstrapped(true);
              return;
            }
          }
        } catch {
          /* continue */
        }
      }

      const fromUrl = normalizeReferralCode(initialCode ?? "");
      const fromPending = normalizeReferralCode(readPending());
      const candidate = fromUrl || fromPending;
      if (candidate) {
        await applyCode(candidate, { silent: true });
        if (fromUrl) setInput(fromUrl);
      }
      if (!cancelled) setBootstrapped(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [user, sessionSyncing, initialCode, applyCode, onChange, bootstrapped]);

  // A code checked while signed out is only a preview. Link it once they sign
  // in, and drop the discount if the server will not — otherwise the pricing
  // shows a price no teacher is credited for.
  useEffect(() => {
    if (!user || sessionSyncing || !value?.code) return;
    let cancelled = false;
    void fetch("/api/referrals/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: value.code }),
    })
      .then((res) => {
        if (cancelled || res.ok) return;
        onChange(null);
        persistPending(null);
        setError(applyErrorMessage(res.status));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, sessionSyncing, value?.code, onChange]);

  function clear() {
    onChange(null);
    setInput("");
    setError(null);
    persistPending(null);
  }

  // Applied chip — compact, matches partners highlight cards density
  if (value) {
    return (
      <div className="mb-5 md:mb-6">
        <div className="flex items-center gap-2.5 rounded-xl border border-primary/20 bg-primary/[0.06] px-3 py-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <Tag size={12} weight="fill" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-bold leading-tight text-foreground">
              <span className="font-mono tracking-wide text-primary">
                {value.code}
              </span>
              <span className="text-muted-foreground"> · </span>
              {value.discountPct}% off
            </p>
            <p className="mt-0.5 truncate text-[11px] leading-snug text-muted-foreground">
              {value.teacherDisplayName}
              {!user && " · sign in when you pay"}
            </p>
          </div>
          <button
            type="button"
            onClick={clear}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-muted-foreground transition-colors hover:bg-white/80 hover:text-foreground"
            aria-label="Remove promo code"
          >
            <X size={11} weight="bold" />
            Remove
          </button>
        </div>
      </div>
    );
  }

  const shellClass =
    "flex min-h-[52px] items-center gap-2.5 rounded-xl border bg-white px-3 py-1.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors";

  function dismissError() {
    setError(null);
    // Focus after paint so the input is mounted again
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }

  // Error reuses the same card shell (not nested in <form> — Edit was unreliable there)
  if (error) {
    return (
      <div className="mb-5 md:mb-6">
        <div
          role="alert"
          className={cn(shellClass, "border-rose-300/90 bg-rose-50/50")}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600">
            <WarningCircle size={16} weight="fill" />
          </span>
          <div className="min-w-0 flex-1 py-0.5">
            {/* Same main/subtext type as /partners highlight cards */}
            <p className="text-[12.5px] font-black leading-tight text-foreground">
              Code not applied
            </p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              {error}
            </p>
          </div>
          <button
            type="button"
            onClick={dismissError}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-black text-foreground ring-1 ring-border/80 transition-colors hover:bg-secondary/60 active:scale-[0.98]"
          >
            <X size={11} weight="bold" />
            Edit
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-5 md:mb-6">
      <form
        className={cn(shellClass, "border-border/80")}
        onSubmit={(e) => {
          e.preventDefault();
          void applyCode(input);
        }}
      >
        <Tag size={14} className="shrink-0 text-muted-foreground/80" />
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value.toUpperCase());
            setError(null);
          }}
          placeholder="Teacher promo code"
          autoComplete="off"
          spellCheck={false}
          className={cn(
            "min-w-0 flex-1 bg-transparent py-1.5 text-[12.5px] font-semibold uppercase tracking-wide text-foreground outline-none",
            "placeholder:normal-case placeholder:tracking-normal placeholder:font-medium placeholder:text-muted-foreground/65",
          )}
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg bg-secondary px-2.5 py-1.5 text-[11px] font-black text-foreground transition-colors hover:bg-secondary/80 disabled:opacity-45"
        >
          {loading ? (
            <CircleNotch size={12} className="animate-spin" />
          ) : (
            <Check size={12} weight="bold" />
          )}
          Apply
        </button>
      </form>
    </div>
  );
}
