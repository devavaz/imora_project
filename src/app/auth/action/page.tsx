"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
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
import { TELEGRAM_SUPPORT_HANDLE, TELEGRAM_SUPPORT_URL } from "@/lib/telegram";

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
      const host = u.hostname;
      if (
        host === "partner.imora.uz" ||
        host === "www.partner.imora.uz"
      ) {
        return u.toString();
      }
      if (host === "localhost" || host === "127.0.0.1") {
        return u.toString();
      }
      if (
        u.origin === window.location.origin ||
        host === "imora.uz" ||
        host === "www.imora.uz"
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
      setError("This page is for email links only. Request a new link from Imora.");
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
          ? "Email verified!"
          : "Verifying…"
        : mode === "recoverEmail"
          ? status === "success"
            ? "Email restored"
            : "Restoring email"
          : "Account";

  const subtitle =
    status === "loading"
      ? "One moment, securing your account…"
      : status === "error"
        ? "We couldn't complete this action"
        : mode === "resetPassword" && status === "form"
          ? email ?? "Choose a strong password"
          : mode === "resetPassword" && status === "success"
            ? "You can now sign in with your new password."
            : mode === "verifyEmail" && status === "success"
              ? "You're all set. Welcome to Imora."
              : mode === "recoverEmail" && status === "success"
                ? email
                  ? `Restored to ${email}`
                  : "Your previous email has been restored."
                : "";

  const iconBg =
    status === "error"
      ? "bg-coral/10"
      : status === "success"
        ? "bg-brand-primary/10"
        : "bg-brand-primary/10";

  const icon =
    status === "loading" ? (
      <SpinnerGap size={28} className="animate-spin text-brand-primary" />
    ) : status === "error" ? (
      <WarningCircle size={28} weight="duotone" className="text-coral" />
    ) : status === "success" ? (
      <CheckCircle size={28} weight="duotone" className="text-brand-primary" />
    ) : mode === "resetPassword" ? (
      <Lock size={28} weight="duotone" className="text-brand-primary" />
    ) : (
      <EnvelopeSimple size={28} weight="duotone" className="text-brand-primary" />
    );

  return (
    <div className="relative z-10 w-full max-w-[420px] animate-[slideUp_0.35s_ease-out]">
      <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_80px_rgba(0,0,0,0.10)]">
        {/* Card header */}
        <div className="px-8 pt-9 pb-2 text-center">
          <div
            className={`mx-auto mb-5 flex h-[56px] w-[56px] items-center justify-center rounded-2xl ${iconBg}`}
          >
            {icon}
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          {subtitle && (
            <p
              className={`mt-1.5 text-sm leading-relaxed ${
                status === "form" && email
                  ? "font-semibold text-foreground/80"
                  : "text-muted"
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>

        {/* Card body */}
        <div className="px-8 pt-5 pb-8 space-y-4">
          {status === "loading" && (
            <div className="flex flex-col items-center gap-2.5 py-1">
              <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
                <div className="h-full w-1/2 animate-pulse rounded-full bg-brand-primary/40" />
              </div>
            </div>
          )}

          {status === "error" && (
            <div className="space-y-3">
              <p className="rounded-xl border border-coral/20 bg-coral/5 px-4 py-3 text-center text-sm font-medium leading-relaxed text-coral">
                {error}
              </p>
              <Link
                href="/"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-primary py-3 text-sm font-bold text-white transition-all hover:bg-brand-wine hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98]"
              >
                Back to Imora
                <ArrowRight size={16} weight="bold" />
              </Link>
            </div>
          )}

          {status === "form" && mode === "resetPassword" && (
            <form onSubmit={handleResetSubmit} className="space-y-3">
              <div className="group relative">
                <Lock
                  size={17}
                  weight="duotone"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-brand-primary"
                />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="New password"
                  autoComplete="new-password"
                  autoFocus
                  className="w-full rounded-xl border-[1.5px] border-border bg-white py-3 pl-10 pr-11 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-foreground"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeSlash size={17} /> : <Eye size={17} />}
                </button>
              </div>

              <div className="group relative">
                <Lock
                  size={17}
                  weight="duotone"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-brand-primary"
                />
                <input
                  type={showPassword ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Confirm password"
                  autoComplete="new-password"
                  className="w-full rounded-xl border-[1.5px] border-border bg-white py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/10"
                />
              </div>

              {error && (
                <p className="text-xs font-medium text-coral">{error}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-primary py-3 text-sm font-bold text-white transition-all hover:bg-brand-wine hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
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
                  if (
                    safeContinue.startsWith("http://") ||
                    safeContinue.startsWith("https://")
                  ) {
                    window.location.assign(safeContinue);
                    return;
                  }
                  router.push(safeContinue);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-primary py-3 text-sm font-bold text-white transition-all hover:bg-brand-wine hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98]"
              >
                {mode === "resetPassword"
                  ? "Sign in"
                  : safeContinue.includes("partner.")
                    ? "Continue to Partner"
                    : "Continue"}
                <ArrowRight size={16} weight="bold" />
              </button>
              {mode === "verifyEmail" && (
                <p className="text-center text-xs leading-relaxed text-muted">
                  If Imora is open in another tab, switch back — it unlocks automatically.
                </p>
              )}
            </div>
          )}

          {/* Support footer */}
          {status !== "loading" && (
            <p className="text-center text-xs leading-relaxed text-muted pt-1">
              Need help?{" "}
              <a
                href="mailto:support@imora.uz"
                className="font-semibold text-brand-primary transition-colors hover:text-brand-wine"
              >
                support@imora.uz
              </a>{" "}
              ·{" "}
              <a
                href={TELEGRAM_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand-primary transition-colors hover:text-brand-wine"
              >
                {TELEGRAM_SUPPORT_HANDLE}
              </a>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function PageShellFallback() {
  return (
    <div className="w-full max-w-[420px]">
      <div className="flex flex-col items-center rounded-2xl border border-border bg-white px-8 py-14 shadow-[0_24px_80px_rgba(0,0,0,0.10)]">
        <SpinnerGap size={26} className="animate-spin text-brand-primary" />
        <p className="mt-4 text-sm text-muted">Loading…</p>
      </div>
    </div>
  );
}

export default function AuthActionPage() {
  return (
    <main className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-white px-4 py-12 min-[901px]:-ml-[180px] min-[901px]:w-screen">
      {/* Subtle top glow */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% -10%, rgba(46,204,113,0.10) 0%, transparent 70%)",
        }}
        aria-hidden
      />

      {/* Dot grid texture */}
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.4]"
        style={{
          backgroundImage:
            "radial-gradient(circle, #e5e7eb 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
        aria-hidden
      />

      {/* Logo */}
      <Link
        href="/"
        className="relative mb-10 flex items-center gap-0.5 transition-opacity hover:opacity-80"
      >
        <Image
          src="/imora.webp"
          alt="Imora"
          width={52}
          height={52}
          className="h-11 w-11 -mr-2 object-contain"
          priority
        />
        <span className="text-[26px] font-black tracking-tight text-foreground">
          Imora
        </span>
      </Link>

      <Suspense fallback={<PageShellFallback />}>
        <AuthActionInner />
      </Suspense>
    </main>
  );
}
