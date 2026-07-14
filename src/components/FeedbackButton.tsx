"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  ChatCircleDots,
  X,
  Bug,
  Lightbulb,
  Heart,
  DotsThree,
  PaperPlaneTilt,
  TelegramLogo,
} from "@phosphor-icons/react";
import { FLAGS } from "@/lib/flags";
import {
  TELEGRAM_SUPPORT_HANDLE,
  TELEGRAM_SUPPORT_URL,
} from "@/lib/telegram";

type Category = "bug" | "idea" | "praise" | "other";

const categories: { id: Category; label: string; icon: typeof Bug }[] = [
  { id: "bug", label: "Bug", icon: Bug },
  { id: "idea", label: "Idea", icon: Lightbulb },
  { id: "praise", label: "Praise", icon: Heart },
  { id: "other", label: "Other", icon: DotsThree },
];

// Routes where the floating button would obstruct the UI (e.g. fullscreen exams).
const HIDDEN_ROUTES = [
  "/tests/listening",
  "/tests/reading",
  "/tests/writing",
  "/tests/speaking",
  "/drills/",
];

export default function FeedbackButton() {
  const pathname = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<Category>("bug");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Esc to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!FLAGS.feedbackWidget) return null;
  if (HIDDEN_ROUTES.some((p) => pathname.startsWith(p))) return null;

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
      toast.success("Thanks — got it.");
      setMessage("");
      setCategory("bug");
      setOpen(false);
    } catch {
      toast.error("Network error — try again");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Floating launcher */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Send feedback"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-foreground px-4 py-3 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_32px_rgba(0,0,0,0.22)] active:translate-y-0 max-md:bottom-[calc(env(safe-area-inset-bottom)+76px)] max-md:right-4"
      >
        <ChatCircleDots size={16} weight="duotone" />
        Feedback
      </button>

      {/* Dialog */}
      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center">
          <div
            className="absolute inset-0 bg-foreground/40 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />
          <div className="relative z-10 w-full max-w-[420px] m-4 max-sm:m-0 max-sm:rounded-b-none animate-[slideUp_0.25s_ease-out]">
            <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_60px_rgba(0,0,0,0.18)] max-sm:rounded-b-none max-sm:rounded-t-3xl">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <div>
                  <h3 className="text-[15px] font-bold text-foreground">Send feedback</h3>
                  <p className="text-[11px] text-muted">
                    What you write goes straight to the team.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
                >
                  <X size={16} weight="bold" />
                </button>
              </div>

              <div className="p-5">
                <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted">
                  Type
                </p>
                <div className="mb-4 flex flex-wrap gap-2">
                  {categories.map((c) => {
                    const active = category === c.id;
                    const Icon = c.icon;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-all ${
                          active
                            ? "border-primary/40 bg-primary/8 text-primary"
                            : "border-border bg-surface text-muted hover:border-foreground/20 hover:text-foreground"
                        }`}
                      >
                        <Icon size={12} weight={active ? "fill" : "duotone"} />
                        {c.label}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value.slice(0, 2000))}
                  placeholder={
                    category === "bug"
                      ? "Steps to reproduce, what you expected, what happened…"
                      : category === "idea"
                        ? "What would make this better?"
                        : "Tell us what's on your mind…"
                  }
                  rows={5}
                  className="w-full resize-none rounded-xl border border-border bg-surface/60 px-3 py-2.5 text-sm text-foreground placeholder:text-muted/50 transition-all focus:border-primary/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/10"
                />
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted/70">
                  <span>{message.length} / 2000</span>
                  <span>Esc to close</span>
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!message.trim() || submitting}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 text-sm font-bold text-white transition-all hover:bg-primary-hover disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Sending…
                    </>
                  ) : (
                    <>
                      Send feedback
                      <PaperPlaneTilt size={14} weight="fill" />
                    </>
                  )}
                </button>

                {/* Human support chat — not the login bot */}
                <div className="mt-4 flex items-center gap-3 border-t border-border pt-4">
                  <span className="text-[11px] text-muted">Prefer Telegram?</span>
                  <a
                    href={TELEGRAM_SUPPORT_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#2AABEE]/10 px-3 py-1.5 text-[12px] font-bold text-[#1c9ce0] transition-colors hover:bg-[#2AABEE]/20"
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
