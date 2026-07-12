"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import TelegramReminderCard from "@/components/TelegramReminderCard";
import { useAuth } from "@/context/AuthContext";
import { toast } from "@/lib/toast";
import { pricingHref } from "@/lib/pro/return-path";
import { isSoundEnabled, setSoundEnabled, getClickTone, setClickTone, CLICK_TONES } from "@/lib/sound";
import {
  UserCircle,
  Crown,
  GearSix,
  Lifebuoy,
  FileText,
  EnvelopeSimple,
  Sparkle,
  BookOpen,
  CaretRight,
  SignOut,
  Lightning,
} from "@phosphor-icons/react";

interface Profile {
  displayName?: string;
  email?: string;
  targetBand?: number;
  dailyMinGoal?: number;
  satTestDate?: string;
  emailNewsletter?: boolean;
  joined_date?: string;
}

const CARD =
  "rounded-2xl bg-white ring-1 ring-black/[0.03] shadow-[0_1px_3px_rgba(0,0,0,0.04),0_4px_12px_rgba(0,0,0,0.03)] max-md:rounded-xl";

const BAND_OPTIONS = ["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0"];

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
  const loading = authLoading || sessionSyncing || isLoading || (!!user && isFetching);

  // ── Local preferences (persisted to localStorage) ──
  const [lang, setLang] = useState<"EN" | "RU">("EN");
  const [push, setPush] = useState(true);
  const [sound, setSound] = useState(true);
  const [tone, setTone] = useState(CLICK_TONES[0].id);

  useEffect(() => {
    // One-shot sync of persisted prefs from localStorage on mount.
    const l = (localStorage.getItem("get9-lang") || localStorage.getItem("imora-lang")) as "EN" | "RU" | null;
    const p = localStorage.getItem("get9-push") || localStorage.getItem("imora-push");
    /* eslint-disable react-hooks/set-state-in-effect */
    if (l) setLang(l);
    if (p != null) setPush(p === "1");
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

      <main className="mx-auto max-w-[1080px] px-8 pt-8 pb-24 max-md:px-4 max-md:pt-5 max-md:pb-28">
        {/* Page header */}
        <div className="mb-7 max-md:mb-5">
          <p className="text-[11px] font-black uppercase tracking-[0.18em] text-primary">Account</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-foreground max-md:text-2xl">My profile</h1>
          <p className="mt-1 text-sm text-muted">Manage your profile &amp; account settings</p>
        </div>

        {loading ? (
          <ProfileSkeleton />
        ) : (
          <div className="grid grid-cols-[1fr_340px] gap-6 max-lg:grid-cols-1 max-md:gap-4">
            {/* ── LEFT COLUMN ── */}
            <div className="flex flex-col gap-6 max-md:gap-4">
              {/* Profile */}
              <SectionCard icon={UserCircle} title="Profile">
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
                />
                <ToggleRow
                  label="Email Newsletter"
                  hint="Get tips & reminders"
                  checked={!!profile?.emailNewsletter}
                  onChange={(c) => save({ emailNewsletter: c })}
                  last
                />
              </SectionCard>

              {/* Telegram reminders */}
              <TelegramReminderCard enabled={!!user && !sessionSyncing} />

              {/* Support */}
              <SectionCard icon={Lifebuoy} title="Support">
                <LinkRow icon={EnvelopeSimple} label="Email" hint="support@get9.uz" href="mailto:support@get9.uz" />
                <LinkRow icon={Sparkle} label="Changelog" hint="View updates" href="#" />
                <LinkRow icon={BookOpen} label="Help Center" hint="Browse articles" href="#" last />
              </SectionCard>

              {/* Legal */}
              <SectionCard icon={FileText} title="Legal">
                <LinkRow label="Privacy Policy" href="#" />
                <LinkRow label="Terms of Service" href="#" last />
              </SectionCard>
            </div>

            {/* ── RIGHT COLUMN ── */}
            <div className="flex flex-col gap-6 max-md:gap-4">
              {/* Subscription */}
              <SectionCard icon={Crown} title="Subscription">
                {isPro ? (
                  <div className="space-y-3 pt-1">
                    <KeyVal
                      k="Status"
                      v={
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-foreground">Active</span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#2ecc71]/15 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-[#27ae60] select-none">
                            <Crown size={9} weight="fill" /> PRO
                          </span>
                        </div>
                      }
                    />
                    <KeyVal k="Plan" v={<span className="font-semibold text-foreground">Get9 Pro</span>} />
                    <p className="rounded-xl border border-border/80 bg-surface/50 px-4 py-3 text-center text-xs font-medium text-muted">
                      You have full access to all features.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    <KeyVal
                      k="Status"
                      v={
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-foreground">Active</span>
                          <span className="inline-flex items-center rounded-full bg-surface px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-muted select-none ring-1 ring-border/70">
                            FREE
                          </span>
                        </div>
                      }
                    />
                    <KeyVal k="Plan" v={<span className="font-semibold text-foreground">Free</span>} />
                    {/* Be Pro CTA */}
                    <button
                      onClick={() => router.push(pricingHref("/profile"))}
                      className="mt-2 flex w-full items-center justify-between gap-3 rounded-xl bg-gradient-to-r from-[#2ecc71] to-[#27ae60] px-4 py-3.5 text-left text-black transition-all hover:opacity-90 hover:scale-[1.01] active:scale-[0.99]"
                    >
                      <div>
                        <p className="text-sm font-black leading-tight">Be Pro</p>
                        <p className="text-[11px] font-medium opacity-70">Unlock everything · $9/mo</p>
                      </div>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/15">
                        <Lightning size={15} weight="fill" />
                      </div>
                    </button>
                  </div>
                )}
              </SectionCard>

              {/* Preferences */}
              <SectionCard icon={GearSix} title="Preferences">
                <div className="space-y-4 pt-1">
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-muted">Language</p>
                    <Segmented
                      options={["EN", "RU"]}
                      value={lang}
                      onChange={(v) => {
                        setLang(v as "EN" | "RU");
                        localStorage.setItem("get9-lang", v);
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm font-medium text-foreground">Push notifications</span>
                    <Toggle
                      checked={push}
                      onChange={(c) => {
                        setPush(c);
                        localStorage.setItem("get9-push", c ? "1" : "0");
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1">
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
                          setClickTone(t.id); // persists + previews the sound
                        }}
                      />
                    </div>
                  )}
                </div>
              </SectionCard>

              {/* Log out */}
              <button
                onClick={handleSignOut}
                className={`${CARD} flex items-center justify-center gap-2 py-3.5 text-sm font-bold text-foreground transition-colors hover:bg-surface/60`}
              >
                <SignOut size={16} weight="bold" /> Log out
              </button>

              {joined && (
                <p className="-mt-2 text-center text-xs text-muted">Account created {joined}</p>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

/* ─────────────────────────── Building blocks ─────────────────────────── */

function SectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${CARD} p-6 max-md:p-4`}>
      <div className="mb-4 flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
          <Icon size={18} weight="duotone" className="text-primary" />
        </div>
        <h2 className="text-base font-black tracking-tight text-foreground">{title}</h2>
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

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  last,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (c: boolean) => void;
  last?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between py-3.5 ${last ? "" : "border-b border-border/50"}`}>
      <div>
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      <Toggle checked={checked} onChange={onChange} />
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
  return (
    <a
      href={href}
      className={`group flex items-center gap-3 py-3.5 ${last ? "" : "border-b border-border/50"}`}
    >
      {Icon && (
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
          <Icon size={17} weight="duotone" className="text-primary" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{label}</p>
        {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
      </div>
      <CaretRight size={15} weight="bold" className="text-muted/50 transition-colors group-hover:text-primary" />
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

function Toggle({ checked, onChange }: { checked: boolean; onChange: (c: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-primary" : "bg-border"}`}
      aria-pressed={checked}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`}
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
    <div className="flex gap-1 rounded-xl bg-surface p-1">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition-all ${
            value === o ? "bg-white text-foreground shadow-sm" : "text-muted hover:text-foreground"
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
            <div className="h-9 w-9 rounded-xl skeleton" />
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
              <div className="h-9 w-9 rounded-xl skeleton" />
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
          <div className="mt-4 h-10 w-full rounded-xl skeleton" />
        </div>
        <div className={`${CARD} p-6 max-md:p-4`}>
          <div className="mb-4 h-5 w-28 rounded skeleton" />
          <div className="space-y-4">
            <div className="h-9 w-full rounded-xl skeleton" />
            <div className="h-9 w-full rounded-xl skeleton" />
            <div className="h-6 w-full rounded skeleton" />
          </div>
        </div>
        <div className="h-12 w-full rounded-2xl skeleton" />
      </div>
    </div>
  );
}
