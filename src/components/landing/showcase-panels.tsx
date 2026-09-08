"use client";

import React from "react";

/**
 * The five product panels inside `Showcase`.
 *
 * ── Why these are not the feature-row tiles ────────────────────────────────
 * `tiles.tsx` (deleted with the feature rows — see the inventory comment in
 * `ImoraLanding.tsx`) was drawn for a 416px card in a scrolled row, where the
 * reader is close to it and reading one thing at a time. The Showcase panel is
 * a different canvas: half of a 1168px block, seen at a glance, competing with
 * a 2.4rem heading and a 300px mascot. A tile designed for the first reads as a
 * thumbnail in the second — lots of 10px labels, nothing to catch the eye.
 *
 * So each panel here follows the shape the reference uses: **one number big
 * enough to read from across the room, then one simple row or list underneath,
 * and nothing else.** Everything that was a caption in the tile is either
 * promoted to the headline stat or cut.
 *
 * This does mean two depictions of the same feature exist while the feature
 * rows are still on the page. That is temporary by intent — the rows are queued
 * for retirement now that the Showcase carries the same five capabilities — and
 * the duplication is deliberate rather than accidental: shrinking these to row
 * scale, or blowing the tiles up to panel scale, would make both worse.
 *
 * ── Numbers ────────────────────────────────────────────────────────────────
 * Every figure is a plausible single account, not a claim about the product's
 * scale — the scale claims live in the copy beside the panel, where
 * `landing-facts.test.ts` can pin them to the data. A band of 7.0 with Lexical
 * Resource at 6.0 is the shape a real report usually has: one criterion
 * dragging, the rest clustered.
 */

/* ── Shared frame ──────────────────────────────────────────────────────────
   One white surface, one header line, one body. Fixed min height so the five
   panels do not resize the tinted block as the reader tabs across them —
   a panel that jumps 40px on every click reads as a page reflowing. */
function Panel({
  label,
  aside,
  children,
}: {
  label: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-[30rem] rounded-2xl bg-white p-6 shadow-[0_2px_4px_rgba(12,23,17,0.04),0_28px_60px_-28px_rgba(12,23,17,0.45)] sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-neutral-400">
          {label}
        </span>
        {aside}
      </div>
      <div className="mt-5 min-h-[248px]">{children}</div>
    </div>
  );
}

/** The one oversized figure each panel is built around. */
function BigStat({
  value,
  caption,
  tone = "#0c1711",
}: {
  value: string;
  caption: string;
  tone?: string;
}) {
  return (
    <div className="flex items-baseline gap-3">
      <span
        className="text-[52px] font-bold leading-none tracking-[-0.04em] tabular-nums"
        style={{ color: tone }}
      >
        {value}
      </span>
      <span className="text-[14px] font-medium text-neutral-500">{caption}</span>
    </div>
  );
}

function Flame({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
      <path
        d="M13.5 2c.3 3.2-1.4 4.6-2.9 6C9 9.5 7.5 11 7.5 14a6.5 6.5 0 0 0 13 0c0-3.4-2-5.3-3.4-7.2-.4 1-1.1 1.8-2 2.3.4-2.9-.6-5.6-1.6-7.1Z"
        fill={on ? "url(#sc-flame)" : "#e3e6e4"}
      />
      <defs>
        <linearGradient id="sc-flame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb020" />
          <stop offset="1" stopColor="#f6631e" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/* ── 1. Marking ────────────────────────────────────────────────────────────
   The overall band is the headline; the four criteria explain it. The one
   criterion below target is the only coloured bar, because the gap is the
   information — a report where everything is green says nothing to work on. */
const CRITERIA = [
  { name: "Task Response", band: 7.5 },
  { name: "Coherence & Cohesion", band: 7.0 },
  { name: "Lexical Resource", band: 6.0, short: true },
  { name: "Grammatical Range", band: 7.5 },
];

export function MarkingPanel() {
  return (
    <Panel
      label="Writing Task 2"
      aside={
        <span className="rounded-full bg-[#eef4ef] px-2.5 py-1 text-[11px] font-bold text-[var(--green-deep)]">
          Marked in 40s
        </span>
      }
    >
      <BigStat value="7.0" caption="Overall band" />

      <div className="mt-6 flex flex-col gap-3">
        {CRITERIA.map((c) => (
          <div key={c.name} className="flex items-center gap-3">
            <span
              className={`w-[150px] shrink-0 text-[13px] ${
                c.short ? "font-semibold text-neutral-900" : "font-medium text-neutral-500"
              }`}
            >
              {c.name}
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
              <span
                className="block h-full rounded-full"
                /* Bands run 4–9 in practice; a 0–9 track would squash every
                   real difference into the top third of the bar. */
                style={{
                  width: `${((c.band - 4) / 5) * 100}%`,
                  background: c.short ? "#e8a33d" : "var(--green)",
                }}
              />
            </span>
            <span
              className={`w-[30px] shrink-0 text-right text-[13.5px] font-bold tabular-nums ${
                c.short ? "text-[#b9761f]" : "text-neutral-800"
              }`}
            >
              {c.band.toFixed(1)}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-xl bg-neutral-50 p-4">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-neutral-400">
          Costing you · Lexical Resource
        </p>
        <p className="mt-2 text-[14px] leading-snug">
          <span className="text-neutral-400 line-through">a very big problem</span>
          <span className="mx-2 text-neutral-300">→</span>
          <span className="font-semibold text-[var(--green-deep)]">a pressing concern</span>
        </p>
      </div>
    </Panel>
  );
}

/* ── 2. Reading ────────────────────────────────────────────────────────────
   The whole loop in one frame: the sentence that decides it, the claim, the
   answer chosen. The evidence is shown *above* the claim because that is the
   order the skill is performed in — find the line, then judge it. */
export function ReadingPanel() {
  return (
    <Panel
      label="Passage 2 · Question 14"
      aside={
        <span className="text-[11px] font-semibold text-neutral-400">True / False / Not Given</span>
      }
    >
      <p className="reading-serif text-[15px] leading-[1.75] text-neutral-400">
        The technique was abandoned commercially after the 1970s,{" "}
        <mark className="rounded bg-[#d9f2e3] px-1 text-neutral-900 decoration-clone">
          though a handful of workshops kept it alive
        </mark>{" "}
        into the present day.
      </p>

      <p className="mt-6 text-[10.5px] font-bold uppercase tracking-[0.12em] text-neutral-400">
        The claim
      </p>
      <p className="mt-2 text-[15px] font-medium leading-snug text-neutral-900">
        The technique disappeared completely after 1970.
      </p>

      <div className="mt-5 flex gap-2">
        {["True", "False", "Not Given"].map((opt) => {
          const picked = opt === "False";
          return (
            <span
              key={opt}
              className={`rounded-full px-4 py-2 text-[13px] font-semibold ${
                picked
                  ? "bg-[var(--green)] text-white shadow-[0_6px_16px_-6px_var(--brand-glow)]"
                  : "bg-neutral-100 text-neutral-500"
              }`}
            >
              {opt}
            </span>
          );
        })}
      </div>

      <p className="mt-5 text-[13px] leading-snug text-neutral-500">
        <span className="font-semibold text-neutral-800">Why:</span> the passage says some
        workshops continued — so &ldquo;completely&rdquo; is contradicted, not missing.
      </p>
    </Panel>
  );
}

/* ── 3. Listening ──────────────────────────────────────────────────────────
   Karaoke transcript: the word carrying the answer is lit as it is spoken, and
   the answer box below is mid-typing. The played/unplayed split in the
   transcript is what makes it read as running audio rather than a screenshot. */
const BARS = [
  9, 14, 22, 30, 26, 34, 41, 33, 25, 38, 44, 36, 28, 20, 31, 24, 16, 22, 14, 10, 15, 11, 8, 12, 7,
];

export function ListeningPanel() {
  const played = 11;
  return (
    <Panel
      label="Section 2 · Question 3"
      aside={<span className="text-[11px] font-semibold tabular-nums text-neutral-400">0:38 / 3:12</span>}
    >
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--green)] shadow-[0_8px_20px_-6px_var(--brand-glow)]">
          <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" aria-hidden>
            <path d="M8 5.5v13l11-6.5Z" fill="#fff" />
          </svg>
        </span>
        <span className="flex h-12 flex-1 items-center gap-[3px]">
          {BARS.map((b, n) => (
            <span
              key={n}
              className="w-full rounded-full"
              style={{
                height: `${Math.max(12, (b / 44) * 100)}%`,
                background: n <= played ? "var(--green)" : "#dfe4e0",
              }}
            />
          ))}
        </span>
      </div>

      <p className="mt-7 text-[15px] leading-[1.7]">
        <span className="text-neutral-900">The guided tour sets off from the </span>
        <mark className="rounded bg-[#d9f2e3] px-1 font-semibold text-neutral-900 decoration-clone">
          north
        </mark>
        <span className="text-neutral-300"> entrance at half past nine.</span>
      </p>

      <div className="mt-7 rounded-xl bg-neutral-50 p-4">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-neutral-400">
          Question 3
        </p>
        <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-2 text-[15px] text-neutral-900">
          Tour departs from the
          <span className="inline-flex min-w-[86px] items-center rounded-md border-2 border-[var(--green)] bg-white px-2.5 py-1 text-[14px] font-semibold">
            north
            <span className="ml-px inline-block h-[15px] w-px bg-neutral-900" />
          </span>
          entrance.
        </p>
      </div>
    </Panel>
  );
}

/* ── 4. Study plan ─────────────────────────────────────────────────────────
   Today's route, and the line that matters most is the last one: the plan
   changed because a day was missed. Without that, this is a to-do list; with
   it, it is a plan that responds. */
const ROUTE = [
  { task: "Listening · Section 2 drill", min: "15m", done: true },
  { task: "Reading · True / False / Not Given", min: "20m", done: true },
  { task: "Writing Task 2 — full essay", min: "40m", done: false, now: true },
  { task: "Vocabulary review", min: "10m", done: false },
];

export function PlanPanel() {
  return (
    <Panel
      label="Today · Tuesday"
      aside={
        <span className="text-[11px] font-bold tabular-nums text-[var(--green-deep)]">
          2 of 4 done
        </span>
      }
    >
      <BigStat value="85" caption="minutes planned today" />

      <div className="mt-6 flex flex-col gap-1">
        {ROUTE.map((r) => (
          <div
            key={r.task}
            className={`flex items-center gap-3 rounded-lg px-3 py-3 ${
              r.now ? "bg-[#eef4ef]" : ""
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                r.done ? "bg-[var(--green)]" : "border-2 border-neutral-200"
              }`}
            >
              {r.done && (
                <svg viewBox="0 0 24 24" className="h-3 w-3" aria-hidden>
                  <path
                    d="M5 12.5l4.5 4.5L19 7.5"
                    stroke="#fff"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </svg>
              )}
            </span>
            <span
              className={`flex-1 text-[14px] ${
                r.done
                  ? "text-neutral-400 line-through"
                  : r.now
                    ? "font-semibold text-neutral-900"
                    : "text-neutral-700"
              }`}
            >
              {r.task}
            </span>
            <span className="shrink-0 text-[12.5px] font-medium tabular-nums text-neutral-400">
              {r.min}
            </span>
          </div>
        ))}
      </div>

      <p className="mt-5 border-t border-neutral-100 pt-4 text-[13px] leading-snug text-neutral-500">
        Re-planned this morning — you missed Monday, so Writing moved up.
      </p>
    </Panel>
  );
}

/* ── 5. Streak ─────────────────────────────────────────────────────────────
   The reference's shape exactly: the count, huge, then the seven days as
   filled or empty. Two days still grey is the point — a full week of lit
   flames would be a trophy, and this is meant to read as a week in progress. */
const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const DONE = 5;

export function StreakPanel() {
  return (
    <Panel
      label="This week"
      aside={
        <span className="rounded-full bg-[#eef4ef] px-2.5 py-1 text-[11px] font-bold text-[var(--green-deep)]">
          Level 5
        </span>
      }
    >
      <div className="flex items-center gap-3">
        <Flame on />
        <BigStat value="12" caption="day streak" tone="#f6631e" />
      </div>

      <div className="mt-7 flex justify-between gap-2">
        {WEEK.map((d, n) => (
          <span key={n} className="flex flex-1 flex-col items-center gap-2">
            <Flame on={n < DONE} />
            <span
              className={`text-[12px] ${
                n < DONE ? "font-bold text-neutral-700" : "font-medium text-neutral-300"
              }`}
            >
              {d}
            </span>
          </span>
        ))}
      </div>

      <div className="mt-7 flex items-center justify-between rounded-xl bg-neutral-50 px-4 py-4">
        <span className="text-[13.5px] text-neutral-500">
          <span className="font-bold text-neutral-900">+50 XP</span> today
        </span>
        <span className="text-[13.5px] text-neutral-500">
          <span className="font-bold text-neutral-900">1,240</span> all time
        </span>
      </div>

      <p className="mt-5 text-[13px] leading-snug text-neutral-500">
        Two days left this week. Miss one and the streak resets — that is the whole mechanic.
      </p>
    </Panel>
  );
}
