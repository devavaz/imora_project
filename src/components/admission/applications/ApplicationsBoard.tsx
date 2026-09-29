"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarBlank,
  ChatCircleDots,
  ListChecks,
  MagnifyingGlass,
  PencilSimpleLine,
  Plus,
  ShareNetwork,
} from "@phosphor-icons/react";

import { cn } from "@/lib/utils";
import { COUNTRY_META, FlagChip } from "@/components/admission/country-flags";
import { FOCUS_RING, useSavedUniversities } from "@/components/admission/universities-shared";
import { formatDeadline } from "@/components/admission/UniversityList";
import { PaintedHero } from "@/components/admission/painted-hero";
import { SegmentedTabs } from "@/components/PageTabs";
import {
  addDays,
  formatBand,
  MAX_APPLICATIONS,
  type Application,
  type CareerIndex,
} from "@/lib/admission/applications";
import { useApplications, type Removed } from "@/lib/admission/applications-store";
import { clearsBand, entryLabel, type UniRow } from "@/lib/admission/university-row";

import { AddUniversityDialog } from "./AddUniversityDialog";
import { ApplicationsSkeleton } from "./ApplicationsSkeleton";
import { BandChoices } from "./BandMeter";
import { MentorSheet } from "./MentorChat";
import { StatusMark } from "./parts";
import { LetterTab } from "./LetterTab";
import { ShareDialog } from "./ShareDialog";
import { ShortlistView } from "./ShortlistView";
import { SummaryCard } from "./SummaryCard";
import { TimelineView } from "./TimelineView";
import { UniversityDrawer, UniversityPanel } from "./UniversityDrawer";

type Tab = "list" | "timeline" | "letter";

const TABS: readonly Tab[] = ["list", "timeline", "letter"];

/* Only read in the first render. Until the board hydrates it draws a skeleton
   whatever the tab is, so the server's "list" and this never disagree in markup. */
function tabFromUrl(): Tab {
  if (typeof window === "undefined") return "list";
  const t = new URLSearchParams(window.location.search).get("tab");
  return TABS.includes(t as Tab) ? (t as Tab) : "list";
}

type Pair = { uni: UniRow; app: Application };

/* True only after hydration. The list lives in localStorage, so the server and
   the first client paint both see an empty list — rendering the empty state
   there would flash "add your first university" at someone with ten. */
const noop = () => () => {};
function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

/* Wide enough for the list and the open application side by side. Below it
   the application opens as a sheet over the list instead. */
const SPLIT_QUERY = "(min-width: 1024px)";
function subscribeSplit(onChange: () => void) {
  const mq = window.matchMedia(SPLIT_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useSplit() {
  return useSyncExternalStore(subscribeSplit, () => window.matchMedia(SPLIT_QUERY).matches, () => false);
}

/**
 * My Applications: up to ten universities, one timeline, one mentor.
 *
 * The page answers one question above the fold — "where am I?" — in a single
 * summary card (next deadline, band, checklist, the one task to do next), and
 * everything else lives one tab down. It used to open on five separate
 * widgets of equal weight, and a student could not tell which one to read.
 *
 * University figures come from the researched corpus the server hands in;
 * everything the student adds — picks, order, checklist, band, messages — goes
 * through `useApplications()`: localStorage first, then the student's account.
 */
export function ApplicationsBoard({
  rows,
  careers,
  today,
  sample,
}: {
  rows: readonly UniRow[];
  careers: CareerIndex;
  today: string;
  sample: boolean;
}) {
  const hydrated = useHydrated();
  const split = useSplit();
  const { state, syncing, add, remove, restore, move, moveTo, setTask, setBand, postMessage } = useApplications();
  const { saved } = useSavedUniversities();

  const [tab, setTabState] = useState<Tab>(tabFromUrl);
  /* The tab is in the address (`?tab=letter`), so a lesson's back link, a
     reload and a shared link all land where the student was. `replaceState`, not
     a navigation: switching tabs should not add a history entry or re-render
     the server page. */
  const setTab = (next: Tab) => {
    setTabState(next);
    const url = new URL(window.location.href);
    if (next === "list") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
  };
  const [adding, setAdding] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [thread, setThread] = useState("general");
  const [about, setAbout] = useState<string | null>(null);
  const [mentorOpen, setMentorOpen] = useState(false);
  /* Mentor replies the student has already seen. Null until the sheet first
     opens, and null reads as "all seen" — a reload should not light up a dot
     for a conversation they read yesterday. */
  const [seen, setSeen] = useState<number | null>(null);
  const [undo, setUndo] = useState<{ removed: Removed; name: string; timer: number } | null>(null);

  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);

  /* An id the corpus no longer carries is dropped silently rather than
     rendered as a broken row. */
  const pairs: Pair[] = state.apps.flatMap((app) => {
    const uni = byId.get(app.id);
    return uni ? [{ uni, app }] : [];
  });
  const unis = pairs.map((p) => p.uni);
  const picked = new Set(pairs.map((p) => p.uni.id));
  const band = state.band;
  const opened = pairs.find((p) => p.uni.id === openId) ?? null;
  /* In the split view something is always open — the first row until the
     student picks another — so the checklist is on screen from the start. */
  const selected = split ? (opened ?? pairs[0] ?? null) : null;

  const openUni = (id: string) => {
    setOpenId(id);
    /* The timeline has no room for the panel; opening from it goes to the list. */
    if (split) setTab("list");
  };

  const mentorReplies = state.messages.filter((m) => m.from === "mentor").length;
  const unread = mentorOpen ? 0 : Math.max(0, mentorReplies - (seen ?? mentorReplies));

  const setMentor = (open: boolean) => {
    setMentorOpen(open);
    setSeen(mentorReplies);
  };

  const openMentor = (uniId = "general", topic?: string) => {
    setThread(uniId);
    setAbout(topic ?? null);
    /* The sheet would stack under the mentor; the split panel can stay. */
    if (!split) setOpenId(null);
    setMentor(true);
  };

  /* `?mentor=<id>` — the "Ask a mentor" door on a university in the
     Universities list. A pick already on the board opens its own thread; any
     other university opens the general thread with its name as the topic.
     Read once after hydration (the picks live in localStorage), then taken
     off the URL so a reload does not reopen the sheet. */
  const mentorParamRead = useRef(false);
  useEffect(() => {
    if (!hydrated || mentorParamRead.current) return;
    mentorParamRead.current = true;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("mentor");
    if (!id) return;
    url.searchParams.delete("mentor");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    const uni = byId.get(id);
    if (picked.has(id)) openMentor(id);
    else if (uni) openMentor("general", uni.name);
    else openMentor();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on hydration
  }, [hydrated]);

  const removeWithUndo = (id: string) => {
    const name = byId.get(id)?.name ?? "University";
    const removed = remove(id);
    setOpenId(null);
    if (!removed) return;
    if (undo) window.clearTimeout(undo.timer);
    const timer = window.setTimeout(() => setUndo(null), 6000);
    setUndo({ removed, name, timer });
  };

  const full = pairs.length >= MAX_APPLICATIONS;

  /* The painted banner carries the title, the actions and the ten slots;
     the summary card below is pulled up over its bottom edge. */
  const header = (
    <PaintedHero
      src="/admission/applications-hero"
      title="My Applications"
      className="h-[260px] sm:h-[272px]"
      contentClassName="justify-end pb-[84px] sm:justify-center sm:pb-16"
      actions={
        <>
          <button
            type="button"
            onClick={() => setSharing(true)}
            aria-label="Share my list"
            className={cn(
              "hidden h-[38px] w-[38px] items-center justify-center rounded-full bg-white/20 text-white ring-1 ring-inset ring-white/35 backdrop-blur-sm transition-colors hover:bg-white/30 sm:flex",
              FOCUS_RING,
            )}
          >
            <ShareNetwork weight="bold" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openMentor(thread)}
            className="btn-ghost btn-ghost-sm relative inline-flex items-center gap-2 px-3.5 text-sm font-bold"
          >
            <ChatCircleDots weight="bold" className="h-4 w-4" />
            <span className="hidden sm:inline">Mentor</span>
            {unread > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-coral px-1 text-[10.5px] font-bold text-white ring-2 ring-white">
                {unread}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setAdding(true)}
            disabled={full}
            className="btn-solid btn-solid-sm inline-flex items-center gap-1.5 px-3.5 text-sm font-bold"
          >
            <Plus weight="bold" className="h-4 w-4" />
            Add
          </button>
        </>
      }
    >
      <p className="mt-1.5 text-[14px] leading-snug text-white/90 sm:text-[15px]">
        Every deadline and every step, in one place.
      </p>
      {/* The ten slots, the onboarding's opening picture carried onto the board. */}
      <div className="mt-4 flex items-center gap-3">
        <div className="flex gap-1" aria-hidden>
          {Array.from({ length: MAX_APPLICATIONS }, (_, i) => (
            <span
              key={i}
              className={cn(
                "h-5 w-1.5 rounded-full duration-500 animate-in fade-in slide-in-from-bottom-1 fill-mode-both motion-reduce:animate-none",
                i < pairs.length ? "bg-white" : "bg-white/30",
              )}
              style={{ animationDelay: `${300 + i * 40}ms` }}
            />
          ))}
        </div>
        <span className="text-[12.5px] font-semibold tabular-nums text-white/90">
          {pairs.length} of {MAX_APPLICATIONS} picked
        </span>
      </div>
    </PaintedHero>
  );

  const dialogs = (
    <>
      <AddUniversityDialog
        open={adding}
        onOpenChange={setAdding}
        rows={rows}
        picked={picked}
        band={band}
        today={today}
        onAdd={add}
      />
      <ShareDialog open={sharing} onOpenChange={setSharing} unis={unis} band={band} />
      <UniversityDrawer
        careers={careers}
        uni={split ? null : (opened?.uni ?? null)}
        app={split ? null : (opened?.app ?? null)}
        band={band}
        today={today}
        onClose={() => setOpenId(null)}
        onTask={(key) => opened && setTask(opened.uni.id, key)}
        onRemove={() => opened && removeWithUndo(opened.uni.id)}
        onAsk={(topic) => opened && openMentor(opened.uni.id, topic)}
      />
      <MentorSheet
        open={mentorOpen}
        onOpenChange={setMentor}
        unis={unis}
        messages={state.messages}
        thread={picked.has(thread) ? thread : "general"}
        onThread={setThread}
        about={about}
        onClearAbout={() => setAbout(null)}
        onPost={postMessage}
      />
      {undo && (
        <div
          role="status"
          className="pane pane-overlay fixed bottom-24 left-1/2 z-[120] flex -translate-x-1/2 items-center gap-4 rounded-2xl bg-card py-2.5 pl-4 pr-2.5 duration-200 animate-in fade-in slide-in-from-bottom-2 min-[901px]:bottom-8"
        >
          <span className="max-w-[220px] truncate text-[13px] text-foreground sm:max-w-[320px]">
            Removed <span className="font-semibold">{undo.name}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              window.clearTimeout(undo.timer);
              restore(undo.removed);
              setUndo(null);
            }}
            className={cn("link-logo rounded-lg px-2.5 py-1.5 text-[13px] font-bold hover:bg-brand-surface", FOCUS_RING)}
          >
            Undo
          </button>
        </div>
      )}
    </>
  );

  /* Hold the skeleton while a signed-in student's list may still arrive from
     their account — never the onboarding, which would flash at someone with
     ten universities on another device. A list already on screen stays. */
  if (!hydrated || (syncing && pairs.length === 0)) {
    return <ApplicationsSkeleton />;
  }

  if (pairs.length === 0) {
    /* No page header here: the onboarding is the whole screen. */
    return (
      <>
        <Onboarding
          rows={rows}
          saved={saved.filter((id) => byId.has(id) && byId.get(id)!.deadline >= today)}
          band={band}
          today={today}
          onBand={setBand}
          onAdd={add}
          onBrowse={() => setAdding(true)}
        />
        {dialogs}
      </>
    );
  }


  const tabs = [
    { key: "list", label: "Shortlist", icon: ListChecks, badge: <TabCount n={pairs.length} active={tab === "list"} /> },
    { key: "timeline", label: "Timeline", icon: CalendarBlank },
    { key: "letter", label: "Motivation letter", icon: PencilSimpleLine },
  ];

  return (
    <div className="space-y-6">
      {header}
      {sample && (
        <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-900 ring-1 ring-inset ring-amber-200">
          Sample data: university figures on this page are placeholders until the researched list is loaded.
        </p>
      )}

      <div className="relative z-10 mx-3 -mt-[88px] sm:mx-6">
        <SummaryCard
          pairs={pairs}
          band={band}
          today={today}
          onBand={setBand}
          onOpen={openUni}
          className="[--pane-elev:0_20px_40px_-24px_rgba(26,26,46,0.45)] duration-500 animate-in fade-in slide-in-from-bottom-3 fill-mode-both delay-200 motion-reduce:animate-none"
        />
      </div>

      <SegmentedTabs
        items={tabs}
        active={tab}
        onSelect={(k) => setTab(k as Tab)}
        className="w-full flex-nowrap sm:w-fit [&>*]:flex-1 [&>*]:justify-center [&>*]:px-2 sm:[&>*]:flex-none sm:[&>*]:px-4"
      />

      <div key={tab} className="duration-300 animate-in fade-in slide-in-from-bottom-1">
        {tab === "list" && (
          /* One surface, two halves: `overflow-clip` rounds the corners
             without becoming a scroll box, so the panel can still stick. */
          <div
            className={cn(
              selected && "pane grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-start overflow-clip rounded-2xl bg-card",
            )}
          >
            <ShortlistView
              pairs={pairs}
              band={band}
              today={today}
              compact={selected !== null}
              selectedId={selected?.uni.id ?? null}
              onOpen={openUni}
              onMove={move}
              onMoveTo={moveTo}
              onAdd={() => setAdding(true)}
            />
            {selected && (
              <UniversityPanel
                careers={careers}
                uni={selected.uni}
                app={selected.app}
                band={band}
                today={today}
                onTask={(key) => setTask(selected.uni.id, key)}
                onRemove={() => removeWithUndo(selected.uni.id)}
                onAsk={(topic) => openMentor(selected.uni.id, topic)}
                className="sticky top-0 max-h-[100dvh] self-stretch border-l border-border/60"
              />
            )}
          </div>
        )}
        {tab === "timeline" && (
          <TimelineView pairs={pairs} today={today} onOpen={openUni} onTask={setTask} />
        )}
        {tab === "letter" && <LetterTab pairs={pairs} />}
      </div>

      {dialogs}
    </div>
  );
}

function TabCount({ n, active }: { n: number; active: boolean }) {
  return (
    <span
      className={cn(
        "rounded-full px-1.5 text-[11px] font-semibold leading-[18px] tabular-nums",
        active ? "bg-brand-surface text-[#357F03]" : "bg-secondary text-muted-foreground",
      )}
    >
      {n}
    </span>
  );
}

/* ── Empty state ────────────────────────────────────────────────────────── */

/**
 * The first visit is an onboarding, not an empty board: three centred steps —
 * what the page does, the student's band, their first picks — and the board
 * appears the moment the first university lands on the list.
 *
 * The band comes before the picks because every suggestion and every tier
 * depends on it; a student with no score yet can skip it and choose from the
 * soonest deadlines instead. Saved universities are offered pre-ticked, so a
 * student who bookmarked five on `/admission/universities` confirms rather than
 * repeats them.
 */
type Step = "welcome" | "band" | "pick";
const STEPS: Step[] = ["welcome", "band", "pick"];

function Onboarding({
  rows,
  saved,
  band,
  today,
  onBand,
  onAdd,
  onBrowse,
}: {
  rows: readonly UniRow[];
  saved: string[];
  band: number | null;
  today: string;
  onBand: (b: number | null) => void;
  onAdd: (id: string) => void;
  onBrowse: () => void;
}) {
  const [step, setStep] = useState<Step>("welcome");
  const [chosen, setChosen] = useState<string[]>(() => saved.slice(0, MAX_APPLICATIONS));

  const byId = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const suggestions = useMemo(() => {
    const seen = new Set<string>();
    /* A month out at least: a deadline next week is not a first pick anyone
       can act on. One per country so the first pick is a real choice. */
    const earliest = addDays(today, 30);
    const open = rows
      .filter((u) => u.deadline >= earliest && (band === null || clearsBand(u, band)))
      .sort((a, b) => a.deadline.localeCompare(b.deadline))
      .filter((u) => (seen.has(u.country) ? false : (seen.add(u.country), true)))
      .slice(0, 6);
    const savedRows = saved.flatMap((id) => byId.get(id) ?? []);
    return [...savedRows, ...open.filter((u) => !saved.includes(u.id))];
  }, [rows, band, today, saved, byId]);

  const toggle = (id: string) =>
    setChosen((c) =>
      c.includes(id) ? c.filter((x) => x !== id) : c.length >= MAX_APPLICATIONS ? c : [...c, id],
    );

  const at = STEPS.indexOf(step);

  return (
    <section className="flex min-h-[calc(100dvh-140px)] flex-col items-center justify-center py-10">
      <div className="w-full max-w-md">
        {/* Progress: three short bars, the current one filled. */}
        <div className="mx-auto mb-10 flex w-fit gap-1.5" aria-label={`Step ${at + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <span
              key={s}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300",
                i === at ? "w-8 bg-brand-primary" : i < at ? "w-4 bg-brand-primary/40" : "w-4 bg-foreground/10",
              )}
            />
          ))}
        </div>

        <div key={step} className="text-center duration-300 animate-in fade-in slide-in-from-bottom-2">
          {step === "welcome" && (
            <>
              <div className="mx-auto flex w-fit gap-1.5" aria-hidden>
                {Array.from({ length: MAX_APPLICATIONS }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "h-9 w-2.5 rounded-full duration-500 animate-in fade-in slide-in-from-bottom-2 fill-mode-both",
                      i < 3 ? "bg-brand-primary" : "bg-foreground/10",
                    )}
                    style={{ animationDelay: `${i * 40}ms` }}
                  />
                ))}
              </div>
              <h2 className="mt-7 text-[26px] font-semibold leading-tight tracking-tight text-foreground">
                Plan your university applications
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-muted-foreground">
                Choose up to {MAX_APPLICATIONS} universities. We&apos;ll keep every deadline and step in one place.
              </p>

              <ul className="mx-auto mt-8 max-w-xs space-y-3.5 text-left">
                {[
                  { icon: CalendarBlank, text: "Every deadline on one timeline" },
                  { icon: ListChecks, text: "A checklist for each university" },
                  { icon: ChatCircleDots, text: "A mentor to ask along the way" },
                ].map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-3 text-[14px] text-foreground">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-surface text-[#357F03]">
                      <Icon weight="bold" className="h-4 w-4" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => setStep(band === null ? "band" : "pick")}
                className="btn-solid mt-10 inline-flex items-center gap-2 px-8 text-sm font-bold"
              >
                Get started <ArrowRight weight="bold" className="h-4 w-4" />
              </button>
            </>
          )}

          {step === "band" && (
            <>
              <h2 className="text-[26px] font-semibold leading-tight tracking-tight text-foreground">
                What&apos;s your IELTS score?
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-muted-foreground">
                We&apos;ll show the universities it already opens.
              </p>
              <BandChoices
                onBand={(b) => {
                  onBand(b);
                  setStep("pick");
                }}
                className="mx-auto mt-8 grid max-w-xs grid-cols-4 [&>*]:h-11 [&>*]:text-[15px]"
              />
              <div className="mt-8 flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep("pick")}
                  className={cn("rounded text-[13px] font-semibold text-muted-foreground hover:text-foreground", FOCUS_RING)}
                >
                  I don&apos;t have a score yet
                </button>
                <Link href="/tests" className="link-logo inline-flex items-center gap-1.5 text-[13px] font-semibold hover:underline">
                  Take a practice test <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </>
          )}

          {step === "pick" && (
            <>
              <h2 className="text-[26px] font-semibold leading-tight tracking-tight text-foreground">
                Pick your first universities
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-muted-foreground">
                {band === null ? (
                  "Soonest deadlines first. You can add more any time."
                ) : (
                  <>
                    Open to you at <span className="font-semibold tabular-nums text-foreground">{formatBand(band)}</span>
                    {" · "}
                    <button
                      type="button"
                      onClick={() => setStep("band")}
                      className={cn("link-logo rounded font-semibold hover:underline", FOCUS_RING)}
                    >
                      Change
                    </button>
                  </>
                )}
              </p>

              <ul className="mt-7 space-y-2 text-left">
                {suggestions.map((u, i) => {
                  const on = chosen.includes(u.id);
                  return (
                    <li
                      key={u.id}
                      className="duration-300 animate-in fade-in slide-in-from-bottom-1 fill-mode-both"
                      style={{ animationDelay: `${i * 40}ms` }}
                    >
                      <button
                        type="button"
                        onClick={() => toggle(u.id)}
                        aria-pressed={on}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-2xl bg-card px-4 py-3 text-left ring-1 ring-inset transition-colors",
                          on ? "ring-brand-primary/60" : "ring-black/[0.07] hover:ring-black/[0.16]",
                          FOCUS_RING,
                        )}
                      >
                        <FlagChip code={u.country} className="h-[18px] w-[27px] flex-none rounded-[3px]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-semibold tracking-tight text-foreground">
                            {u.name}
                          </span>
                          <span className="block truncate text-[12.5px] tabular-nums text-muted-foreground">
                            {COUNTRY_META[u.country].name} · {entryLabel(u)} · due{" "}
                            {formatDeadline(u.deadline)}
                            {u.deadlineExpected && " (expected)"}
                          </span>
                        </span>
                        <StatusMark status={on ? "done" : "todo"} />
                      </button>
                    </li>
                  );
                })}
              </ul>

              <button
                type="button"
                onClick={onBrowse}
                className={cn("link-logo mt-4 inline-flex items-center gap-1.5 rounded text-[13px] font-semibold hover:underline", FOCUS_RING)}
              >
                <MagnifyingGlass weight="bold" className="h-3.5 w-3.5" /> Search all universities
              </button>

              <div className="mt-8 flex flex-col items-center gap-3">
                <button
                  type="button"
                  disabled={chosen.length === 0}
                  onClick={() => chosen.forEach(onAdd)}
                  className="btn-solid inline-flex min-w-[240px] items-center justify-center gap-2 px-8 text-sm font-bold"
                >
                  {chosen.length === 0
                    ? "Pick at least one"
                    : `Add ${chosen.length} ${chosen.length === 1 ? "university" : "universities"}`}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(band === null ? "band" : "welcome")}
                  className={cn("rounded text-[13px] font-semibold text-muted-foreground hover:text-foreground", FOCUS_RING)}
                >
                  Back
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
