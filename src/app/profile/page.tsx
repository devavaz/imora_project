"use client";

import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import TelegramReminderCard from "@/components/TelegramReminderCard";
import LevelBadge from "@/components/LevelBadge";
import { useAuth } from "@/context/AuthContext";
import { toast } from "@/lib/toast";
import { pricingHref } from "@/lib/pro/return-path";
import { ProfileSkeleton } from "./profile-skeleton";
import { SectionCard } from "./section-card";
import { INVITE_REWARD_DAYS, INVITE_TRIAL_DAYS } from "@/lib/invites/config";
import { levelFromXp, type LevelInfo } from "@/lib/levels";
import LevelLadder from "./LevelLadder";
import { isSoundEnabled, setSoundEnabled, getClickTone, setClickTone, CLICK_TONES } from "@/lib/sound";
import Link from "next/link";
import {
  UserCircle,
  Crown,
  GearSix,
  Lifebuoy,
  EnvelopeSimple,
  CalendarBlank,
  Sparkle,
  CaretRight,
  SignOut,
  Lightning,
  PaperPlaneTilt,
  Info,
  Gift,
  PencilSimple,
  ArrowUpRight,
} from "@phosphor-icons/react";
import { TELEGRAM_SUPPORT_HANDLE, TELEGRAM_SUPPORT_URL } from "@/lib/telegram";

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
  xp?: number;
  streak?: number;
  longest_streak?: number;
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
  /** "day" for Pro (6/day), "month" for Free (0 — AI grading is Pro-only) */
  gradePeriod?: "day" | "month";
  resetsAt?: string;
}

const BAND_OPTIONS = ["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0"];

const PLAN_LABEL: Record<string, string> = {
  "1month": "1 month",
  "3month": "3 months",
  "6month": "6 months",
  lifetime: "Lifetime",
};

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
    ? new Date(profile.joined_date).toLocaleDateString("en-US", { month: "short", year: "numeric" })
    : null;
  const examDate = profile?.satTestDate
    ? new Date(profile.satTestDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : null;

  // Level is derived from XP by the same pure function the rest of the app
  // uses (`src/lib/levels.ts`), so the number here can never disagree with the
  // one on /home. Every field below already arrives in the profile payload —
  // the account card costs no extra read.
  const xp = profile?.xp ?? 0;
  const level = levelFromXp(xp);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* The page reads as a settings screen, not a dashboard: the shell's
        * default 1024px column rather than the 1200px wide one, and gutters
        * one step in from the shared value (twMerge lets the override win). */}
      <PageShell as="main" className="space-y-4 px-4 md:px-6">
        {loading ? (
          <ProfileSkeleton />
        ) : (
          <>
            <AccountCard
              isPro={isPro}
              displayName={displayName}
              email={email}
              joined={joined}
              level={level}
              xp={xp}
              streak={profile?.streak ?? 0}
              longestStreak={profile?.longest_streak ?? 0}
              plan={PLAN_LABEL[profile?.proPlan ?? ""] ?? null}
              expiresAt={profile?.proExpiresAt ?? null}
              onUpgrade={() => router.push(pricingHref("/profile"))}
            />

            {/* The two columns carry three cards each. They were two and five,
              * which on a laptop left the left column stopping level with the
              * Telegram card and four hundred pixels of empty page beneath it —
              * the page looked like it had failed to load its second half.
              * Preferences moved across because it is the one right-column card
              * that is a *setting* rather than a Pro surface, and the split now
              * says something: settings on the left, what the account gets on
              * the right. */}
            <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-4 max-lg:grid-cols-1">
              {/* ── LEFT: the account's own settings ── */}
              <div className="flex flex-col gap-4">
                <SectionCard id="goals" icon={UserCircle} title="Profile">
                  <div className="-mt-1">
                    <EditableRow
                      label="Name"
                      value={displayName}
                      type="text"
                      onSave={(v) => save({ displayName: String(v).trim() || displayName })}
                    />
                    <Row label="Email" value={email} hint="Used for login, cannot change" />
                    <EditableRow
                      label="Target band"
                      value={profile?.targetBand != null ? profile.targetBand.toFixed(1) : "Not set"}
                      type="select"
                      options={BAND_OPTIONS}
                      onSave={(v) => save({ targetBand: parseFloat(String(v)) })}
                    />
                    <EditableRow
                      label="Daily study time"
                      value={profile?.dailyMinGoal ? `${profile.dailyMinGoal} min` : "Not set"}
                      type="number"
                      onSave={(v) => save({ dailyMinGoal: Math.max(0, parseInt(String(v)) || 0) })}
                    />
                    <EditableRow
                      label="Exam date"
                      value={examDate ?? "Not set"}
                      type="date"
                      onSave={(v) => save({ satTestDate: String(v) })}
                      last
                    />
                  </div>
                </SectionCard>

                <SectionCard icon={GearSix} title="Preferences">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-foreground">Click sounds</p>
                      <p className="mt-0.5 text-xs text-muted">A soft tick on every answer and tap</p>
                    </div>
                    <Toggle
                      checked={sound}
                      onChange={(c) => {
                        setSound(c);
                        setSoundEnabled(c);
                      }}
                    />
                  </div>
                  {/* The tone picker is the same shape as the row above it —
                    * label and hint left, control right. Stretched to the full
                    * width of this column it was five 140px pills carrying
                    * four-letter words, which is a control sized by its
                    * container rather than by its content. */}
                  {sound && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border/60 pt-4">
                      <div>
                        <p className="text-sm font-semibold text-foreground">Click tone</p>
                        <p className="mt-0.5 text-xs text-muted">Which tick you hear</p>
                      </div>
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
                </SectionCard>

                <SectionCard icon={Lifebuoy} title="Support">
                  <div className="-mt-1">
                    <LinkRow
                      icon={PaperPlaneTilt}
                      label="Telegram"
                      hint={TELEGRAM_SUPPORT_HANDLE}
                      href={TELEGRAM_SUPPORT_URL}
                    />
                    <LinkRow
                      icon={EnvelopeSimple}
                      label="Email"
                      hint="support@imora.uz"
                      href="mailto:support@imora.uz"
                    />
                    <LinkRow icon={Info} label="About" hint="Learn more about Imora" href="/profile/about" last />
                  </div>
                </SectionCard>
              </div>

              {/* ── RIGHT: what the account gets ── */}
              <div className="flex flex-col gap-4">
                <SectionCard icon={Sparkle} title="AI grading">
                  <div className="space-y-4">
                    <QuotaMeter
                      label="Writing"
                      used={aiUsage?.writing?.used ?? aiUsage?.grade?.used ?? 0}
                      limit={aiUsage?.writing?.limit ?? aiUsage?.grade?.limit ?? (isPro ? 6 : 0)}
                    />
                    <QuotaMeter
                      label="Speaking"
                      used={aiUsage?.speaking?.used ?? 0}
                      limit={aiUsage?.speaking?.limit ?? (isPro ? 6 : 0)}
                    />
                  </div>
                  {isPro ? (
                    <p className="mt-4 border-t border-border/60 pt-3 text-[11px] font-medium text-muted">
                      {gradePeriod === "month"
                        ? "Resets on the 1st of each month"
                        : "Resets daily at midnight UTC"}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => router.push(pricingHref("/profile"))}
                      className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-foreground px-3 py-2.5 text-xs font-bold text-white transition-opacity hover:opacity-90"
                    >
                      <Lightning size={13} weight="fill" />
                      Unlock AI grading with Pro
                    </button>
                  )}
                </SectionCard>

                <TelegramReminderCard enabled={!!user && !sessionSyncing} />

                <SectionCard icon={Gift} title="Invite a friend">
                  <div className="space-y-3.5">
                    {/* The deal is two numbers, so it is set as two numbers.
                      * As a sentence with the figures bolded inside it, the
                      * asymmetry that makes the offer work — they get days on
                      * arrival, you get days on their purchase — had to be
                      * read to be seen. */}
                    <dl className="grid grid-cols-2 gap-2.5">
                      <RewardTile
                        value={`${INVITE_TRIAL_DAYS} days`}
                        label="They get, on joining"
                      />
                      <RewardTile
                        value={`${INVITE_REWARD_DAYS} days`}
                        label="You get, when they buy"
                      />
                    </dl>
                    <button
                      type="button"
                      onClick={() => router.push("/invite")}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-border py-2.5 text-xs font-bold text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5"
                    >
                      <Gift size={13} weight="fill" className="text-primary" />
                      Get my invite link
                    </button>
                  </div>
                </SectionCard>

                {/* Signing out is not a card. It was a full `pane` — the same
                  * surface, ring and radius as Preferences — which drew the
                  * one irreversible control on the page at the weight of a
                  * content block. */}
                <button
                  onClick={handleSignOut}
                  className="group flex items-center justify-center gap-2 rounded-xl border border-border py-3 text-[13px] font-bold text-muted transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <SignOut size={15} weight="bold" /> Log out
                </button>
              </div>
            </div>

            {/* Legal is a footer, not three link rows carrying icons and
              * caret chevrons. Nobody scans a profile for the refund policy;
              * they look for it once, at the bottom, where a footer lives. */}
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-1 pb-2 text-xs text-muted">
              <Link href="/privacy" className="rounded px-1 py-0.5 hover:text-foreground hover:underline">
                Privacy
              </Link>
              <span aria-hidden className="text-muted/40">·</span>
              <Link href="/terms" className="rounded px-1 py-0.5 hover:text-foreground hover:underline">
                Terms
              </Link>
              <span aria-hidden className="text-muted/40">·</span>
              <Link href="/refund-policy" className="rounded px-1 py-0.5 hover:text-foreground hover:underline">
                Refunds
              </Link>
            </div>
          </>
        )}
      </PageShell>
    </div>
  );
}

/* ══════════════════════ The account card ══════════════════════════════════
 * One card carries who you are, how far you have come, and what you are paying
 * for. Those were three blocks — a name-over-email header, a progress panel
 * repeating the same person underneath it, and a "Subscription" card parked
 * third in the right-hand column, where the one thing on this account somebody
 * paid for was drawn narrower than the daily-minutes goal.
 *
 * **It is a `pane`, like everything else on this page.** It was a deep teal
 * plate with gold trim, on the reasoning that the hero has to open the page —
 * and it opened a different page. Nothing else in this app is dark on a light
 * ground: the panes are white with a hairline ring, the accent is the brand's
 * lime, and a struck teal-and-gold card sitting on top of five white ones read
 * as a widget pasted in from another product. A hero earns its weight from
 * being first, from carrying the largest type on the screen and from being the
 * only full-width card — not from changing material.
 *
 * So the whole card is the page's own palette: white ground, `border`
 * hairlines between the figures, the brand green on the level ring, the level
 * pill and the progress bar. Every value is ink on white, which is also where
 * the contrast goes right — white type on gold, the thing the old plate had to
 * work hardest to avoid, cannot happen here.
 *
 * **The tier is a badge, not a band.** Pro used to be a full-bleed strip along
 * the foot of the card: sixty pixels of ground, a rule and a sentence, to say
 * one word about the account. It is a small bordered chip in the top-right
 * corner now — the plan and its expiry set underneath the name of the tier —
 * which is the size that claim actually is. Gold survives there, as the one
 * warm thing on the page, because a badge is exactly where a metal belongs.
 * Free keeps the same footprint as a green button: same slot, same size, one
 * of them a statement and the other a target.
 */
function AccountCard({
  isPro,
  displayName,
  email,
  joined,
  level,
  xp,
  streak,
  longestStreak,
  plan,
  expiresAt,
  onUpgrade,
}: {
  isPro: boolean;
  displayName: string;
  email: string;
  joined: string | null;
  level: LevelInfo;
  xp: number;
  streak: number;
  longestStreak: number;
  plan: string | null;
  expiresAt: string | null;
  onUpgrade: () => void;
}) {
  const toNextLevel = Math.max(0, level.nextThreshold - xp);

  return (
    <section className="pane overflow-hidden">
      {/* ── The cover ──
        * A card whose whole job is "this is you" gets one band of decoration,
        * the way an account page anywhere does, and the material it is made of
        * is the rail's: `--rail-edge` into `--rail-bg` into a lighter teal,
        * left to right, with the rail's own `#8ed11f` glowing in at the far
        * end. The band and the sidebar are the only saturated surfaces on the
        * screen, so they had better be the same colour — a mint-and-cloud wash
        * beside a deep teal rail was a second palette three inches from the
        * first.
        *
        * It is 76px of ground and no more: the page below it stays white, so
        * this reads as a header on a light card rather than as the dark plate
        * this card used to be. Nothing is written on it — it is the shelf the
        * monogram stands on, and text over a gradient is the one thing a band
        * like this must never be asked to carry.
        *
        * The tier is the exception, and it sits on its own white chip rather
        * than as type printed on the wash. */}
      <div className="relative h-[76px] overflow-hidden bg-[linear-gradient(105deg,#153a41_0%,#1f5560_38%,#276b74_72%,#2f7d80_100%)] max-md:h-[68px]">
        {/* The rail's accent, as light rather than as a shape: the same lime
          * that marks the active row in the sidebar, reaching in from the
          * corner the gradient is lightest at. */}
        <span aria-hidden className="absolute -bottom-24 -right-10 h-56 w-56 rounded-full bg-[#8ed11f]/25 blur-3xl" />
        <span aria-hidden className="absolute -left-20 -top-24 h-56 w-56 rounded-full bg-black/25 blur-3xl" />
        <span
          aria-hidden
          className="absolute inset-0 [background-image:radial-gradient(rgba(255,255,255,0.11)_1px,transparent_1px)] [background-size:13px_13px]"
        />
        <div className="absolute right-4 top-4">
          {isPro ? <ProBadge plan={plan} expiresAt={expiresAt} /> : <UpgradeButton onClick={onUpgrade} />}
        </div>
      </div>

      <div className="px-5 pb-5">
        {/* The monogram breaks the band's lower edge — the one overlap on the
          * page, and what makes the cover read as behind the person rather
          * than as a stripe above them. */}
        <div className="-mt-8">
          <LevelAvatar initials={initials(displayName)} level={level.level} pct={level.pct} />
        </div>

        <div className="mt-3.5 flex flex-wrap items-start gap-x-8 gap-y-5">
          {/* ── Who ── name over a fact list. Each fact is a glyph and a line,
            * which is what lets five different kinds of thing — an address, a
            * date, a rank — sit in one column without a label apiece. */}
          <div className="min-w-[15rem] flex-1">
            {/* The badge sits on the name, which is the one line on this card
              * everybody reads. It gets room to be a picture here — 40px rather
              * than the 32 it had crowded into the monogram's corner — and it
              * lands next to the thing it is a statement about.
              *
              * `min-w-0` on the heading, or the truncate never fires: a flex
              * item's default min-width is `auto`, so a long name would push
              * the badge off the card instead of clipping itself. The badge is
              * `shrink-0`, so the name yields first.
              *
              * Decorative on purpose — the `Fact` row directly below prints
              * `Lv N · Title`, and an alt here would be that fact twice. */}
            <div className="flex items-center gap-2.5">
              <h1 className="min-w-0 truncate text-[21px] font-semibold leading-tight tracking-[-0.025em] text-foreground max-md:text-lg">
                {displayName}
              </h1>
              <LevelBadge level={level.level} px={40} />
            </div>
            <dl className="mt-2.5 space-y-1.5">
              <Fact icon={EnvelopeSimple} label="Email" value={email || "—"} />
              <Fact icon={Lightning} label="Level" value={`Lv ${level.level} · ${level.title}`} />
              {joined && <Fact icon={CalendarBlank} label="Member since" value={`Member since ${joined}`} />}
            </dl>

            {/* The level fact names a rung and a title and explains neither.
              * The button sits directly under it because that is the line it
              * answers — and it is a chip rather than a link because it opens
              * a reference, not a page. */}
            <LevelLadder level={level} xp={xp} />
          </div>

          {/* ── How far ── four tiles on the page's own surface tint. They are
            * filled rather than ruled because they are the one block on this
            * card that is scanned rather than read, and a fill is what makes
            * four numbers findable at a glance beside a column of prose. */}
          <dl className="grid w-[380px] grid-cols-2 gap-2 max-lg:w-full">
            <StatTile label="Total XP" value={xp.toLocaleString()} />
            <StatTile label="Day streak" value={streak === 1 ? "1 day" : `${streak} days`} />
            <StatTile label="Best streak" value={longestStreak === 1 ? "1 day" : `${longestStreak} days`} />
            <StatTile
              label={level.isMax ? "Level" : `To level ${level.level + 1}`}
              value={level.isMax ? "Max" : `${toNextLevel.toLocaleString()} XP`}
              foot={
                level.isMax ? (
                  "Top level reached"
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-black/[0.07]">
                      <span
                        className="block h-full rounded-full bg-primary transition-[width] duration-700"
                        style={{ width: `${level.pct}%` }}
                      />
                    </span>
                    <span className="tabular-nums">{level.pct}%</span>
                  </span>
                )
              }
            />
          </dl>
        </div>
      </div>
    </section>
  );
}

/** One line of the fact list: a muted glyph, then the value. The label is read
  * by assistive tech only — sighted readers get it from the glyph and from the
  * shape of the value, and printing "Email:" before an address is a word doing
  * nothing an envelope has not already done. */
function Fact({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Icon size={14} weight="regular" aria-hidden className="shrink-0 text-muted/60" />
      <dt className="sr-only">{label}</dt>
      <dd className="min-w-0 truncate text-[12.5px] text-muted">{value}</dd>
    </div>
  );
}

/** A soft tile: label above, figure below, an optional third line for a bar or
  * a caption. No ring — the fill is the edge. */
function StatTile({
  label,
  value,
  foot,
}: {
  label: string;
  value: string;
  foot?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2.5">
      <dt className="truncate text-[11px] font-medium text-muted">{label}</dt>
      <dd className="mt-1 truncate text-[19px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
        {value}
      </dd>
      {foot && <div className="mt-1.5 text-[10.5px] font-medium text-muted/80">{foot}</div>}
    </div>
  );
}

/**
 * The tier, at the size the claim is: a chip carrying the crown, the tier and
 * the plan it runs on. It sits on white over the cover band — a filled cream
 * block was a second coloured object on a card that already has a wash, a ring
 * and a bar, and the eye went to it before the name. The gold survives in the
 * crown alone, which is the smallest amount of metal that still reads as one.
 */
function ProBadge({ plan, expiresAt }: { plan: string | null; expiresAt: string | null }) {
  const until = expiresAt
    ? `until ${new Date(expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
    : "no expiry";
  return (
    <div className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-white/90 px-2.5 py-1.5 ring-1 ring-black/[0.07] backdrop-blur-sm">
      <Crown size={14} weight="fill" className="shrink-0 text-[#b08a3e]" aria-hidden />
      <p className="text-[11px] font-semibold text-foreground">
        Imora Pro
        <span className="font-normal text-muted max-sm:hidden"> · {plan ? `${plan}, ${until}` : until}</span>
      </p>
    </div>
  );
}

/** Free wears the same corner — one of them a statement, the other a target. */
function UpgradeButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex shrink-0 items-center gap-2 rounded-lg bg-primary px-2.5 py-1.5 text-white shadow-3xs transition-[filter] hover:brightness-105"
    >
      <Crown size={14} weight="fill" className="shrink-0" aria-hidden />
      <span className="text-[11px] font-semibold">
        Upgrade to Imora Pro
        <span className="font-normal text-white/85 max-sm:hidden"> · from 59 000 so&apos;m</span>
      </span>
      <ArrowUpRight size={13} weight="bold" className="shrink-0 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

/**
 * The monogram wearing its level ring. Progress inside the current level is
 * the one number on this page worth drawing rather than printing — it is the
 * only one that moves — and wrapping it round the avatar is what let identity
 * and progress become a single card instead of two.
 *
 * The ring is the brand green in both tiers. It was the tier's metal, which
 * put a gold ring on a Pro account and a lime one on a free account and so
 * asked one graphic to carry two facts; the tier has its own badge now, and a
 * level ring is about the level.
 */
function LevelAvatar({ initials, level, pct }: { initials: string; level: number; pct: number }) {
  const R = 35;
  const C = 2 * Math.PI * R;
  return (
    <div className="relative h-[66px] w-[66px] shrink-0 rounded-full bg-white p-[3px] shadow-[0_1px_2px_rgb(0_0_0/0.06)]">
      <svg viewBox="0 0 80 80" className="absolute inset-[3px] h-[calc(100%-6px)] w-[calc(100%-6px)] -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={R} fill="none" stroke="var(--color-border)" strokeWidth="4" />
        <circle
          cx="40"
          cy="40"
          r={R}
          fill="none"
          stroke="url(#lvl-ring)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - Math.min(100, Math.max(0, pct)) / 100)}
          style={{ transition: "stroke-dashoffset 900ms cubic-bezier(0.16,1,0.3,1)" }}
        />
        <defs>
          <linearGradient id="lvl-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6db802" />
            <stop offset="100%" stopColor="#a8e04a" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-[10px] flex items-center justify-center rounded-full bg-surface text-[13px] font-bold tracking-wide text-foreground ring-1 ring-black/5">
        {initials}
      </div>
      {/* Dark chip, white numeral: on a white card the numeral has to invert,
        * or the badge is a pale disc on a pale ground.
        *
        * The badge itself sits beside the name instead. A 32px emblem in this
        * corner had to compete with the monogram and the progress ring inside
        * a 66px square, and at that size it read as a smudge on the avatar
        * rather than as a thing earned. */}
      <span className="absolute bottom-0 right-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1.5 text-[9.5px] font-bold tabular-nums text-white ring-2 ring-white">
        {level}
      </span>
    </div>
  );
}

/* ─────────────────────────── Building blocks ─────────────────────────── */

/**
 * Label left, value right — a definition list, not a stack of two lines. The
 * stacked form spent two rows of height on every field and left the value
 * floating in the middle of a wide card with nothing to align to.
 */
function Row({ label, value, hint, last }: { label: string; value: string; hint?: string; last?: boolean }) {
  return (
    <div
      className={`flex min-h-[46px] items-center justify-between gap-4 py-2 ${last ? "" : "border-b border-border/60"}`}
    >
      <div className="shrink-0">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {hint && <p className="mt-0.5 text-[11px] text-muted/70">{hint}</p>}
      </div>
      {/* `min-w-0`, or the truncate never fires: a flex item's default
        * min-width is `auto`, so a long email widens the row instead. */}
      <p className="min-w-0 truncate pr-8 text-[14px] font-semibold text-foreground">{value}</p>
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

  const field =
    "w-48 rounded-lg border border-primary/40 bg-white px-2.5 py-1.5 text-right text-sm font-semibold text-foreground outline-none ring-2 ring-primary/10";

  return (
    <div
      className={`flex min-h-[46px] items-center justify-between gap-4 py-1.5 ${last ? "" : "border-b border-border/60"}`}
    >
      <p className="shrink-0 text-[13px] font-medium text-muted">{label}</p>
      {editing ? (
        type === "select" ? (
          <select
            ref={inputRef as React.RefObject<HTMLSelectElement>}
            defaultValue={draft}
            onBlur={(e) => commit(e.target.value)}
            onChange={(e) => commit(e.target.value)}
            className={field}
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
            className={field}
          />
        )
      ) : (
        <button
          onClick={start}
          aria-label={`Edit ${label.toLowerCase()}`}
          className="group -mr-2 flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-right transition-colors hover:bg-surface"
        >
          <span
            className={`truncate text-[14px] font-semibold ${value === "Not set" ? "text-muted/60" : "text-foreground"}`}
          >
            {value}
          </span>
          {/* Always drawn, never only on hover: a phone has no hover, and a
            * value that is silently tappable is a value nobody taps. The
            * chip is what aligns it with the read-only row's `pr-8`, so the
            * five values in this card share one right edge instead of each
            * sitting wherever its own affordance left it. */}
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface text-muted/50 transition-colors group-hover:bg-primary/10 group-hover:text-primary">
            <PencilSimple size={12} weight="bold" />
          </span>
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
  // The 36px tinted tile each of these carried is gone for the same reason the
  // section headers' did: three of them in a card is a column of green
  // squares, and none of the three links is more important for having one.
  const className = `group flex items-center gap-3 py-3 ${last ? "" : "border-b border-border/60"}`;

  const content = (
    <>
      {Icon && (
        <Icon
          size={17}
          weight="regular"
          aria-hidden
          className="shrink-0 text-muted/60 transition-colors group-hover:text-primary"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold text-foreground">{label}</p>
        {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
      </div>
      <CaretRight size={14} weight="bold" className="text-muted/40 transition-colors group-hover:text-primary" />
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

function RewardTile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-xl bg-surface px-3 py-2.5 ring-1 ring-border/70">
      <dt className="sr-only">{label}</dt>
      <dd className="text-[17px] font-semibold leading-none tracking-[-0.02em] text-foreground">{value}</dd>
      <p aria-hidden className="mt-1.5 text-[10.5px] font-medium leading-snug text-muted">
        {label}
      </p>
    </div>
  );
}

/**
 * **Six grades a day is a countable number, so it is drawn as six things.**
 * This was a percentage bar with `0 / 6` above it and "6 remaining today"
 * beneath — three lines and two numbers to say a thing the reader could have
 * counted at a glance, and a bar whose 17% steps carry no meaning anyway. Pips
 * make the remaining allowance literal: the eye lands on the gap.
 *
 * The bar is kept for the case that made it necessary — `GRADE_FREE_MONTHLY`
 * can re-open a monthly allowance without a deploy, and fifty pips is a
 * hairline comb. Twelve is the switchover: two rows of six is still countable,
 * anything past it is not.
 */
function QuotaMeter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const safeLimit = Math.max(0, limit);

  if (safeLimit <= 0) {
    return (
      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-foreground">{label}</span>
          <span className="inline-flex items-center rounded-full bg-surface px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-muted ring-1 ring-border/70">
            Pro
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-surface ring-1 ring-border/60" />
      </div>
    );
  }

  const safeUsed = Math.min(Math.max(0, used), safeLimit);
  const remaining = safeLimit - safeUsed;
  const exhausted = remaining === 0;
  const low = !exhausted && remaining <= Math.max(1, Math.floor(safeLimit * 0.2));

  const countClass = exhausted ? "text-red-600" : low ? "text-amber-600" : "text-foreground";

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold text-foreground">{label}</span>
        <span className={`text-[11px] font-bold tabular-nums ${countClass}`}>
          {exhausted ? "None left" : `${remaining} of ${safeLimit} left`}
        </span>
      </div>
      {safeLimit <= 12 ? (
        <div className="flex gap-1.5">
          {Array.from({ length: safeLimit }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                i < safeUsed
                  ? exhausted
                    ? "bg-red-400"
                    : "bg-foreground/25"
                  : low
                    ? "bg-amber-500"
                    : "bg-primary"
              }`}
            />
          ))}
        </div>
      ) : (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface ring-1 ring-border/60">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              exhausted ? "bg-red-500" : low ? "bg-amber-500" : "bg-primary"
            }`}
            style={{ width: `${Math.round((remaining / safeLimit) * 100)}%` }}
          />
        </div>
      )}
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
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${checked ? "translate-x-5" : "translate-x-0"}`}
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
    <div className="flex shrink-0 gap-1 rounded-xl bg-surface p-1 ring-1 ring-border/60">
      {options.map((o) => (
        <button
          key={o}
          onClick={() => onChange(o)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
            value === o
              ? "bg-white text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.06)]"
              : "text-muted hover:text-foreground"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}
