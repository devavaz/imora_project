"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  Chalkboard,
  HandCoins,
  PaperPlaneTilt,
  ShieldCheck,
  UsersThree,
  X,
} from "@phosphor-icons/react";

import {
  TELEGRAM_SUPPORT_HANDLE,
  teacherPartnerTelegramMessage,
  telegramChatUrl,
} from "@/lib/telegram";
import { cn } from "@/lib/utils";
import type { TeacherTier } from "./config";

interface Props {
  tier: TeacherTier;
  onClose: () => void;
}

const STUDENT_OPTIONS: { value: string; label: string }[] = [
  { value: "Up to 10", label: "Up to 10 students" },
  { value: "10–30", label: "10–30 students" },
  { value: "30+", label: "30+ students" },
];

function defaultStudentOption(tier: TeacherTier): string {
  if (tier.id === "studio") return "30+";
  if (tier.id === "mentor") return "10–30";
  return "Up to 10";
}

function fieldClass(invalid?: boolean) {
  return cn(
    "w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70",
    "focus:border-primary/50 focus:ring-2 focus:ring-primary/15",
    invalid ? "border-rose-300 focus:border-rose-400 focus:ring-rose-100" : "border-border",
  );
}

export function TeacherPartnerModal({ tier, onClose }: Props) {
  const titleId = useId();
  const nameId = useId();
  const contactId = useId();
  const studentsId = useId();
  const cityId = useId();

  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [students, setStudents] = useState(() => defaultStudentOption(tier));
  const [city, setCity] = useState("");
  const [touched, setTouched] = useState(false);

  const nameOk = name.trim().length >= 2;
  const contactOk = contact.trim().length >= 3;
  const canSubmit = nameOk && contactOk;

  const message = useMemo(
    () =>
      teacherPartnerTelegramMessage({
        tierName: tier.name,
        activeStudents: students,
        name: name.trim() || undefined,
        contact: contact.trim() || undefined,
        city: city.trim() || undefined,
      }),
    [tier.name, students, name, contact, city],
  );

  const telegramUrl = useMemo(() => telegramChatUrl(undefined, message), [message]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  function handleContinue(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!canSubmit) return;
    window.open(telegramUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-[2px] animate-in fade-in duration-150"
        aria-label="Close"
        onClick={onClose}
      />

      <div
        className="relative z-10 flex max-h-[min(92dvh,720px)] w-full max-w-[440px] flex-col overflow-hidden rounded-t-2xl border border-slate-200/80 bg-white shadow-[0_24px_64px_rgba(0,0,0,0.18)] animate-in fade-in zoom-in-95 slide-in-from-bottom-4 duration-200 sm:rounded-2xl sm:slide-in-from-bottom-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-start gap-3 border-b border-slate-100 px-5 pb-4 pt-5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Chalkboard size={16} weight="fill" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Teacher partner
            </p>
            <h2 id={titleId} className="text-lg font-black tracking-tight text-slate-900">
              {tier.name} · free forever
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">{tier.tagline}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        <form
          onSubmit={handleContinue}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-5"
        >
          {/* Earn summary */}
          <div className="mb-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <HandCoins size={12} weight="fill" className="text-primary" />
                You earn
              </p>
              <p className="mt-0.5 text-base font-black tabular-nums text-slate-900">
                {tier.commissionPct}%
                <span className="ml-1 text-xs font-semibold text-slate-500">recurring</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
              <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <UsersThree size={12} weight="fill" className="text-primary" />
                Students save
              </p>
              <p className="mt-0.5 text-base font-black tabular-nums text-slate-900">
                {tier.studentDiscountPct}%
                <span className="ml-1 text-xs font-semibold text-slate-500">off Pro</span>
              </p>
            </div>
          </div>

          <div className="space-y-3.5">
            <div>
              <label htmlFor={nameId} className="mb-1.5 block text-xs font-bold text-slate-700">
                Your name <span className="text-primary">*</span>
              </label>
              <input
                id={nameId}
                type="text"
                autoComplete="name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dilnoza Karimova"
                className={fieldClass(touched && !nameOk)}
              />
              {touched && !nameOk && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">Enter your name</p>
              )}
            </div>

            <div>
              <label htmlFor={contactId} className="mb-1.5 block text-xs font-bold text-slate-700">
                Telegram or phone <span className="text-primary">*</span>
              </label>
              <input
                id={contactId}
                type="text"
                autoComplete="tel"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="@username or +998…"
                className={fieldClass(touched && !contactOk)}
              />
              {touched && !contactOk && (
                <p className="mt-1 text-[11px] font-medium text-rose-600">
                  How should we reach you?
                </p>
              )}
            </div>

            <div>
              <label htmlFor={studentsId} className="mb-1.5 block text-xs font-bold text-slate-700">
                Active students
              </label>
              <select
                id={studentsId}
                value={students}
                onChange={(e) => setStudents(e.target.value)}
                className={fieldClass()}
              >
                {STUDENT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={cityId} className="mb-1.5 block text-xs font-bold text-slate-700">
                City{" "}
                <span className="font-medium text-muted-foreground">(optional)</span>
              </label>
              <input
                id={cityId}
                type="text"
                autoComplete="address-level2"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Tashkent, Samarkand…"
                className={fieldClass()}
              />
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2AABEE] py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-[#1c9ce0] active:scale-[0.99]"
            >
              <PaperPlaneTilt size={18} weight="fill" />
              Continue on Telegram
            </button>
            <p className="text-center text-[11px] leading-relaxed text-slate-400">
              Opens {TELEGRAM_SUPPORT_HANDLE} with your details pre-filled · free teacher
              account · no payment
            </p>
          </div>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck size={12} weight="fill" className="text-primary" />
            Free forever · monthly card payouts · no lock-in
          </p>
        </form>
      </div>
    </div>
  );
}
