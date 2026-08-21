"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import TelegramReminderCard from "@/components/TelegramReminderCard";
import { useAuth } from "@/context/AuthContext";
import { toast } from "@/lib/toast";
import { pricingHref } from "@/lib/pro/return-path";
import { isSoundEnabled, setSoundEnabled, getClickTone, setClickTone, CLICK_TONES } from "@/lib/sound";
import Link from "next/link";
import {
  UserCircle,
  Crown,
  GearSix,
  Lifebuoy,
  FileText,
  EnvelopeSimple,
  Sparkle,
  CaretRight,
  SignOut,
  Lightning,
  PaperPlaneTilt,
  Info,
} from "@phosphor-icons/react";
import { TELEGRAM_SUPPORT_HANDLE, TELEGRAM_SUPPORT_URL } from "@/lib/telegram";
import { RoleBadge } from "@/components/RoleBadge";

interface Profile {
  displayName?: string;
  email?: string;
  targetBand?: number;
  dailyMinGoal?: number;
  satTestDate?: string;
  joined_date?: string;
  isPro?: boolean;
  proExpiresAt?: string;
  proPlan?: string;
}

interface DailyQuota {
  used: number;
  limit: number;
  remaining: number;
}

interface AiUsagePayload {
  chat?: DailyQuota;
  writing?: DailyQuota;
  speaking?: DailyQuota;
  /** @deprecated use writing — kept for older API payloads */
  grade?: DailyQuota;
  /** "day" for Pro (6/day), "month" for Free (50/month) */
  gradePeriod?: "day" | "month";
  resetsAt?: string;
}

const CARD = "pane";

const BAND_OPTIONS = ["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0"];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, loading: authLoading, sessionSyncing, signOut } = useAuth();

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["profilePage"],
    queryFn: async () => {
      const res = await fetch("/api/profile-page");
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!user && !sessionSyncing,
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const profile: Profile | null = data?.profile ?? null;
  const isPro = !!(data?.profile?.isPro);
  const aiUsage: AiUsagePayload | null = data?.aiUsage ?? null;
  const gradePeriod: "day" | "month" = aiUsage?.gradePeriod ?? (isPro ? "day" : "month");
  const loading = authLoading || sessionSyncing || isLoading || (!!user && isFetching);

  // ── Local preferences (persisted to localStorage) ──
  const [sound, setSound] = useState(false);
  const [tone, setTone] = useState(CLICK_TONES[0].id);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setSound(isSoundEnabled());
    setTone(getClickTone());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);


  // ── Save mutation ──
  const mutation = useMutation({
    mutationFn: async (updates: Record<string, unknown>) => {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });
      if (!res.ok) throw new Error("Failed to save");
      return res.json();
    },
    onSuccess: (_res, variables) => {
      queryClient.setQueryData(["profilePage"], (old: unknown) => {
        const o = old as { profile?: Profile } | null;
        return o ? { ...o, profile: { ...o.profile, ...variables } } : o;
      });
      queryClient.invalidateQueries({ queryKey: ["home"] });
      toast.success("Saved");
    },
    onError: () => toast.error("Couldn't save — try again."),
  });

  const save = (updates: Record<string, unknown>) => mutation.mutate(updates);

  const handleSignOut = async () => {
    await signOut();
    router.push("/");
  };

  const displayName =
    profile?.displayName || user?.displayName || user?.email?.split("@")[0] || "Student";
  const email = profile?.email || user?.email || "";
  const joined = profile?.joined_date
    ? new Date(profile.joined_date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : null;
  const examDate = profile?.satTestDate
    ? new Date(profile.satTestDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" width="wide" className="space-y-0">
        {/* Compact identity header */}
        <div className="mb-6 flex items-center gap-4 max-md:mb-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-[#1a9f54] text-sm font-black text-white shadow-[0_6px_16px_-6px_rgba(13,140,78,0.55)] max-md:h-11 max-md:w-11 max-md:rounded-lg">
            {loading ? "…" : initials(displayName)}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground max-md:text-xl">
                {loading ? "My profile" : displayName}
              </h1>
              {!loading && <RoleBadge isPro={isPro} />}
            </div>
            <p className="mt-0.5 truncate text-sm text-muted">
              {loading ? "Manage your profile & account settings" : email || "Account settings"}
            </p>
          </div>
        </div>

        {loading ? (
          <ProfileSkeleton />
        ) : (
          <div className="grid grid-cols-[1fr_320px] gap-5 max-lg:grid-cols-1 max-md:gap-4">
            {/* ── LEFT COLUMN ── */}
            <div className="flex flex-col gap-5 max-md:gap-4">
              <SectionCard id="goals" icon={UserCircle} title="Profile">
                <EditableRow
                  label="Name"
                  value={displayName}
                  type="text"
                  onSave={(v) => save({ displayName: String(v).trim() || displayName })}
                />
                <Row label="Email" value={email} hint="Used for login, cannot change" />
                <EditableRow
                  label="Target Band"
                  value={profile?.targetBand != null ? profile.targetBand.toFixed(1) : "Not set"}
                  type="select"
                  options={BAND_OPTIONS}
                  onSave={(v) => save({ targetBand: parseFloat(String(v)) })}
                />
                <EditableRow
                  label="Daily Study Time"
                  value={profile?.dailyMinGoal ? `${profile.dailyMinGoal} min` : "Not set"}
                  type="number"
                  onSave={(v) => save({ dailyMinGoal: Math.max(0, parseInt(String(v)) || 0) })}
                />
                <EditableRow
                  label="Exam Date"
                  value={examDate ?? "Not set"}
                  type="date"
                  onSave={(v) => save({ satTestDate: String(v) })}
                  last
                />
              </SectionCard>

              <TelegramReminderCard enabled={!!user && !sessionSyncing} />

              <SectionCard icon={Lifebuoy} title="Support & legal">
                <LinkRow
                  icon={PaperPlaneTilt}
                  label="Telegram"
                  hint={TELEGRAM_SUPPORT_HANDLE}
                  href={TELEGRAM_SUPPORT_URL}
                />
                <LinkRow icon={EnvelopeSimple} label="Email" hint="support@imora.uz" href="mailto:support@imora.uz" />
                <LinkRow icon={Info} label="About" hint="Learn more about Imora" href="/profile/about" />
                <LinkRow icon={FileText} label="Privacy Policy" href="/privacy" />
                <LinkRow icon={FileText} label="Terms of Service" href="/terms" />
                <LinkRow icon={FileText} label="Refund Policy" href="/refund-policy" last />
              </SectionCard>
            </div>

            {/* ── RIGHT COLUMN ── */}
            <div className="flex flex-col gap-5 max-md:gap-4">
              <SectionCard icon={Crown} title="Subscription">
                {isPro ? (
                  <div className="space-y-3 pt-1">
                    <KeyVal
                      k="Status"
                      v={
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-foreground">Active</span>
                          <RoleBadge isPro size="sm" />
                        </div>
                      }
                    />
                    <KeyVal
                      k="Plan"
                      v={
                        <span className="font-semibold text-foreground">
                          {profile?.proPlan === "1month"
                            ? "1 month"
                            : profile?.proPlan === "3month"
                              ? "3 months"
                              : profile?.proPlan === "6month"
                                ? "6 months"
                                : profile?.proPlan === "lifetime"
                                  ? "Lifetime"
                                  : "Imora Pro"}
                        </span>
                      }
                    />
                    {profile?.proExpiresAt && (
                      <KeyVal
                        k="Until"
                        v={
                          <span className="font-semibold text-foreground">
                            {new Date(profile.proExpiresAt).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </span>
                        }
                      />
                    )}
                    <p className="rounded-lg bg-surface/60 px-4 py-3 text-center text-xs font-medium text-muted ring-1 ring-border/50">
                      {profile?.proExpiresAt
                        ? "Full access until the date above."
                        : "You have full access to all features."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    <KeyVal
                      k="Status"
                      v={
                        <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-muted select-none ring-1 ring-border/70">
                          FREE
                        </span>
                      }
                    />
                    <KeyVal k="Plan" v={<span className="font-semibold text-foreground">Free</span>} />
                    <button
                      onClick={() => router.push(pricingHref("/profile"))}
                      className="mt-1 flex w-full items-center justify-between gap-3 rounded-lg bg-gradient-to-r from-[#2ecc71] to-[#1fb85a] px-4 py-3.5 text-left text-white transition-all hover:brightness-105 active:scale-[0.99]"
                    >
                      <div>
                        <p className="text-sm font-black leading-tight">Upgrade to Pro</p>
                        <p className="text-[11px] font-medium text-white/80">Unlock everything · from 59 000 so&apos;m/mo</p>
                      </div>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20">
                        <Lightning size={15} weight="fill" />
                      </div>
                    </button>
                  </div>
                )}
              </SectionCard>

              <SectionCard icon={Sparkle} title="AI grading">
                <div className="space-y-4 pt-1">
                  <QuotaMeter
                    label="Writing grades"
                    used={aiUsage?.writing?.used ?? aiUsage?.grade?.used ?? 0}
                    limit={aiUsage?.writing?.limit ?? aiUsage?.grade?.limit ?? (isPro ? 6 : 50)}
                    period={gradePeriod}
                  />
                  <QuotaMeter
                    label="Speaking grades"
                    used={aiUsage?.speaking?.used ?? 0}
                    limit={aiUsage?.speaking?.limit ?? (isPro ? 6 : 50)}
                    period={gradePeriod}
                  />
                  <p className="text-center text-[11px] font-medium text-muted">
                    {isPro
                      ? "Daily limits · reset at midnight UTC"
                      : "50 free grades each per month · reset on the 1st"}
                  </p>
                  {!isPro && (
                    <button
                      type="button"
                      onClick={() => router.push(pricingHref("/profile"))}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary/10 px-3 py-2.5 text-xs font-bold text-primary transition-colors hover:bg-primary/15"
                    >
                      <Lightning size={13} weight="fill" />
                      Go Pro for daily grading
                    </button>
                  )}
                </div>
              </SectionCard>

              <SectionCard icon={GearSix} title="Preferences">
                <div className="space-y-4 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-foreground">Click sounds</span>
                    <Toggle
                      checked={sound}
                      onChange={(c) => {
                        setSound(c);
                        setSoundEnabled(c);
                      }}
                    />
                  </div>
                  {sound && (
                    <div>
                      <p className="mb-1.5 text-xs font-semibold text-muted">Click tone</p>
                      <Segmented
                        options={CLICK_TONES.map((t) => t.label)}
                        value={CLICK_TONES.find((t) => t.id === tone)?.label ?? CLICK_TONES[0].label}
                        onChange={(label) => {
                          const t = CLICK_TONES.find((x) => x.label === label);
                          if (!t) return;
                          setTone(t.id);
                          setClickTone(t.id);
                        }}
                      />
                    </div>
                  )}
                </div>
              </SectionCard>

              <button
                onClick={handleSignOut}
                className={`${CARD} flex items-center justify-center gap-2 py-3.5 text-sm font-bold text-foreground transition-colors hover:bg-red-50 hover:text-red-600`}
              >
                <SignOut size={16} weight="bold" /> Log out
              </button>

              {joined && (
                <p className="-mt-1 text-center text-xs text-muted">Member since {joined}</p>
              )}
            </div>
          </div>
        )}
      </PageShell>
    </div>
  );
}

/* ─────────────────────────── Building blocks ─────────────────────────── */

function SectionCard({
  icon: Icon,
  title,
  children,
  id,
}: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
  id?: string;
}) {
  return (
    <section id={id} className={`${CARD} p-5 max-md:p-4`}>
      <div className="mb-3.5 flex items-center gap-2.5 border-b border-border/40 pb-3.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
          <Icon size={16} weight="duotone" className="text-primary" />
        </div>
        <h2 className="text-[15px] font-black tracking-tight text-foreground">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Row({ label, value, hint, last }: { label: string; value: string; hint?: string; last?: boolean }) {
  return (
    <div className={`py-3.5 ${last ? "" : "border-b border-border/50"}`}>
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-foreground">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function EditableRow({
  label,
  value,
  type,
  options,
  onSave,
  last,
}: {
  label: string;
  value: string;
  type: "text" | "number" | "select" | "date";
  options?: string[];
  onSave: (v: string) => void;
  last?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement | HTMLSelectElement>(null);

  const start = () => {
    setDraft(value === "Not set" ? "" : type === "number" ? value.replace(/\D/g, "") : value);
    setEditing(true);
  };
  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const commit = (v: string) => {
    setEditing(false);
    if (v.trim() !== "") onSave(v);
  };

  return (
    <div className={`group py-3.5 ${last ? "" : "border-b border-border/50"}`}>
      <p className="text-xs font-medium text-muted">{label}</p>
      {editing ? (
        type === "select" ? (
          <select
            ref={inputRef as React.RefObject<HTMLSelectElement>}
            defaultValue={draft}
            onBlur={(e) => commit(e.target.value)}
            onChange={(e) => commit(e.target.value)}
            className="mt-1 w-full rounded-lg border border-primary/40 bg-white px-2.5 py-1.5 text-sm font-semibold text-foreground outline-none ring-2 ring-primary/10"
          >
            <option value="" disabled>Select…</option>
            {options?.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        ) : (
          <input
            ref={inputRef as React.RefObject<HTMLInputElement>}
            type={type === "date" ? "date" : type}
            defaultValue={draft}
            onBlur={(e) => commit(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commit((e.target as HTMLInputElement).value);
              if (e.key === "Escape") setEditing(false);
            }}
            className="mt-1 w-full rounded-lg border border-primary/40 bg-white px-2.5 py-1.5 text-sm font-semibold text-foreground outline-none ring-2 ring-primary/10"
          />
        )
      ) : (
        <button onClick={start} className="mt-0.5 flex w-full items-center justify-between gap-2 text-left">
          <span className={`text-sm font-semibold ${value === "Not set" ? "text-muted" : "text-foreground"}`}>{value}</span>
          <CaretRight size={15} weight="bold" className="text-muted/50 transition-colors group-hover:text-primary" />
        </button>
      )}
    </div>
  );
}

function LinkRow({
  icon: Icon,
  label,
  hint,
  href,
  last,
}: {
  icon?: React.ElementType;
  label: string;
  hint?: string;
  href: string;
  last?: boolean;
}) {
  const isInternal = href.startsWith("/");
  const className = `group flex items-center gap-3 py-3.5 ${last ? "" : "border-b border-border/50"}`;

  const content = (
    <>
      {Icon && (
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
          <Icon size={17} weight="duotone" className="text-primary" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
      </div>
      <CaretRight size={15} weight="bold" className="text-muted/50 transition-colors group-hover:text-primary" />
    </>
  );

  if (isInternal) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }

  return (
    <a href={href} className={className}>
      {content}
    </a>
  );
}

function KeyVal({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted">{k}</span>
      {v}
    </div>
  );
}

function QuotaMeter({
  label,
  used,
  limit,
  locked,
  lockedHint,
  period = "day",
}: {
  label: string;
  used: number;
  limit: number;
  locked?: boolean;
  lockedHint?: string;
  period?: "day" | "month";
}) {
  if (locked || limit <= 0) {
    return (
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-sm font-medium text-foreground">{label}</span>
          <span className="inline-flex items-center rounded-full bg-surface px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-muted ring-1 ring-border/70">
            Pro
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface ring-1 ring-border/50" />
        <p className="mt-1 text-[11px] font-medium text-muted">
          {lockedHint ?? "Upgrade to Pro to use this"}
        </p>
      </div>
    );
  }

  const safeLimit = Math.max(0, limit);
  const safeUsed = Math.min(Math.max(0, used), safeLimit || used);
  const pct =
    safeLimit > 0 ? Math.min(100, Math.round((safeUsed / safeLimit) * 100)) : 0;
  const remaining = Math.max(0, safeLimit - safeUsed);
  const exhausted = safeLimit > 0 && remaining === 0;
  const nearlyFull = pct >= 80;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span
          className={`text-xs font-bold tabular-nums ${
            exhausted ? "text-red-600" : nearlyFull ? "text-amber-600" : "text-muted"
          }`}
        >
          {safeUsed}
          <span className="font-semibold text-muted/70"> / {safeLimit}</span>
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-surface ring-1 ring-border/50">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            exhausted
              ? "bg-red-500"
              : nearlyFull
                ? "bg-amber-500"
                : "bg-gradient-to-r from-primary to-[#1a9f54]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] font-medium text-muted">
        {exhausted
          ? period === "month"
            ? "Limit reached · resets on the 1st"
            : "Limit reached · try again tomorrow"
          : `${remaining} remaining ${period === "month" ? "this month" : "today"}`}
      </p>
    </div>
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (c: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-primary" : "bg-slate-300"}`}
      aria-pressed={checked}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform duration-200 ${checked ? "translate-x-5" : "translate-x-0"}`}
      />
    </button>
  );
}

function Segmented({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex gap-1 rounded-lg bg-surface p-1">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition-all ${
            value === o ? "bg-white text-foreground" : "text-muted hover:text-foreground"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

/* ─────────────────────────── Skeleton ─────────────────────────── */

function ProfileSkeleton() {
  return (
    <div className="grid grid-cols-[1fr_340px] gap-6 max-lg:grid-cols-1 max-md:gap-4">
      <div className="flex flex-col gap-6 max-md:gap-4">
        <div className={`${CARD} p-6 max-md:p-4`}>
          <div className="mb-4 flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg skeleton" />
            <div className="h-5 w-24 rounded skeleton" />
          </div>
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="border-b border-border/50 py-3.5 last:border-0">
              <div className="h-3 w-24 rounded skeleton" />
              <div className="mt-2 h-4 w-40 rounded skeleton" />
            </div>
          ))}
        </div>
        <div className={`${CARD} p-6 max-md:p-4`}>
          <div className="mb-4 h-5 w-24 rounded skeleton" />
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 border-b border-border/50 py-3.5 last:border-0">
              <div className="h-9 w-9 rounded-lg skeleton" />
              <div className="h-4 w-32 rounded skeleton" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-6 max-md:gap-4">
        <div className={`${CARD} p-6 max-md:p-4`}>
          <div className="mb-4 h-5 w-28 rounded skeleton" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-4 w-full rounded skeleton" />)}
          </div>
          <div className="mt-4 h-10 w-full rounded-lg skeleton" />
        </div>
        <div className={`${CARD} p-6 max-md:p-4`}>
          <div className="mb-4 h-5 w-24 rounded skeleton" />
          <div className="space-y-4">
            <div className="h-10 w-full rounded-lg skeleton" />
            <div className="h-10 w-full rounded-lg skeleton" />
            <div className="h-8 w-full rounded-lg skeleton" />
          </div>
        </div>
        <div className={`${CARD} p-6 max-md:p-4`}>
          <div className="mb-4 h-5 w-28 rounded skeleton" />
          <div className="space-y-4">
            <div className="h-9 w-full rounded-lg skeleton" />
            <div className="h-9 w-full rounded-lg skeleton" />
            <div className="h-6 w-full rounded skeleton" />
          </div>
        </div>
        <div className="h-12 w-full rounded-2xl skeleton" />
      </div>
    </div>
  );
}
