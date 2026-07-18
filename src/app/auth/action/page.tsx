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

  const safeContinue = useMemo(() => {
    try {
      if (continueUrl.startsWith("/")) return continueUrl;
      const u = new URL(continueUrl);
      if (u.origin === window.location.origin) {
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
        // Refresh current user claims if signed in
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
          : "Account action";

  const subtitle =
    status === "loading"
      ? "One moment…"
      : status === "error"
        ? "We couldn’t complete this action"
        : mode === "resetPassword" && status === "form"
          ? email
            ? `For ${email}`
            : "Choose a strong password"
          : mode === "resetPassword" && status === "success"
            ? "You can sign in with your new password."
            : mode === "verifyEmail" && status === "success"
              ? "Your email is confirmed. Welcome to Get9."
              : mode === "recoverEmail" && status === "success"
                ? email
                  ? `Restored to ${email}`
                  : "Your previous email has been restored."
                : "";

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-sm font-black text-white">
            9
          </span>
          <span className="text-lg font-black tracking-tight text-foreground">Get9</span>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_80px_rgba(0,0,0,0.08)]">
          <div className="px-8 pt-8 pb-2 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
              {status === "loading" ? (
                <SpinnerGap size={28} className="animate-spin text-primary" />
              ) : status === "error" ? (
                <WarningCircle size={28} weight="duotone" className="text-coral" />
              ) : status === "success" ? (
                <CheckCircle size={28} weight="duotone" className="text-primary" />
              ) : mode === "resetPassword" ? (
                <Lock size={28} weight="duotone" className="text-primary" />
              ) : (
                <EnvelopeSimple size={28} weight="duotone" className="text-primary" />
              )}
            </div>
            <h1 className="text-2xl font-black tracking-tight text-foreground">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
          </div>

          <div className="px-8 pt-5 pb-8">
            {status === "loading" && (
              <p className="text-center text-sm text-muted">Securing your account…</p>
            )}

            {status === "error" && (
              <div className="space-y-4">
                <p className="rounded-xl bg-coral/10 px-3 py-2.5 text-center text-sm font-medium text-coral">
                  {error}
                </p>
                <Link
                  href="/"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover"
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
                  onClick={() => router.push(mode === "resetPassword" ? "/" : safeContinue)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98]"
                >
                  {mode === "resetPassword" ? "Sign in" : "Continue to Get9"}
                  <ArrowRight size={16} weight="bold" />
                </button>
                {mode === "verifyEmail" && (
                  <p className="text-center text-xs text-muted">
                    If the app is still open, return to it — it will unlock automatically.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-muted">
          Having trouble? Email{" "}
          <a href="mailto:support@get9.uz" className="font-semibold text-primary hover:text-primary-hover">
            support@get9.uz
          </a>
        </p>
      </div>
    </main>
  );
}

export default function AuthActionPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-background">
          <SpinnerGap size={28} className="animate-spin text-primary" />
        </main>
      }
    >
      <AuthActionInner />
    </Suspense>
  );
}
