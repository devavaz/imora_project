"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  ChatTeardropDots,
  X,
  Bug,
  Lightbulb,
  Heart,
  DotsThree,
  PaperPlaneTilt,
  TelegramLogo,
  Sparkle,
} from "@phosphor-icons/react";
import { FLAGS } from "@/lib/flags";
import {
  TELEGRAM_SUPPORT_HANDLE,
  TELEGRAM_SUPPORT_URL,
} from "@/lib/telegram";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

type Category = "bug" | "idea" | "praise" | "other";

const categories: {
  id: Category;
  label: string;
  hint: string;
  icon: typeof Bug;
  tint: string;
  active: string;
}[] = [
  {
    id: "bug",
    label: "Bug",
    hint: "Something broken",
    icon: Bug,
    tint: "text-rose-500",
    active: "border-rose-400/50 bg-rose-50 text-rose-700 ring-rose-400/20",
  },
  {
    id: "idea",
    label: "Idea",
    hint: "Make it better",
    icon: Lightbulb,
    tint: "text-amber-500",
    active: "border-amber-400/50 bg-amber-50 text-amber-800 ring-amber-400/20",
  },
  {
    id: "praise",
    label: "Praise",
    hint: "What you love",
    icon: Heart,
    tint: "text-pink-500",
    active: "border-pink-400/50 bg-pink-50 text-pink-700 ring-pink-400/20",
  },
  {
    id: "other",
    label: "Other",
    hint: "Anything else",
    icon: DotsThree,
    tint: "text-sky-500",
    active: "border-sky-400/50 bg-sky-50 text-sky-800 ring-sky-400/20",
  },
];

// Routes where the floating button would obstruct the UI (e.g. fullscreen exams).
const HIDDEN_ROUTES = [
  "/tests/listening",
  "/tests/reading",
  "/tests/writing",
  "/tests/speaking",
  "/drills/",
  // Full-height lesson players: the widget is fixed bottom-right, which is
  // exactly where these pages put the path rail's own button — it sat on top
  // of the CTA.
  "/grammar",
  "/general/grammar",
];

const PLACEHOLDER: Record<Category, string> = {
  bug: "What happened? Steps to reproduce, what you expected…",
  idea: "What would make Imora better for you?",
  praise: "What should we keep doing?",
  other: "Tell us what's on your mind…",
};

export default function FeedbackButton() {
  const pathname = usePathname() ?? "";
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Category>("bug");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  /** Soft entrance once the signed-in session is ready. */
  const [entered, setEntered] = useState(false);
  const titleId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const hiddenOnRoute = HIDDEN_ROUTES.some((p) => pathname.startsWith(p));
  const visible = FLAGS.feedbackWidget && !loading && !!user && !hiddenOnRoute;

  // Pop in after sign-in (or first paint once auth resolves).
  useEffect(() => {
    if (!visible) {
      setEntered(false);
      return;
    }
    const t = window.setTimeout(() => setEntered(true), 40);
    return () => window.clearTimeout(t);
  }, [visible]);

  // Esc to close + focus textarea when opened
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const focusT = window.setTimeout(() => textareaRef.current?.focus(), 80);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(focusT);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!visible) return null;

  const handleSubmit = async () => {
    if (!message.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          message: message.trim(),
          url: typeof window !== "undefined" ? window.location.pathname : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Couldn't send feedback");
        return;
      }
      toast.success("Thanks — we got your feedback.");
      setMessage("");
      setCategory("bug");
      setOpen(false);
    } catch {
      toast.error("Network error — try again");
    } finally {
      setSubmitting(false);
    }
  };

  const activeMeta = categories.find((c) => c.id === category) ?? categories[0];
  const ActiveIcon = activeMeta.icon;

  return (
    <>
      {/* Floating launcher — only for signed-in users */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Send feedback"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          "group fixed bottom-5 right-5 z-40 flex items-center gap-0 overflow-hidden rounded-full",
          "bg-foreground text-white shadow-[0_10px_28px_rgba(26,26,46,0.22),0_0_0_1px_rgba(255,255,255,0.08)_inset]",
          "transition-all duration-300 ease-out",
          "hover:-translate-y-0.5 hover:shadow-[0_14px_36px_rgba(26,26,46,0.28)]",
          "active:translate-y-0 active:scale-[0.98]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          "max-md:bottom-[calc(env(safe-area-inset-bottom)+76px)] max-md:right-4",
          entered
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-3 scale-90 opacity-0 pointer-events-none",
        )}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_20%_0%,rgba(46,204,113,0.35),transparent_55%)]"
        />
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center">
          <ChatTeardropDots size={22} weight="fill" className="drop-shadow-sm" />
          <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary ring-2 ring-foreground" />
        </span>
        <span className="relative max-w-0 overflow-hidden whitespace-nowrap pr-0 text-[13px] font-bold tracking-tight opacity-0 transition-all duration-300 ease-out group-hover:max-w-[7rem] group-hover:pr-4 group-hover:opacity-100 group-focus-visible:max-w-[7rem] group-focus-visible:pr-4 group-focus-visible:opacity-100">
          Feedback
        </span>
      </button>

      {/* Dialog */}
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center"
          role="presentation"
        >
          <div
            className="absolute inset-0 bg-[#0f1220]/45 backdrop-blur-[3px] animate-[fadeIn_0.2s_ease-out]"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative z-10 w-full max-w-[440px] m-4 max-sm:m-0 max-sm:max-w-none animate-[slideUp_0.28s_cubic-bezier(0.16,1,0.3,1)]"
          >
            <div className="overflow-hidden rounded-2xl border border-white/60 bg-white shadow-[0_28px_80px_rgba(15,18,32,0.28)] max-sm:rounded-b-none max-sm:rounded-t-[1.35rem]">
              {/* Header band */}
              <div className="relative border-b border-border/70 bg-gradient-to-br from-brand-surface via-white to-white px-5 pb-4 pt-5">
                <div
                  aria-hidden
                  className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-primary/15 blur-2xl"
                />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-foreground text-white">
                      <ChatTeardropDots size={20} weight="fill" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3
                          id={titleId}
                          className="text-[16px] font-bold tracking-tight text-foreground"
                        >
                          Send feedback
                        </h3>
                        <Sparkle
                          size={14}
                          weight="fill"
                          className="text-primary shrink-0"
                        />
                      </div>
                      <p className="mt-0.5 text-[12px] leading-snug text-muted">
                        Signed in as{" "}
                        <span className="font-semibold text-foreground/80">
                          {user.displayName?.split(" ")[0] ||
                            user.email?.split("@")[0] ||
                            "you"}
                        </span>
                        . Goes straight to the team.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label="Close"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-black/[0.04] hover:text-foreground"
                  >
                    <X size={16} weight="bold" />
                  </button>
                </div>
              </div>

              <div className="p-5">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
                  What kind?
                </p>
                <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {categories.map((c) => {
                    const active = category === c.id;
                    const Icon = c.icon;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-all",
                          active
                            ? cn("ring-2", c.active)
                            : "border-border/80 bg-surface/50 text-muted hover:border-foreground/15 hover:bg-white hover:text-foreground",
                        )}
                      >
                        <Icon
                          size={16}
                          weight={active ? "fill" : "duotone"}
                          className={active ? undefined : c.tint}
                        />
                        <span className="text-[12px] font-bold leading-none">
                          {c.label}
                        </span>
                        <span
                          className={cn(
                            "text-[10px] leading-tight",
                            active ? "opacity-80" : "text-muted/70",
                          )}
                        >
                          {c.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <label className="sr-only" htmlFor="feedback-message">
                  Feedback message
                </label>
                <textarea
                  id="feedback-message"
                  ref={textareaRef}
                  value={message}
                  onChange={(e) => setMessage(e.target.value.slice(0, 2000))}
                  placeholder={PLACEHOLDER[category]}
                  rows={5}
                  className="w-full resize-none rounded-lg border border-border bg-surface/40 px-3.5 py-3 text-[14px] leading-relaxed text-foreground placeholder:text-muted/45 transition-all focus:border-primary/45 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted/70">
                  <span className="inline-flex items-center gap-1">
                    <ActiveIcon
                      size={11}
                      weight="bold"
                      className={activeMeta.tint}
                    />
                    {activeMeta.label}
                  </span>
                  <span className="tabular-nums">
                    {message.length}
                    <span className="text-muted/40"> / 2000</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!message.trim() || submitting}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3.5 text-[14px] font-bold text-white shadow-[0_8px_20px_rgba(46,204,113,0.28)] transition-all hover:bg-primary-hover hover:shadow-[0_10px_24px_rgba(46,204,113,0.34)] disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none"
                >
                  {submitting ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Sending…
                    </>
                  ) : (
                    <>
                      Send feedback
                      <PaperPlaneTilt size={15} weight="fill" />
                    </>
                  )}
                </button>

                <div className="mt-4 flex items-center gap-3 border-t border-border/70 pt-4">
                  <span className="text-[12px] text-muted">Prefer chat?</span>
                  <a
                    href={TELEGRAM_SUPPORT_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#2AABEE]/10 px-3 py-1.5 text-[12px] font-bold text-[#1c9ce0] transition-colors hover:bg-[#2AABEE]/18"
                  >
                    <TelegramLogo size={14} weight="fill" />
                    {TELEGRAM_SUPPORT_HANDLE}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
