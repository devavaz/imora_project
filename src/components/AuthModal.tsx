"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  X,
  Eye,
  EyeSlash,
  Envelope,
  EnvelopeSimple,
  Lock,
  User,
  GoogleLogo,
  ArrowRight,
  ArrowLeft,
  PaperPlaneTilt,
  CheckCircle,
  ArrowsClockwise,
} from "@phosphor-icons/react";
import TelegramCodeEntry from "./TelegramCodeEntry";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut as firebaseSignOut,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { signInWithGoogle } from "@/lib/firebase/google-auth";
import { needsEmailVerification } from "@/lib/email-verification";
import { sendPasswordReset, sendVerification } from "@/lib/auth-action";

async function apiSendVerification(): Promise<void> {
  const user = auth.currentUser;
  const idToken = user ? await user.getIdToken() : null;
  const res = await fetch("/api/auth/send-verification", {
    method: "POST",
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
  });
  if (res.ok) return;
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  throw new Error(data.error ?? "Failed to send verification email.");
}

/** Prefer branded Resend mail; fall back to Firebase's own sender. */
async function sendSignupVerification(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error("Not signed in.");
  try {
    await apiSendVerification();
  } catch (err) {
    console.error("Resend verification failed, using Firebase mail:", err);
    await sendVerification(user, "/home");
  }
}

async function apiSendPasswordReset(email: string): Promise<void> {
  const res = await fetch("/api/auth/send-password-reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!res.ok) {
    const data = await res.json() as { error?: string };
    throw new Error(data.error ?? "Failed to send reset email.");
  }
}
import {
  clearSessionStamps,
  mintSessionCookie,
} from "@/lib/session-client";

type View = "signin" | "signup" | "forgot" | "telegram" | "verify";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialView?: View;
  /**
   * Required sign-in: no dismiss via X / backdrop / Escape.
   * Used by AuthGate when the page is locked for guests.
   */
  required?: boolean;
}

const RESEND_COOLDOWN_SEC = 60;

export default function AuthModal({
  isOpen,
  onClose,
  initialView = "signin",
  required = false,
}: AuthModalProps) {
  const [view, setView] = useState<View>(initialView);
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [checkingVerified, setCheckingVerified] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  // Focus the first field and keep Tab inside the dialog.
  useEffect(() => {
    if (!isOpen) return;
    const root = panelRef.current;
    if (!root) return;
    const focusable = () =>
      Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true");
    const first = focusable()[0];
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = focusable();
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    root.addEventListener("keydown", onKey);
    return () => root.removeEventListener("keydown", onKey);
  }, [isOpen, view]);

  // Prefer the signed-in address when landing on verify (AuthGate).
  useEffect(() => {
    if (view === "verify" && !email && auth.currentUser?.email) {
      setEmail(auth.currentUser.email);
    }
  }, [view, email]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape" && !required && view !== "verify") onClose();
    },
    [onClose, required, view],
  );

  useEffect(() => {
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [isOpen, handleKeyDown]);

  // Resend cooldown ticker
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const finishAuth = useCallback(async () => {
    const user = auth.currentUser;
    if (user) {
      await mintSessionCookie(user);
    }
    // AuthGate already has the intended page under the modal. Marketing
    // surfaces (/ and /login) still land on the dashboard.
    const stayHere =
      required ||
      (pathname != null &&
        pathname !== "/" &&
        pathname !== "/login" &&
        pathname !== "/auth/action");
    if (!stayHere) router.push("/home");
    onClose();
  }, [router, onClose, required, pathname]);

  // Auto-detect verification while the verify screen is open (tab returns / link clicked).
  useEffect(() => {
    if (!isOpen || view !== "verify") {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
      return;
    }

    const check = async () => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        await user.reload();
        if (user.emailVerified) {
          await user.getIdToken(true);
          await finishAuth();
        }
      } catch {
        /* ignore transient reload errors while polling */
      }
    };

    void check();
    pollRef.current = setInterval(check, 3000);
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [isOpen, view, finishAuth]);

  const goToView = (next: View) => {
    setView(next);
    setShowPassword(false);
    setName("");
    setPassword("");
    setError(null);
    setInfo(null);
  };

  const switchView = () => {
    goToView(view === "signin" ? "signup" : "signin");
  };

  const enterVerify = (address: string) => {
    setEmail(address);
    setError(null);
    setInfo(null);
    setResendCooldown(RESEND_COOLDOWN_SEC);
    setView("verify");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (view === "signin") {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        if (needsEmailVerification(cred.user)) {
          enterVerify(cred.user.email ?? email);
          setLoading(false);
          return;
        }
        await finishAuth();
      } else if (view === "signup") {
        const userCred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCred.user, { displayName: name });
        // Force token refresh so the session cookie includes the displayName
        await userCred.user.getIdToken(true);
        try {
          await sendSignupVerification();
          enterVerify(userCred.user.email ?? email);
          setInfo("Verification email sent. Check your inbox (and spam).");
        } catch (err) {
          console.error("Failed to send verification email:", err);
          enterVerify(userCred.user.email ?? email);
          setError(
            `Could not send the verification email: ${friendlyAuthError(err)}. Tap Resend.`,
          );
        }
      } else {
        await apiSendPasswordReset(email);
        setInfo("Check your inbox for a password reset link.");
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    }

    setLoading(false);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      // Firebase uses /__/auth/handler on the authDomain host (not a custom
      // OAuth callback). We request prompt=select_account so Google shows the
      // same account chooser other sites use. Popup blocked → full-page
      // redirect.
      const cred = await signInWithGoogle();
      if (!cred) {
        // User cancelled, or browser started a redirect sign-in.
        setLoading(false);
        return;
      }
      await finishAuth();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    const user = auth.currentUser;
    if (!user || resendCooldown > 0) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await sendSignupVerification();
      setInfo("Verification email sent. Check your inbox (and spam).");
      setResendCooldown(RESEND_COOLDOWN_SEC);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerified = async () => {
    const user = auth.currentUser;
    if (!user) {
      setError("Session expired. Please sign in again.");
      goToView("signin");
      return;
    }
    setError(null);
    setCheckingVerified(true);
    try {
      await user.reload();
      if (!user.emailVerified) {
        setError("Not verified yet — open the link in your email, then try again.");
        return;
      }
      await user.getIdToken(true);
      await finishAuth();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setCheckingVerified(false);
    }
  };

  const handleUseDifferentAccount = async () => {
    setError(null);
    setInfo(null);
    try {
      clearSessionStamps();
      await firebaseSignOut(auth);
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      /* ignore */
    }
    setPassword("");
    setName("");
    setView("signin");
  };

  if (!isOpen) return null;

  const isSignIn = view === "signin";
  const isForgot = view === "forgot";
  const isTelegram = view === "telegram";
  const isVerify = view === "verify";

  const headerTitle = isVerify
    ? "Check your email"
    : isTelegram
      ? "Continue with Telegram"
      : isForgot
        ? "Reset your password"
        : isSignIn
          ? "Welcome back"
          : "Create an account";
  const headerSubtitle = isVerify
    ? "Confirm your address to continue"
    : isTelegram
      ? "Get a one-time code from our Telegram bot"
      : isForgot
        ? "Enter your email and we'll send you a reset link"
        : isSignIn
          ? "Sign in to your account to continue"
          : "Create a free account and start learning";
  const submitLabel = isForgot ? "Send reset link" : isSignIn ? "Sign in" : "Sign up";

  // On verify, never allow dismiss — must verify or switch account.
  const canDismiss = !required && !isVerify;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Frosted backdrop — same treatment as landing “Get started” modal */}
      <div
        className={`absolute inset-0 animate-[fadeIn_0.2s_ease-out] ${
          canDismiss
            ? "bg-foreground/30 backdrop-blur-[2px]"
            : "bg-foreground/40 backdrop-blur-md"
        }`}
        onClick={canDismiss ? onClose : undefined}
        aria-hidden
      />

      {/* Modal */}
      <div
        ref={panelRef}
        className="relative z-10 w-full max-w-[420px] animate-[slideUp_0.3s_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_80px_rgba(0,0,0,0.12)]">

          {/* Header */}
          <div className="relative px-8 pt-8 pb-2">
            {canDismiss && (
              <button
                type="button"
                onClick={onClose}
                className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
                aria-label="Close"
              >
                <X size={18} weight="bold" />
              </button>
            )}

            <div className="text-center">
              <h2
                id="auth-modal-title"
                className="text-2xl font-black tracking-tight text-foreground"
              >
                {headerTitle}
              </h2>
              <p className="mt-1.5 text-sm text-muted">
                {headerSubtitle}
              </p>
            </div>
          </div>

          {/* Body */}
          <div className="px-8 pt-5 pb-8">
            {isVerify ? (
              <VerifyBody
                email={email || auth.currentUser?.email || ""}
                error={error}
                info={info}
                loading={loading}
                checkingVerified={checkingVerified}
                resendCooldown={resendCooldown}
                onCheck={handleCheckVerified}
                onResend={handleResend}
                onDifferentAccount={handleUseDifferentAccount}
              />
            ) : isTelegram ? (
              <>
                <TelegramCodeEntry onSuccess={() => { void finishAuth(); }} />
                <button
                  onClick={() => goToView("signin")}
                  className="mt-6 flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-foreground"
                >
                  <ArrowLeft size={15} weight="bold" />
                  Other ways to sign in
                </button>
              </>
            ) : (
            <>
            {/* Social buttons */}
            {!isForgot && (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg border-[1.5px] border-border bg-white py-2.5 text-sm font-semibold text-foreground transition-all hover:border-foreground/20 hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)]"
              >
                <GoogleLogo size={18} weight="bold" />
                Google
              </button>
              <button
                type="button"
                onClick={() => goToView("telegram")}
                className="flex flex-1 items-center justify-center gap-2 min-h-[42px] rounded-lg border-[1.5px] border-[#2AABEE]/40 bg-[#2AABEE]/5 text-sm font-semibold text-[#2AABEE] transition-all hover:border-[#2AABEE]/60 hover:shadow-[0_2px_8px_rgba(42,171,238,0.15)]"
              >
                <PaperPlaneTilt size={18} weight="fill" />
                Telegram
              </button>
            </div>
            )}

            {/* Divider */}
            {!isForgot && (
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-border" />
              <span className="text-xs font-medium text-muted">or</span>
              <div className="h-px flex-1 bg-border" />
            </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Name (sign up only) */}
              {view === "signup" && (
                <div className="group relative">
                  <label htmlFor="auth-name" className="sr-only">
                    Your name
                  </label>
                  <User
                    size={18}
                    weight="duotone"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-primary"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    autoComplete="name"
                    className="w-full rounded-lg border-[1.5px] border-border bg-white py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </div>
              )}

              {/* Email */}
              <div className="group relative">
                <label htmlFor="auth-email" className="sr-only">
                  Email address
                </label>
                <Envelope
                  size={18}
                  weight="duotone"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-primary"
                />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  autoComplete="email"
                  className="w-full rounded-lg border-[1.5px] border-border bg-white py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                />
              </div>

              {/* Password */}
              {!isForgot && (
              <div className="group relative">
                <Lock
                  size={18}
                  weight="duotone"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-primary"
                />
                <label htmlFor="auth-password" className="sr-only">
                  Password
                </label>
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  autoComplete={isSignIn ? "current-password" : "new-password"}
                  className="w-full rounded-lg border-[1.5px] border-border bg-white py-3 pl-10 pr-11 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-colors hover:text-foreground"
                >
                  {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                </button>
              </div>
              )}

              {/* Forgot password (sign in only) */}
              {isSignIn && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => goToView("forgot")}
                    className="text-xs font-semibold text-primary transition-colors hover:text-primary-hover"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {/* Error */}
              {error && (
                <p className="text-xs text-red-500 font-medium">{error}</p>
              )}

              {/* Info / success */}
              {info && (
                <p className="text-xs text-primary font-medium">{info}</p>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading
                  ? isForgot
                    ? "Sending reset link…"
                    : isSignIn
                      ? "Signing in…"
                      : "Creating account…"
                  : submitLabel}
                {!loading && <ArrowRight size={16} weight="bold" />}
              </button>
            </form>

            {/* Switch view */}
            {isForgot ? (
              <p className="mt-6 text-center text-sm text-muted">
                Remembered it?{" "}
                <button
                  onClick={() => goToView("signin")}
                  className="font-bold text-primary transition-colors hover:text-primary-hover"
                >
                  Back to sign in
                </button>
              </p>
            ) : (
              <p className="mt-6 text-center text-sm text-muted">
                {isSignIn ? "Don't have an account?" : "Already have an account?"}{" "}
                <button
                  onClick={switchView}
                  className="font-bold text-primary transition-colors hover:text-primary-hover"
                >
                  {isSignIn ? "Sign up" : "Sign in"}
                </button>
              </p>
            )}
            </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function VerifyBody({
  email,
  error,
  info,
  loading,
  checkingVerified,
  resendCooldown,
  onCheck,
  onResend,
  onDifferentAccount,
}: {
  email: string;
  error: string | null;
  info: string | null;
  loading: boolean;
  checkingVerified: boolean;
  resendCooldown: number;
  onCheck: () => void;
  onResend: () => void;
  onDifferentAccount: () => void;
}) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative mb-5 flex h-16 w-16 items-center justify-center">
        <div className="absolute inset-0 rounded-2xl bg-primary/10" />
        <div className="absolute inset-1 rounded-[14px] bg-primary/5" />
        <EnvelopeSimple size={28} weight="duotone" className="relative text-primary" />
      </div>

      <p className="text-sm leading-relaxed text-muted">
        We sent a verification link to
      </p>
      <p className="mt-1.5 max-w-full truncate rounded-lg bg-surface px-3 py-1.5 text-sm font-bold text-foreground">
        {email || "your email"}
      </p>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Open the link, then come back here. This page updates automatically.
      </p>

      {error && (
        <p className="mt-4 w-full text-xs font-medium text-red-500">{error}</p>
      )}
      {info && (
        <p className="mt-4 w-full text-xs font-medium text-primary">{info}</p>
      )}

      <button
        type="button"
        onClick={onCheck}
        disabled={checkingVerified}
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {checkingVerified ? (
          "Checking…"
        ) : (
          <>
            <CheckCircle size={18} weight="bold" />
            I&apos;ve verified — continue
          </>
        )}
      </button>

      <button
        type="button"
        onClick={onResend}
        disabled={loading || resendCooldown > 0}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-border bg-white py-2.5 text-sm font-semibold text-foreground transition-all hover:border-foreground/20 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <ArrowsClockwise size={16} weight="bold" />
        {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend email"}
      </button>

      <button
        type="button"
        onClick={onDifferentAccount}
        className="mt-5 flex items-center justify-center gap-1.5 text-sm font-semibold text-muted transition-colors hover:text-foreground"
      >
        <ArrowLeft size={15} weight="bold" />
        Use a different account
      </button>
    </div>
  );
}

function friendlyAuthError(err: unknown): string {
  const code =
    err && typeof err === "object" && "code" in err
      ? String((err as { code: unknown }).code)
      : "";
  switch (code) {
    case "auth/email-already-in-use":
      return "An account with this email already exists.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Incorrect email or password.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    case "auth/unauthorized-continue-uri":
    case "auth/unauthorized-domain":
      return "Google sign-in isn’t available on this domain. Use email or Telegram.";
    case "auth/internal-error":
      return "Google sign-in failed to start. Try again, disable strict tracking blockers for this site, or use email sign-in.";
    case "auth/popup-blocked":
      return "Pop-up was blocked. Allow pop-ups for this site, or try again.";
    default:
      return "Something went wrong. Please try again.";
  }
}
