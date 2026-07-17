"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  Eye,
  EyeSlash,
  Envelope,
  Lock,
  User,
  GoogleLogo,
  ArrowRight,
  ArrowLeft,
  PaperPlaneTilt,
} from "@phosphor-icons/react";
import TelegramCodeEntry from "./TelegramCodeEntry";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
} from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { signInWithGoogle } from "@/lib/firebase/google-auth";

type View = "signin" | "signup" | "forgot" | "telegram";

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
  const router = useRouter();

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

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
      if (e.key === "Escape" && !required) onClose();
    },
    [onClose, required],
  );

  useEffect(() => {
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [isOpen, handleKeyDown]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (view === "signin") {
        await signInWithEmailAndPassword(auth, email, password);
        router.push("/home");
        onClose();
      } else if (view === "signup") {
        const userCred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCred.user, { displayName: name });
        // Force token refresh so the session cookie includes the displayName
        await userCred.user.getIdToken(true);
        // Fire-and-forget: a failed verification email shouldn't block sign-up.
        sendEmailVerification(userCred.user).catch((err) =>
          console.error("Failed to send verification email:", err),
        );
        router.push("/home");
        onClose();
      } else {
        await sendPasswordResetEmail(auth, email);
        setInfo("Check your inbox for a password reset link.");
      }
    } catch (err) {
      setError((err as Error).message);
    }

    setLoading(false);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      // Firebase still uses auth.get9.uz/__/auth/handler (not a custom OAuth
      // callback). We request prompt=select_account so Google shows the same
      // account chooser other sites use. Popup blocked → full-page redirect.
      const cred = await signInWithGoogle();
      if (!cred) {
        // User cancelled, or browser started a redirect sign-in.
        setLoading(false);
        return;
      }
      router.push("/home");
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };


  if (!isOpen) return null;

  const isSignIn = view === "signin";
  const isForgot = view === "forgot";
  const isTelegram = view === "telegram";

  const headerTitle = isTelegram
    ? "Continue with Telegram"
    : isForgot
    ? "Reset your password"
    : isSignIn
    ? "Welcome back"
    : "Create an account";
  const headerSubtitle = isTelegram
    ? "Get a one-time code from our Telegram bot"
    : isForgot
    ? "Enter your email and we'll send you a reset link"
    : isSignIn
    ? "Sign in to your account to continue"
    : "Create a free account and start learning";
  const submitLabel = isForgot ? "Send reset link" : isSignIn ? "Sign in" : "Sign up";

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Frosted backdrop — same treatment as landing “Get started” modal */}
      <div
        className={`absolute inset-0 animate-[fadeIn_0.2s_ease-out] ${
          required
            ? "bg-foreground/40 backdrop-blur-md"
            : "bg-foreground/30 backdrop-blur-[2px]"
        }`}
        onClick={required ? undefined : onClose}
        aria-hidden
      />

      {/* Modal */}
      <div
        className="relative z-10 w-full max-w-[420px] animate-[slideUp_0.3s_ease-out]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_80px_rgba(0,0,0,0.12)]">

          {/* Header */}
          <div className="relative px-8 pt-8 pb-2">
            {!required && (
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
            {isTelegram ? (
              <>
                <TelegramCodeEntry onSuccess={() => { onClose(); router.push("/home"); }} />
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
                onClick={handleGoogleSignIn}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border-[1.5px] border-border bg-white py-2.5 text-sm font-semibold text-foreground transition-all hover:border-foreground/20 hover:shadow-[0_2px_8px_rgba(0,0,0,0.06)]"
              >
                <GoogleLogo size={18} weight="bold" />
                Google
              </button>
              <button
                onClick={() => goToView("telegram")}
                className="flex flex-1 items-center justify-center gap-2 min-h-[42px] rounded-xl border-[1.5px] border-[#2AABEE]/40 bg-[#2AABEE]/5 text-sm font-semibold text-[#2AABEE] transition-all hover:border-[#2AABEE]/60 hover:shadow-[0_2px_8px_rgba(42,171,238,0.15)]"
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
                  <User
                    size={18}
                    weight="duotone"
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-primary"
                  />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl border-[1.5px] border-border bg-white py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  />
                </div>
              )}

              {/* Email */}
              <div className="group relative">
                <Envelope
                  size={18}
                  weight="duotone"
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted transition-colors group-focus-within:text-primary"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-xl border-[1.5px] border-border bg-white py-3 pl-10 pr-4 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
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
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-xl border-[1.5px] border-border bg-white py-3 pl-10 pr-11 text-sm text-foreground placeholder:text-muted/60 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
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
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover hover:shadow-[0_0_20px_rgba(46,204,113,0.3)] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? "Please wait…" : submitLabel}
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
