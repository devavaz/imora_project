"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { ArrowDown, ArrowRight, ArrowUp, Crown, Lightning, Trophy } from "@phosphor-icons/react";
import Navbar from "@/components/Navbar";
import AnimatedNumber from "@/components/AnimatedNumber";
import { PageHeader, PageShell } from "@/components/PageShell";
import { SegmentedTabs, type TabItem } from "@/components/PageTabs";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

/**
 * The season board as a dense card grid.
 *
 * Twenty-four learners plus you — always exactly twenty-five cells, so the
 * grid stays a clean rectangle and your own card is the one that closes it,
 * whether you sit at rank 4 or rank 4,000. That last cell is the whole point:
 * a board that ends at rank 24 tells the other 99% of learners the board is
 * not about them.
 *
 * Zone (promotion / relegation) is carried by the rank numeral's colour and a
 * single chevron — never a tinted card. Fills are reserved for identity in
 * this design system, not for state.
 */

const TOP_CELLS = 24;
const GRID_CELLS = TOP_CELLS + 1;

interface BoardRow {
  uid: string;
  name: string;
  xp: number;
  rank: number;
  days: Record<string, number>;
  isYou: boolean;
}

interface AllTimeRow {
  id: string;
  name: string;
  xp: number;
  rank: number;
  initial: string;
  isYou?: boolean;
}

interface LeaderboardResponse {
  season: {
    id: string;
    number: number;
    label: string;
    days: string[];
    todayYmd: string;
    endsAt: number;
    progress: number;
  };
  league: {
    tier: string;
    tierName: string;
    tierHex: string;
    divisionIndex: number;
    divisionCount: number;
    size: number;
    promote: number;
    relegate: number;
  };
  you: { placed: boolean; rank: number | null; xp: number; todayXp: number };
  rows: BoardRow[];
  leaderXp: number;
  allTime: AllTimeRow[];
}

type Zone = "promotion" | "relegation" | "safe";

function zoneOf(rank: number, size: number, promote: number, relegate: number): Zone {
  if (promote > 0 && rank <= promote) return "promotion";
  if (relegate > 0 && rank > size - relegate) return "relegation";
  return "safe";
}

const ZONE_TEXT: Record<Zone, string> = {
  promotion: "text-primary",
  relegation: "text-coral",
  safe: "text-muted",
};

const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
function roman(n: number): string {
  return ROMAN[n] ?? String(n);
}

const TIER_ORDER = ["Bronze", "Silver", "Gold", "Sapphire", "Emerald", "Amethyst", "Obsidian"];
function nextTierName(current: string): string {
  const i = TIER_ORDER.indexOf(current);
  return i === -1 || i === TIER_ORDER.length - 1 ? "the next league" : TIER_ORDER[i + 1];
}

/* ────────────────────────────── crest ────────────────────────────── */

/**
 * The league crest. A shield rather than a medal — a medal is something you
 * were given, a shield is something you hold, and next week you have to hold
 * it again.
 */
function LeagueCrest({ hex, division, size = 56 }: { hex: string; division: number; size?: number }) {
  const id = `crest-${hex.slice(1)}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="shrink-0">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={hex} stopOpacity="0.95" />
          <stop offset="100%" stopColor={hex} stopOpacity="0.62" />
        </linearGradient>
      </defs>
      <path
        d="M32 3 L58 13 V32 C58 46.5 46.5 56.5 32 61 C17.5 56.5 6 46.5 6 32 V13 Z"
        fill={`url(#${id})`}
      />
      <path
        d="M32 3 L58 13 V32 C58 46.5 46.5 56.5 32 61 C17.5 56.5 6 46.5 6 32 V13 Z"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <path
        d="M32 9 L52 16.7 V32 C52 43.4 42.9 51.5 32 55.4 C21.1 51.5 12 43.4 12 32 V16.7 Z"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.28"
        strokeWidth="1"
      />
      <text x="32" y="38" textAnchor="middle" fill="#fff" fontSize="19" fontWeight="800" letterSpacing="0.5">
        {roman(division)}
      </text>
    </svg>
  );
}

/* ──────────────────────────── season pane ────────────────────────── */

function formatRemaining(ms: number): { value: string; urgent: boolean } {
  if (ms <= 0) return { value: "closing", urgent: true };
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return { value: `${d}d ${h}h`, urgent: false };
  if (h > 0) return { value: `${h}h ${m}m`, urgent: h < 6 };
  return { value: `${m}m ${String(sec).padStart(2, "0")}s`, urgent: true };
}

/**
 * Isolated so the ticking clock re-renders eleven characters and not the whole
 * board — the same reason the exam countdown lives outside exam state.
 */
function SeasonCountdown({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const { value, urgent } = formatRemaining(endsAt - now);
  return (
    <p
      className={cn(
        "text-2xl font-black leading-none tabular-nums tracking-tight transition-colors max-md:text-xl",
        urgent ? "text-coral" : "text-foreground",
      )}
    >
      {value}
    </p>
  );
}

function SeasonRing({ progress, hex }: { progress: number; hex: string }) {
  const r = 26;
  const len = 2 * Math.PI * r;
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden className="-rotate-90 shrink-0">
      <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" className="text-border" strokeWidth="3" />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke={hex}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={len}
        strokeDashoffset={len * (1 - Math.min(1, Math.max(0, progress)))}
        className="ring-sweep"
        style={{ ["--ring-len" as string]: `${len}` }}
      />
    </svg>
  );
}

function SeasonPane({ data }: { data: LeaderboardResponse }) {
  const { season, league } = data;
  const dayIndex = Math.max(0, season.days.indexOf(season.todayYmd));
  return (
    <section className="pane flex items-center gap-5 p-5 max-md:flex-col max-md:items-start max-md:gap-4 max-md:p-4">
      <LeagueCrest hex={league.tierHex} division={league.divisionIndex} />

      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted">
          Season {season.number} · {season.label}
        </p>
        <h2 className="mt-1 text-xl font-black tracking-tight text-foreground max-md:text-lg">
          {league.tierName} League
          <span className="text-muted"> · Division {league.divisionIndex}</span>
        </h2>
        <p className="mt-1 text-xs text-muted">
          {league.size === 0
            ? "No one has scored yet — the board opens with the first drill."
            : `${league.size} ${league.size === 1 ? "learner" : "learners"} on this board`}
          {league.divisionCount > 1 ? ` · ${league.divisionCount} divisions in ${league.tierName}` : ""}
        </p>
      </div>

      <div className="flex items-center gap-4 max-md:w-full max-md:justify-between">
        <div className="text-right max-md:text-left">
          <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted">Season ends</p>
          <div className="mt-1">
            <SeasonCountdown endsAt={season.endsAt} />
          </div>
          <p className="mt-1 text-[10px] font-semibold tabular-nums text-muted">Day {dayIndex + 1} of 7</p>
        </div>
        <SeasonRing progress={season.progress} hex={league.tierHex} />
      </div>
    </section>
  );
}

/* ───────────────────────────── week strip ────────────────────────── */

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * Seven dots — one per day of the season, filled when that day earned ranked
 * XP. It costs nothing (the `days` map already exists for the daily cap) and
 * says the one thing raw XP cannot: whether someone is ahead because they are
 * consistent, or because they had one enormous Sunday.
 */
function WeekStrip({
  days,
  seasonDays,
  todayYmd,
  showLetters = false,
}: {
  days: Record<string, number>;
  seasonDays: string[];
  todayYmd: string;
  showLetters?: boolean;
}) {
  return (
    <span className="flex items-center gap-1" aria-hidden>
      {seasonDays.map((ymd, i) => {
        const xp = days[ymd] ?? 0;
        const isToday = ymd === todayYmd;
        return (
          <span key={ymd} className="flex flex-col items-center gap-1">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                xp >= 100 ? "bg-primary" : xp > 0 ? "bg-primary/40" : "bg-border",
                isToday && xp === 0 && "ring-1 ring-foreground/25",
              )}
            />
            {showLetters && (
              <span
                className={cn(
                  "text-[8px] font-bold leading-none",
                  isToday ? "text-foreground" : "text-muted/60",
                )}
              >
                {DAY_LETTERS[i]}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

/* ─────────────────────────── learner card ────────────────────────── */

function LearnerCard({
  row,
  zone,
  seasonDays,
  todayYmd,
  index,
  cutLine,
  placeholder = false,
}: {
  row: BoardRow;
  zone: Zone;
  seasonDays: string[];
  todayYmd: string;
  index: number;
  /** Set on the last promoting card and the first relegating one. */
  cutLine?: Zone | null;
  /** The learner has not scored this season — shown as the open last cell. */
  placeholder?: boolean;
}) {
  return (
    <div
      className={cn(
        "ladder-row-in pane flex items-center gap-2.5 p-3 max-md:gap-2 max-md:p-2.5",
        placeholder && "border-dashed",
      )}
      style={{
        animationDelay: `${Math.min(index, 20) * 22}ms`,
        ...(row.isYou ? { ["--pane-ring" as string]: "rgb(46 204 113 / 0.55)" } : null),
      }}
    >
      <span
        className={cn(
          "w-7 shrink-0 text-center text-sm font-black tabular-nums max-md:w-6 max-md:text-xs",
          row.isYou ? "text-primary" : ZONE_TEXT[zone],
        )}
      >
        {row.rank > 0 ? row.rank : "—"}
      </span>

      <span
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black max-md:h-8 max-md:w-8",
          row.isYou ? "bg-primary text-white" : "bg-surface text-foreground ring-1 ring-black/[0.06]",
        )}
      >
        {(row.name || "S").charAt(0).toUpperCase()}
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-1">
          <span
            className={cn(
              "truncate text-[13px] font-bold leading-tight tracking-tight",
              row.isYou ? "text-primary" : "text-foreground",
            )}
          >
            {row.isYou ? "You" : row.name}
          </span>
          {row.rank === 1 && row.xp > 0 && <Crown size={12} weight="fill" className="shrink-0 text-gold" />}
          {cutLine === "promotion" && (
            <ArrowUp size={10} weight="bold" className="shrink-0 text-primary" />
          )}
          {cutLine === "relegation" && (
            <ArrowDown size={10} weight="bold" className="shrink-0 text-coral" />
          )}
        </span>

        <span className="text-[11px] font-semibold tabular-nums leading-tight text-muted">
          {row.xp.toLocaleString()} XP
        </span>

        <span className="mt-1 max-md:hidden">
          <WeekStrip days={row.days} seasonDays={seasonDays} todayYmd={todayYmd} />
        </span>
      </span>
    </div>
  );
}

/**
 * Twenty-four learners plus your own card, always. If you already sit inside
 * the top twenty-four, the grid simply runs to twenty-five and highlights you
 * where you stand — no duplicate card, no gap in the sequence.
 */
function LearnerGrid({ data }: { data: LeaderboardResponse }) {
  const { rows, league, season, you } = data;
  const mine = rows.find((r) => r.isYou) ?? null;
  const inTop = mine != null && mine.rank <= TOP_CELLS;

  const ghost: BoardRow = {
    uid: "you",
    name: "You",
    xp: you.xp,
    rank: you.rank ?? 0,
    days: {},
    isYou: true,
  };

  const cells = inTop
    ? rows.filter((r) => r.rank <= GRID_CELLS)
    : [...rows.filter((r) => r.rank <= TOP_CELLS), mine ?? ghost];

  return (
    <div className="grid grid-cols-5 gap-3 max-[1100px]:grid-cols-4 max-[880px]:grid-cols-3 max-md:grid-cols-2 max-md:gap-2.5">
      {cells.map((row, i) => (
        <LearnerCard
          key={row.uid || `cell-${i}`}
          row={row}
          zone={zoneOf(row.rank, league.size, league.promote, league.relegate)}
          seasonDays={season.days}
          todayYmd={season.todayYmd}
          index={i}
          cutLine={
            league.promote > 0 && row.rank === league.promote
              ? "promotion"
              : league.relegate > 0 && row.rank === league.size - league.relegate + 1
                ? "relegation"
                : null
          }
          placeholder={row.isYou && !you.placed}
        />
      ))}
    </div>
  );
}

/* ─────────────────────────── standing strip ──────────────────────── */

function StripCell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 px-5 max-md:px-0">
      <p className="text-[10px] font-black uppercase tracking-[0.14em] text-muted">{label}</p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

/**
 * The single most useful number on this page is not the rank — it is the gap.
 * "5 XP behind Kamila" is something a learner can close before dinner; "rank
 * 214 of 30,000" is not.
 */
function StandingStrip({ data }: { data: LeaderboardResponse }) {
  const { you, rows, season, league } = data;
  const i = rows.findIndex((r) => r.isYou);
  const above = i > 0 ? rows[i - 1] : null;
  const mine = i >= 0 ? rows[i] : null;
  const zone = you.rank ? zoneOf(you.rank, league.size, league.promote, league.relegate) : "safe";

  return (
    <section className="pane flex items-stretch divide-x divide-border/50 py-4 max-md:grid max-md:grid-cols-2 max-md:gap-4 max-md:divide-x-0 max-md:p-4">
      <StripCell label="Your position">
        {you.rank ? (
          <p className="flex items-baseline gap-2">
            <span className="text-3xl font-black leading-none tracking-tight text-foreground">
              <span className="align-top text-base text-muted">#</span>
              {you.rank}
            </span>
            <span className="text-xs font-semibold text-muted">of {league.size}</span>
          </p>
        ) : (
          <p className="text-lg font-black leading-none tracking-tight text-foreground">Not yet ranked</p>
        )}
        <p
          className={cn(
            "mt-1.5 inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-[0.12em]",
            zone === "promotion" ? "text-primary" : zone === "relegation" ? "text-coral" : "text-muted",
          )}
        >
          {you.rank && zone === "promotion" && <ArrowUp size={10} weight="bold" />}
          {you.rank && zone === "relegation" && <ArrowDown size={10} weight="bold" />}
          {!you.rank
            ? "One drill puts you on the board"
            : zone === "promotion"
              ? "In the promotion zone"
              : zone === "relegation"
                ? "In the drop zone"
                : "Holding position"}
        </p>
      </StripCell>

      <StripCell label="Season XP">
        <p className="text-2xl font-black leading-none tabular-nums text-foreground">
          <AnimatedNumber value={you.xp} />
        </p>
      </StripCell>

      <StripCell label="Today">
        <p className="flex items-center gap-1 text-2xl font-black leading-none tabular-nums text-foreground">
          {you.todayXp > 0 && <Lightning size={15} weight="fill" className="text-gold" />}
          <AnimatedNumber value={you.todayXp} />
        </p>
      </StripCell>

      <StripCell label="Your week">
        <div className="pt-0.5">
          <WeekStrip
            days={mine?.days ?? {}}
            seasonDays={season.days}
            todayYmd={season.todayYmd}
            showLetters
          />
        </div>
      </StripCell>

      <div className="flex flex-1 items-center justify-end gap-4 px-5 max-md:col-span-2 max-md:flex-col max-md:items-start max-md:gap-3 max-md:px-0">
        {above && mine && (
          <p className="text-right max-md:text-left">
            <span className="block text-[10px] font-black uppercase tracking-[0.14em] text-muted">
              Next up
            </span>
            <span className="mt-1.5 block text-xs font-semibold text-foreground">
              {(above.xp - mine.xp).toLocaleString()} XP behind{" "}
              <strong className="font-black">{above.name}</strong>
            </span>
          </p>
        )}
        <Link
          href="/drills"
          className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-white transition-colors hover:bg-primary-hover max-md:w-full max-md:justify-center"
        >
          Earn XP now
          <ArrowRight size={13} weight="bold" />
        </Link>
      </div>
    </section>
  );
}

/* ──────────────────────────── how it works ───────────────────────── */

function HowItWorks({ promote, relegate, tierName }: { promote: number; relegate: number; tierName: string }) {
  const rules: { tone: string; body: React.ReactNode }[] = [
    {
      tone: "bg-primary",
      body: (
        <>
          Every Monday the board resets. XP earned during the week is what ranks you — lifetime XP
          does not carry over.
        </>
      ),
    },
    ...(promote > 0
      ? [
          {
            tone: "bg-primary",
            body: (
              <>
                The top <strong className="text-foreground">{promote}</strong> move up to{" "}
                {nextTierName(tierName)} next season.
              </>
            ),
          },
        ]
      : []),
    ...(relegate > 0
      ? [
          {
            tone: "bg-coral",
            body: (
              <>
                The bottom <strong className="text-foreground">{relegate}</strong> drop a league.
              </>
            ),
          },
        ]
      : []),
    {
      tone: "bg-border",
      body: (
        <>
          Ranked XP is capped at 400 a day, so the board rewards showing up seven times, not once
          for nine hours.
        </>
      ),
    },
  ];

  return (
    <section className="pane p-5 max-md:p-4">
      <p className="text-[11px] font-black uppercase tracking-[0.16em] text-muted">How the ladder works</p>
      <ul className="mt-3 grid grid-cols-4 gap-x-6 gap-y-2.5 max-[880px]:grid-cols-2 max-md:grid-cols-1">
        {rules.map((rule, i) => (
          <li key={i} className="flex gap-2 text-xs leading-relaxed text-muted">
            <span className={cn("mt-1.5 h-1 w-1 shrink-0 rounded-full", rule.tone)} />
            <span>{rule.body}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ──────────────────────────── all-time tab ───────────────────────── */

function AllTimeBoard({ rows }: { rows: AllTimeRow[] }) {
  if (rows.length === 0) return <EmptyNote>No lifetime standings yet.</EmptyNote>;
  return (
    <div className="grid grid-cols-5 gap-3 max-[1100px]:grid-cols-4 max-[880px]:grid-cols-3 max-md:grid-cols-2 max-md:gap-2.5">
      {rows.map((row, i) => (
        <div
          key={row.id}
          className="ladder-row-in pane flex items-center gap-2.5 p-3 max-md:gap-2 max-md:p-2.5"
          style={{
            animationDelay: `${Math.min(i, 20) * 22}ms`,
            ...(row.isYou ? { ["--pane-ring" as string]: "rgb(46 204 113 / 0.55)" } : null),
          }}
        >
          <span
            className={cn(
              "w-7 shrink-0 text-center text-sm font-black tabular-nums max-md:w-6 max-md:text-xs",
              row.isYou ? "text-primary" : row.rank <= 3 ? "text-foreground" : "text-muted",
            )}
          >
            {row.rank}
          </span>
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black max-md:h-8 max-md:w-8",
              row.isYou ? "bg-primary text-white" : "bg-surface text-foreground ring-1 ring-black/[0.06]",
            )}
          >
            {row.initial}
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex items-center gap-1">
              <span
                className={cn(
                  "truncate text-[13px] font-bold leading-tight tracking-tight",
                  row.isYou ? "text-primary" : "text-foreground",
                )}
              >
                {row.isYou ? "You" : row.name}
              </span>
              {row.rank === 1 && <Crown size={12} weight="fill" className="shrink-0 text-gold" />}
            </span>
            <span className="text-[11px] font-semibold tabular-nums leading-tight text-muted">
              {row.xp.toLocaleString()} XP
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/* ───────────────────────────── scaffolding ───────────────────────── */

function EmptyNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="pane flex flex-col items-center gap-2 px-6 py-14 text-center">
      <Trophy size={26} weight="duotone" className="text-border" />
      <p className="text-sm font-bold text-foreground">{children}</p>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="grid grid-cols-5 gap-3 max-[1100px]:grid-cols-4 max-[880px]:grid-cols-3 max-md:grid-cols-2 max-md:gap-2.5">
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="pane flex items-center gap-2.5 p-3">
          <span className="h-3 w-4 shrink-0 rounded skeleton" />
          <span className="h-9 w-9 shrink-0 rounded-full skeleton" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="h-3 w-full rounded skeleton" />
            <span className="h-2.5 w-2/3 rounded skeleton" />
          </span>
        </div>
      ))}
    </div>
  );
}

function SectionHeading({ title, note }: { title: string; note?: React.ReactNode }) {
  return (
    <div>
      <h2 className="text-base font-black tracking-tight text-foreground">{title}</h2>
      {note && <p className="mt-0.5 text-xs italic text-muted">{note}</p>}
    </div>
  );
}

const TABS: TabItem[] = [
  { key: "season", label: "This season", icon: Lightning },
  { key: "all", label: "All time", icon: Trophy },
];

export default function LeaderboardClient() {
  const { user, sessionSyncing } = useAuth();
  const [tab, setTab] = useState("season");

  const { data, isLoading } = useQuery({
    queryKey: ["leaderboard", user?.uid ?? null],
    queryFn: async () => {
      // `?preview=1` (with an optional `&tier=`) renders the dev fixture
      // board. Read here rather than through useSearchParams so a
      // development-only flag costs the page no Suspense boundary — queryFn
      // only ever runs on the client, and the API ignores it in production.
      const q = new URLSearchParams(window.location.search);
      const res = await fetch(
        q.get("preview") === "1" ? `/api/leaderboard?${q.toString()}` : "/api/leaderboard",
      );
      if (!res.ok) return null;
      return (await res.json()) as LeaderboardResponse;
    },
    enabled: !sessionSyncing,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const description = data
    ? `${data.league.tierName} League · Season ${data.season.number} · resets Monday`
    : "Weekly leagues. Everyone starts Monday at zero.";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      <PageShell as="main" width="wide">
        <PageHeader
          title="Leaderboard"
          description={description}
          actions={<SegmentedTabs items={TABS} active={tab} onSelect={setTab} />}
          className="max-md:flex-col max-md:items-start max-md:gap-3"
        />

        {!user && (
          <div className="pane flex items-center justify-between gap-4 p-4 max-md:flex-col max-md:items-start max-md:gap-3">
            <p className="text-xs font-semibold leading-relaxed text-muted">
              Sign in to take a place on the ladder and keep your league between seasons.
            </p>
            <Link
              href="/login"
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-bold text-white transition-colors hover:bg-primary-hover max-md:w-full max-md:justify-center"
            >
              Sign in
              <ArrowRight size={13} weight="bold" />
            </Link>
          </div>
        )}

        {isLoading || !data ? (
          <BoardSkeleton />
        ) : tab === "all" ? (
          <>
            <SectionHeading
              title="All time"
              note="Lifetime XP across every season — the hall, not the race."
            />
            <AllTimeBoard rows={data.allTime} />
          </>
        ) : (
          <>
            <SeasonPane data={data} />
            <StandingStrip data={data} />

            <SectionHeading
              title="Top learners this season"
              /* Nothing when the board is empty — the season pane and the
                 empty state below already say it, twice. */
              note={
                data.league.size === 0
                  ? null
                  : data.you.rank
                    ? `You are in position ${data.you.rank} of ${data.league.size} learners in ${data.league.tierName} Division ${data.league.divisionIndex}`
                    : `${data.league.size} learners are already on this board — one drill puts you among them`
              }
            />

            {data.rows.length === 0 && !data.you.placed ? (
              <EmptyNote>The season is open — the first drill takes rank&nbsp;1.</EmptyNote>
            ) : (
              <LearnerGrid data={data} />
            )}

            <HowItWorks
              promote={data.league.promote}
              relegate={data.league.relegate}
              tierName={data.league.tierName}
            />
          </>
        )}
      </PageShell>
    </div>
  );
}
