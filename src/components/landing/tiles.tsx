/* Product tiles for the landing page.

   Each tile is a frozen frame of a real interaction in the app — not an
   illustration. Structure follows the same three layers every time:

     tray (pale tint pulled from the hero panorama)
       └ card (white, the app surface)
           └ the moment (real UI, cropped tight) + a cursor on the next move

   Tints rotate per tile so the page reads as one system: sage lawn, sky,
   warm path. `--green` is the only saturated colour inside a card. */

const TRAY_TINT = {
  sage: "bg-[#eef4ef]",
  sky: "bg-[#edf2f8]",
  sand: "bg-[#f7f3ea]",
} as const;

export function Tray({
  tint = "sage",
  children,
}: {
  tint?: keyof typeof TRAY_TINT;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex min-h-[25rem] items-center justify-center rounded-2xl p-6 sm:p-10 ${TRAY_TINT[tint]}`}
    >
      <div className="w-full max-w-[26rem] rounded-xl border border-neutral-200/70 bg-white p-5 shadow-[0_1px_2px_rgba(12,23,17,0.04),0_8px_24px_-12px_rgba(12,23,17,0.12)] sm:p-6">
        {children}
      </div>
    </div>
  );
}

/* Same pointer in every tile — it's what makes the frame read as "you did
   this", the way Brilliant's does. */
function Cursor({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 28"
      className={`pointer-events-none absolute h-7 w-6 drop-shadow-[0_2px_4px_rgba(12,23,17,0.25)] ${className ?? ""}`}
      aria-hidden
    >
      <path
        d="M3 2.5 L3 22.5 L8.4 17.3 L11.6 24.6 L15.4 23 L12.2 15.9 L19.4 15.6 Z"
        fill="#0c1711"
        stroke="#fff"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ── Tile 1 — Reading: the True / False / Not Given decision ───────────────
   Shows the whole loop in one frame: evidence sentence highlighted in the
   passage, the claim below it, the answer being chosen. */
export function ReadingDecisionTile() {
  return (
    <Tray tint="sage">
      {/* passage excerpt */}
      <div className="reading-serif text-[13.5px] leading-[1.75] text-neutral-400">
        <p>
          Foraging bees orient themselves using sunlight together with polarised
          light patterns across the sky.{" "}
          <mark className="rounded bg-[#d9f2e3] px-0.5 text-neutral-900 decoration-clone">
            When heavy cloud obscures the sun, workers navigate instead by
            landmarks memorised on earlier flights.
          </mark>{" "}
          Over one season the Würzburg team tracked three hundred marked
          individuals.
        </p>
      </div>

      <div className="mt-5 border-t border-neutral-100 pt-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          Question 7
        </p>
        <p className="mt-1.5 text-[14.5px] font-medium leading-snug text-neutral-900">
          Bees can still find their way on overcast days.
        </p>

        <div className="relative mt-4 flex flex-wrap gap-2">
          <span className="relative rounded-full bg-[var(--green-tint)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--green-deep)] ring-2 ring-[var(--green)]">
            True
            <Cursor className="-bottom-5 left-8" />
          </span>
          <span className="rounded-full border border-neutral-200 px-3.5 py-1.5 text-[12.5px] font-medium text-neutral-500">
            False
          </span>
          <span className="rounded-full border border-neutral-200 px-3.5 py-1.5 text-[12.5px] font-medium text-neutral-500">
            Not given
          </span>
        </div>
      </div>
    </Tray>
  );
}

/* ── Tile 2 — Listening: karaoke transcript + the gap being filled ─────────
   The played-through part of the waveform and the spoken-so-far words share
   one playhead, so the frame reads as a single moment in the audio: the
   answer word is being said right now, and it's going into the gap. */

// Fixed heights — a real envelope, and stable across server/client renders.
const WAVE = [
  3, 5, 4, 7, 9, 6, 11, 8, 13, 10, 15, 12, 9, 14, 17, 12, 8, 11, 6, 9,
  13, 16, 11, 7, 10, 5, 8, 12, 15, 9, 6, 10, 7, 4, 8, 5, 9, 6, 4, 3,
];
const PLAYED = 22; // playhead index — also where the karaoke line stops

const LINE = [
  { w: "The", spoken: true },
  { w: "guided", spoken: true },
  { w: "tour", spoken: true },
  { w: "sets", spoken: true },
  { w: "off", spoken: true },
  { w: "from", spoken: true },
  { w: "the", spoken: true },
  { w: "north", now: true },
  { w: "entrance", spoken: false },
  { w: "at", spoken: false },
  { w: "half", spoken: false },
  { w: "past", spoken: false },
  { w: "nine.", spoken: false },
];

export function ListeningKaraokeTile() {
  return (
    <Tray tint="sky">
      {/* transport */}
      <div className="flex items-center gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--green)]"
          aria-hidden
        >
          <svg viewBox="0 0 24 24" className="ml-0.5 h-3.5 w-3.5 fill-white">
            <path d="M6 3.5 L20 12 L6 20.5 Z" />
          </svg>
        </span>
        <span className="flex h-9 flex-1 items-end gap-[3px]" aria-hidden>
          {WAVE.map((h, i) => (
            <span
              key={i}
              style={{ height: `${h * 2}px` }}
              className={`w-[3px] shrink-0 rounded-full ${
                i < PLAYED ? "bg-[var(--green)]" : "bg-neutral-200"
              }`}
            />
          ))}
        </span>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-neutral-400">
          0:38
        </span>
      </div>

      {/* karaoke line — lit word by word as it plays */}
      <p className="mt-5 text-[14.5px] leading-[1.9]">
        {LINE.map((t, i) => (
          <span
            key={i}
            className={
              t.now
                ? "rounded bg-[var(--green-tint)] px-1 py-0.5 font-semibold text-[var(--green-deep)]"
                : t.spoken
                  ? "text-neutral-900"
                  : "text-neutral-300"
            }
          >
            {t.w}{" "}
          </span>
        ))}
      </p>

      {/* the gap taking the word that's being said */}
      <div className="mt-5 border-t border-neutral-100 pt-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
          Question 3
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-2 text-[14.5px] leading-snug text-neutral-900">
          Tour departs from the
          <span className="inline-flex min-w-[5.5rem] items-center rounded-md border-2 border-[var(--green)] bg-white px-2 py-1 text-[13.5px] font-semibold text-neutral-900">
            north
            <span className="ml-px h-[15px] w-[1.5px] animate-pulse bg-neutral-900" />
          </span>
          entrance.
        </p>
      </div>
    </Tray>
  );
}

/* ── Tile 3 — Study plan: the route re-cut around your weak skill ──────────
   The plan is the product, so the frame has to show it *deciding*: two tasks
   already cleared, and the next one carrying the reason it was chosen. */

function Check() {
  return (
    <span
      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--green)]"
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-2.5 w-2.5 stroke-white" fill="none" strokeWidth="3.5">
        <path d="M5 12.5 L10 17.5 L19 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function StudyPlannerTile() {
  return (
    <Tray tint="sand">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13.5px] font-semibold text-neutral-900">Today&rsquo;s route</p>
        <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-neutral-500">
          134 days to test day
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
          <span className="block h-full w-1/2 rounded-full bg-[var(--green)]" />
        </span>
        <span className="shrink-0 text-[10.5px] font-semibold tabular-nums text-neutral-400">
          2/4
        </span>
      </div>

      <ul className="mt-4 space-y-2">
        {[
          ["Reading · Matching Headings", "20m"],
          ["Vocabulary review", "10m"],
        ].map(([title, time]) => (
          <li key={title} className="flex items-center gap-2.5 px-0.5">
            <Check />
            <span className="flex-1 text-[13px] text-neutral-400 line-through decoration-neutral-300">
              {title}
            </span>
            <span className="text-[11px] tabular-nums text-neutral-300">{time}</span>
          </li>
        ))}

        {/* the live one — carries why it was picked */}
        <li className="relative rounded-lg bg-[var(--green-tint)] p-3 ring-2 ring-[var(--green)]">
          <div className="flex items-center gap-2.5">
            <span className="flex-1">
              <span className="block text-[13px] font-semibold text-neutral-900">
                Listening · Note Completion
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-[var(--green-deep)]">
                Your weakest — band 5.5 across 3 sessions
              </span>
            </span>
            <span className="relative shrink-0 rounded-full bg-[var(--green)] px-3 py-1 text-[11.5px] font-semibold text-white">
              Start
              <Cursor className="-bottom-5 left-6" />
            </span>
          </div>
        </li>

        <li className="flex items-center gap-2.5 px-0.5 pt-0.5">
          <span className="h-4 w-4 shrink-0 rounded-full border-[1.5px] border-neutral-200" aria-hidden />
          <span className="flex-1 text-[13px] text-neutral-400">Writing Task 2</span>
          <span className="text-[11px] tabular-nums text-neutral-300">40m</span>
        </li>
      </ul>
    </Tray>
  );
}

/* ── Tile 4 — Streak and XP: what the streak is actually made of ───────────
   Tick-boxes for a week said nothing an app-store screenshot couldn't: the
   streak number and a row of checks are the same claim twice. So the middle
   band is a real XP histogram — effort visibly varies day to day and the run
   holds anyway, which is the honest picture of a study habit — and the log
   underneath names actual IELTS sessions, so the card can only belong to
   this product.

   No cursor. The move already happened; the +XP chip on today's bar is the
   thing in motion. */

// Sun–Sat XP. Uneven on purpose — a flat week would look fabricated.
const XP_WEEK: { d: string; xp: number }[] = [
  { d: "S", xp: 60 },
  { d: "M", xp: 95 },
  { d: "T", xp: 40 },
  { d: "W", xp: 75 },
  { d: "T", xp: 110 },
  { d: "F", xp: 65 },
  { d: "S", xp: 50 }, // today, still climbing
];
const XP_MAX = 110;
const TODAY = XP_WEEK.length - 1;

const LOG = [
  { when: "Today", what: "Listening · Note Completion", xp: 50, live: true },
  { when: "Fri", what: "Reading · True/False/Not Given", xp: 65 },
  { when: "Thu", what: "Cambridge 18 · full mock", xp: 110 },
];

export function StreakTile() {
  return (
    <Tray tint="sage">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" className="h-9 w-9 shrink-0" aria-hidden>
            <path
              d="M13.5 2c.3 3.2-1.4 4.6-2.9 6C9 9.5 7.5 11 7.5 14a6.5 6.5 0 0 0 13 0c0-3.4-2-5.3-3.4-7.2-.4 1-1.1 1.8-2 2.3.4-2.9-.6-5.6-1.6-7.1Z"
              fill="url(#flame)"
            />
            <defs>
              <linearGradient id="flame" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffb020" />
                <stop offset="1" stopColor="#f6631e" />
              </linearGradient>
            </defs>
          </svg>
          <span>
            <span className="flex items-baseline gap-1.5">
              <span className="text-[27px] font-bold leading-none tracking-tight tabular-nums text-neutral-900">
                12
              </span>
              <span className="text-[13px] font-medium text-neutral-500">day streak</span>
            </span>
            <span className="mt-1 block text-[11px] text-neutral-400">
              47 drills · 3 mock tests
            </span>
          </span>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--green-tint)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--green-deep)]">
          Level 5
        </span>
      </div>

      {/* XP per day — the streak, shown as the work behind it */}
      <div className="relative mt-6 flex h-[72px] items-end gap-1.5">
        {XP_WEEK.map((day, i) => (
          <span key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            {i === TODAY && (
              <span className="mb-0.5 rotate-[-6deg] whitespace-nowrap rounded-full bg-[var(--green)] px-2 py-0.5 text-[10px] font-bold text-white shadow-[0_4px_12px_-2px_var(--brand-glow)]">
                +50
              </span>
            )}
            <span
              className="w-full rounded-[3px]"
              style={{
                height: `${(day.xp / XP_MAX) * 100}%`,
                background: i === TODAY ? "var(--green)" : "#a5e3c0",
              }}
            />
          </span>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5">
        {XP_WEEK.map((day, i) => (
          <span
            key={i}
            className={`flex-1 text-center text-[10px] ${
              i === TODAY ? "font-bold text-[var(--green-deep)]" : "font-medium text-neutral-400"
            }`}
          >
            {day.d}
          </span>
        ))}
      </div>

      {/* what those bars actually were */}
      <ul className="mt-5 space-y-2 border-t border-neutral-100 pt-4">
        {LOG.map((s) => (
          <li key={s.what} className="flex items-baseline gap-3">
            <span className="w-9 shrink-0 text-[10.5px] font-semibold uppercase tracking-wide text-neutral-400">
              {s.when}
            </span>
            <span
              className={`flex-1 truncate text-[12.5px] ${
                s.live ? "font-semibold text-neutral-900" : "text-neutral-500"
              }`}
            >
              {s.what}
            </span>
            <span
              className={`shrink-0 text-[11.5px] font-semibold tabular-nums ${
                s.live ? "text-[var(--green-deep)]" : "text-neutral-400"
              }`}
            >
              +{s.xp}
            </span>
          </li>
        ))}
      </ul>
    </Tray>
  );
}

/* ── Tile 5 — AI marking: the band, broken into its four reasons ───────────
   Two colours here, and only here: green for the criteria that are fine,
   amber for the one dragging the band down. The weak bar is the subject of
   the card, so it has to be findable without reading a word.

   The quoted rewrite at the bottom is the part no competitor can fake — it
   proves the marking read *this* essay, not a generic rubric. */

const AMBER = "#e39412";

const CRITERIA: { name: string; band: number; weak?: boolean }[] = [
  { name: "Task Response", band: 7.5 },
  { name: "Coherence & Cohesion", band: 7.0 },
  { name: "Lexical Resource", band: 6.0, weak: true },
  { name: "Grammatical Range", band: 7.5 },
];

export function AiMarkingTile() {
  return (
    <Tray tint="sand">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
            Writing Task 2
          </p>
          <p className="mt-1.5 text-[13px] font-medium text-neutral-500">
            Marked against the official descriptors
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span className="block text-[32px] font-bold leading-none tracking-tight tabular-nums text-neutral-900">
            7.0
          </span>
          <span className="mt-1.5 block text-[10.5px] font-medium text-neutral-400">
            Overall band
          </span>
        </div>
      </div>

      <ul className="mt-6 space-y-2.5">
        {CRITERIA.map((c) => (
          <li key={c.name} className="flex items-center gap-3">
            <span
              className={`w-[7.75rem] shrink-0 text-[11.5px] leading-tight ${
                c.weak ? "font-semibold text-neutral-900" : "text-neutral-500"
              }`}
            >
              {c.name}
            </span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${(c.band / 9) * 100}%`,
                  background: c.weak ? AMBER : "var(--green)",
                }}
              />
            </span>
            <span
              className="w-7 shrink-0 text-right text-[11.5px] font-semibold tabular-nums"
              style={{ color: c.weak ? AMBER : "#0c1711" }}
            >
              {c.band.toFixed(1)}
            </span>
          </li>
        ))}
      </ul>

      {/* the fix, quoted from the essay that was just submitted */}
      <div className="mt-5 rounded-lg bg-neutral-50 p-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
          Costing you lexical resource
        </p>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-relaxed">
          <span className="text-neutral-400 line-through decoration-neutral-300">
            a very big problem
          </span>
          <span className="text-neutral-300" aria-hidden>
            →
          </span>
          <span className="font-semibold text-[var(--green-deep)]">a pressing concern</span>
        </p>
      </div>
    </Tray>
  );
}
