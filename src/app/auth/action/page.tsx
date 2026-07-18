"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  applyActionCode,
  checkActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from "firebase/auth";
import {
  ArrowRight,
  CheckCircle,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Lock,
  SpinnerGap,
  WarningCircle,
} from "@phosphor-icons/react";
import { auth } from "@/lib/firebase/client";

type Mode = "resetPassword" | "verifyEmail" | "recoverEmail" | string;
type Status = "loading" | "form" | "success" | "error";

function friendlyError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  switch (code) {
    case "auth/expired-action-code":
      return "This link has expired. Request a new one and try again.";
    case "auth/invalid-action-code":
      return "This link is invalid or was already used.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/user-not-found":
      return "No account found for this link.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    default:
      return err instanceof Error ? err.message : "Something went wrong.";
  }
}

function AuthActionInner() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const mode = (searchParams.get("mode") || "") as Mode;
  const oobCode = searchParams.get("oobCode") || "";
  const continueUrl = searchParams.get("continueUrl") || "/home";

  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  /** Relative path on get9, or absolute URL for partner console / localhost. */
  const safeContinue = useMemo(() => {
    try {
      if (continueUrl.startsWith("/")) return continueUrl;
      const u = new URL(continueUrl);
      const host = u.hostname;
      // Partner console (same Firebase project) — full redirect after verify.
      if (host === "partner.get9.uz" || host === "www.partner.get9.uz") {
        return u.toString();
      }
      // Local partner / student dev servers.
      if (host === "localhost" || host === "127.0.0.1") {
        return u.toString();
      }
      if (
        u.origin === window.location.origin ||
        host === "get9.uz" ||
        host === "www.get9.uz"
      ) {
        return `${u.pathname}${u.search}${u.hash}` || "/home";
      }
    } catch {
      /* fall through */
    }
    return "/home";
  }, [continueUrl]);

  const runVerifyOrRecover = useCallback(async () => {
    if (!oobCode) {
      setError("Missing action code. Open the link from your email.");
      setStatus("error");
      return;
    }

    try {
      if (mode === "verifyEmail") {
        await applyActionCode(auth, oobCode);
        if (auth.currentUser) {
          await auth.currentUser.reload();
          await auth.currentUser.getIdToken(true);
        }
        setStatus("success");
        return;
      }

      if (mode === "recoverEmail") {
        const info = await checkActionCode(auth, oobCode);
        setEmail(info.data.email ?? null);
        await applyActionCode(auth, oobCode);
        setStatus("success");
        return;
      }

      setError("Unknown action. Open the latest link from your email.");
      setStatus("error");
    } catch (err) {
      setError(friendlyError(err));
      setStatus("error");
    }
  }, [mode, oobCode]);

  useEffect(() => {
    if (!mode || !oobCode) {
      setError("This page is for email links only. Request a new link from Get9.");
      setStatus("error");
      return;
    }

    if (mode === "resetPassword") {
      verifyPasswordResetCode(auth, oobCode)
        .then((addr) => {
          setEmail(addr);
          setStatus("form");
        })
        .catch((err) => {
          setError(friendlyError(err));
          setStatus("error");
        });
      return;
    }

    void runVerifyOrRecover();
  }, [mode, oobCode, runVerifyOrRecover]);

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Password should be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, password);
      setStatus("success");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === "resetPassword"
      ? status === "success"
        ? "Password updated"
        : "Set a new password"
      : mode === "verifyEmail"
        ? status === "success"
          ? "Email verified"
          : "Verifying email"
        : mode === "recoverEmail"
          ? status === "success"
            ? "Email restored"
            : "Restoring email"
          : "Account";

  const subtitle =
    status === "loading"
      ? "One moment…"
      : status === "error"
        ? "We couldn’t complete this action"
        : mode === "resetPassword" && status === "form"
          ? email
            ? email
            : "Choose a strong password"
          : mode === "resetPassword" && status === "success"
            ? "You can sign in with your new password."
            : mode === "verifyEmail" && status === "success"
              ? "You’re all set. Welcome to Get9."
              : mode === "recoverEmail" && status === "success"
                ? email
                  ? `Restored to ${email}`
                  : "Your previous email has been restored."
                : "";

  const icon =
    status === "loading" ? (
      <SpinnerGap size={26} className="animate-spin text-primary" />
    ) : status === "error" ? (
      <WarningCircle size={26} weight="duotone" className="text-coral" />
    ) : status === "success" ? (
      <CheckCircle size={26} weight="duotone" className="text-primary" />
    ) : mode === "resetPassword" ? (
      <Lock size={26} weight="duotone" className="text-primary" />
    ) : (
      <EnvelopeSimple size={26} weight="duotone" className="text-primary" />
    );

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Frosted backdrop — same language as AuthModal */}
      <div
        className="absolute inset-0 bg-foreground/35 backdrop-blur-md animate-[fadeIn_0.2s_ease-out]"
        aria-hidden
      />

      {/* Centered modal */}
      <div
        className="relative z-10 w-full max-w-[400px] animate-[slideUp_0.3s_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-action-title"
      >
        <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_80px_rgba(0,0,0,0.14)]">
          {/* Header */}
          <div className="px-8 pt-8 pb-1 text-center">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10">
              {icon}
            </div>
            <h1
              id="auth-action-title"
              className="text-2xl font-black tracking-tight text-foreground"
            >
              {title}
            </h1>
            {subtitle && (
              <p
                className={`mt-1.5 text-sm text-muted ${
                  status === "form" && email ? "font-semibold text-foreground/80" : ""
                }`}
              >
                {subtitle}
              </p>
            )}
          </div>

          {/* Body */}
          <div className="px-8 pt-5 pb-8">
            {status === "loading" && (
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
                  <div className="h-full w-1/2 animate-pulse rounded-full bg-primary/50" />
                </div>
                <p className="text-xs text-muted">Securing your account…</p>
              </div>
            )}

            {status === "error" && (
              <div className="space-y-4">
                <p className="rounded-xl border border-coral/20 bg-coral/5 px-3.5 py-3 text-center text-sm font-medium leading-relaxed text-coral">
                  {error}
                </p>
                <Link
                  href="/"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98]"
                >
                  Back to Get9
                  <ArrowRight size={16} weight="bold" />
                </Link>
              </div>
            )}

            {status === "form" && mode === "resetPassword" && (
              <form onSubmit={handleResetSubmit} className="space-y-3.5">
                <div className="group relative">
                  <Lock
                    size={18}
                    weight="duotone"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-primary"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="New password"
                    autoComplete="new-password"
                    autoFocus
                    className="w-full rounded-xl border-[1.5px] border-border bg-white py-3 pl-10 pr-11 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-foreground"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                  </button>
                </div>

                <div className="group relative">
                  <Lock
                    size={18}
                    weight="duotone"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-primary"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="Confirm password"
                    autoComplete="new-password"
                    className="w-full rounded-xl border-[1.5px] border-border bg-white py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </div>

                {error && (
                  <p className="text-xs font-medium text-red-500">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Updating…" : "Update password"}
                  {!submitting && <ArrowRight size={16} weight="bold" />}
                </button>
              </form>
            )}

            {status === "success" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    if (mode === "resetPassword") {
                      router.push("/");
                      return;
                    }
                    // Absolute partner / localhost continue URLs leave this host.
                    if (
                      safeContinue.startsWith("http://") ||
                      safeContinue.startsWith("https://")
                    ) {
                      window.location.assign(safeContinue);
                      return;
                    }
                    router.push(safeContinue);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98]"
                >
                  {mode === "resetPassword"
                    ? "Sign in"
                    : safeContinue.includes("partner.get9.uz") ||
                        safeContinue.includes("localhost")
                      ? "Continue to Partner"
                      : "Continue to Get9"}
                  <ArrowRight size={16} weight="bold" />
                </button>
                {mode === "verifyEmail" && (
                  <p className="text-center text-xs leading-relaxed text-muted">
                    If Get9 is open in another tab, switch back — it unlocks automatically.
                  </p>
                )}
              </div>
            )}

            {/* Footer link */}
            {status !== "loading" && (
              <p className="mt-6 text-center text-xs leading-relaxed text-muted">
                Having trouble? Email{" "}
                <a
                  href="mailto:support@get9.uz"
                  className="font-semibold text-primary transition-colors hover:text-primary-hover"
                >
                  support@get9.uz
                </a>{" "}
                or Telegram{" "}
                <a
                  href="https://t.me/askget9"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary transition-colors hover:text-primary-hover"
                >
                  @askget9
                </a>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ModalShellFallback() {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-foreground/35 backdrop-blur-md" aria-hidden />
      <div className="relative z-10 w-full max-w-[400px]">
        <div className="flex flex-col items-center rounded-2xl border border-border bg-white px-8 py-12 shadow-[0_24px_80px_rgba(0,0,0,0.14)]">
          <SpinnerGap size={26} className="animate-spin text-primary" />
          <p className="mt-4 text-sm text-muted">Loading…</p>
        </div>
      </div>
    </div>
  );
}

export default function AuthActionPage() {
  return (
    <Suspense fallback={<ModalShellFallback />}>
      <AuthActionInner />
    </Suspense>
  );
}
