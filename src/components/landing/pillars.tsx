"use client";

import React from "react";
import {
  Airplane,
  AirplaneTilt,
  Bank,
  Barbell,
  BookOpen,
  BookOpenText,
  Brain,
  Bridge,
  Briefcase,
  Buildings,
  Camera,
  ChalkboardTeacher,
  ChartBar,
  ChartLine,
  Code,
  Cube,
  Dna,
  Exam,
  FirstAidKit,
  GameController,
  Gavel,
  GlobeHemisphereWest,
  Headphones,
  Heartbeat,
  Megaphone,
  Microphone,
  Newspaper,
  PaintBrush,
  Palette,
  PencilLine,
  Robot,
  Scales,
  SolarPanel,
  Sparkle,
  Stethoscope,
  TrendUp,
} from "@phosphor-icons/react";
import { COUNTRIES, COUNTRY_META, type CountryCode } from "@/components/admission/country-flags";

/**
 * "You won't walk this road alone" — the five decisions the platform
 * carries, as one row of illustrated cards.
 *
 * ── Why this section exists ────────────────────────────────────────────────
 * A student here makes five decisions in sequence — what band, what to
 * study, which country, which university, which job — and the product has a
 * surface for each: /tests and /drills, the major map and quiz at /majors,
 * the country tracks under /admission, the cited list at
 * /admission/universities, and the field maps at /job. A visitor cannot
 * infer any of that from the feature grid further down; that one proves
 * individual capabilities and says nothing about scope. So this block sits
 * directly under the hero and answers the scope question once, in order,
 * before the grid starts proving individual claims.
 *
 * ── It was four cards, and the fourth decision was missing ─────────────────
 * "Choose the country" and "get into a university there" were one card:
 * *The country, and the way in*. The inventory comment in `ImoraLanding.tsx`
 * has said the spine is five decisions since launch — get the band, choose
 * the major, choose the country, get in, know the job — and the card that
 * carried two of them carried neither properly.
 *
 * What made the split worth doing now is that the fourth decision finally has
 * a corpus behind it. `content/admission/universities/index.json` was an
 * empty Coming Soon shell; it now holds 325 programme rows across 192
 * universities, and `uni-schema.mjs` refuses a band, fee, deadline or
 * scholarship cited anywhere but the university's own domain. (Its country
 * coverage is deliberately not written down here: it is a different universe
 * from the destination catalogue's, and any two-digit number beside the word
 * "countries" on a landing surface is read by `landing-facts.test.ts` as a
 * claim about that catalogue.)
 * That is 1,940 citations, and it is the one claim in this market that an
 * agency's spreadsheet and a rankings screenshot cannot make.
 *
 * ── One count per card, and the picture does the rest ─────────────────────
 * Every caption here used to run two or three lines and carry three or four
 * figures — 206 papers *and* 2,700+ drills *and* four criteria, on one card.
 * Five cards of that is a wall of text above a wall of text, and a reader
 * scanning a journey does not stop to parse a spec sheet.
 *
 * So the rule is now literal: **one sentence per card, carrying exactly one
 * count.** The title is a noun — the exam, the subject, the country, the
 * university, the job — and the sentence under it says what that step is
 * measured in. One count, because the count is the scope claim; one sentence,
 * because a title alone leaves the reader to guess what 85 majors are *for*,
 * and the pass that cut the captions to a bare figure proved it.
 *
 * `landing-facts.test.ts` pins the five counts that survived and records, at
 * the guards it deleted, which figures left the page with the old captions; if
 * one comes back to a caption, its guard comes back in the same commit.
 *
 * ── The layout: a sticky list beside scrolling panels ─────────────────────
 * Two columns from `lg`. On the left, the five steps as one list that stays
 * put while the page moves; on the right, one painted panel per step,
 * scrolling past. Whichever panel crosses the middle of the screen is the
 * active step: its row in the list goes dark and opens its one sentence, the
 * other four stay grey with only their titles showing.
 *
 * It replaced a row of five stepped cards with a road drawn across them. The
 * road said "these go in order" with geometry; the list says it by being a
 * list, and it gives each picture the width of half the page instead of a
 * fifth of it.
 *
 * Below `lg` there is no sticky list: each panel carries its own title and
 * sentence above it and the five stack in order.
 *
 * The panels have no border and no shadow — the painting, rounded, and
 * nothing else. The white sheet with its 8px slab read as a toy beside a
 * list this quiet.
 */

/* ══════════════════════════════════════════════════════════════════════════
   The five decisions
   ══════════════════════════════════════════════════════════════════════════ */

/**
 * `step`/`stepLabel` print as each card's eyebrow — "01 · Prepare" — so the
 * order of the journey is stated rather than left to the grid's own
 * geometry, which a phone's single-column stack cannot carry anyway. The five
 * labels are verbs and read as one sentence down the row: prepare, choose,
 * compare, apply, work.
 *
 * `caption` is the one line of copy a card gets, and it carries **exactly one
 * count**. `landing-facts.test.ts` re-derives each of them from the corpus it
 * counts (the books directory, `MAJORS`, `ADMISSION_PACKAGES`, the
 * universities index, `FIELDS`) and fails the build if a figure here drifts.
 * Retype one only against the data it names, never round one for rhythm, and
 * do not add a second figure to a line — five cards each shouting three
 * numbers is the wall of text this pass removed.
 */
type PillarSpec = {
  step: string;
  stepLabel: string;
  title: string;
  caption: string;
  /**
   * The second line under the caption: what the reader actually does at this
   * step, in plain words. **No figures** — the caption owns the one count, and
   * `landing-facts.test.ts` only reads `caption`, so a number here would be an
   * unpinned claim.
   */
  detail: string;
  /**
   * What a screen reader is told the stage shows.
   *
   * It lives on the card rather than inside each `<svg>` because the drawing
   * is `aria-hidden` and the frame around it carries `role="img"` — the same
   * split `feature-grid.tsx` uses. Say what the picture *is a picture of*,
   * never what it looks like: "the practice library" reads as information,
   * "a grid of rectangles" reads as a bug report.
   */
  label: string;
};

/**
 * The titles are five nouns and nothing else.
 *
 * They used to be sentences — "The subject the degree is in", "The country,
 * and the way in", "The job the degree is for" — which read well one at a
 * time and, stacked five deep with a paragraph under each, read as an essay.
 * The eyebrow already says which step this is and the caption already says
 * how much of it there is; the title only has to name the thing being
 * decided. Read down the row they are the journey: the exam, the subject, the
 * country, the university, the job.
 */
const PILLARS: PillarSpec[] = [
  {
    step: "01",
    stepLabel: "Prepare",
    title: "IELTS prep",
    label:
      "A study desk with a half-filled answer sheet, a pencil and headphones, over the list of full mock tests waiting",
    caption: "206 practice papers, on the screen you meet on test day.",
    detail:
      "Timed mocks, drills for every question type, and AI marking for Writing and Speaking — so you always know your band and what to fix next.",
  },
  {
    step: "02",
    stepLabel: "Choose",
    title: "The major",
    label:
      "The major shortlist: the subjects a quiz returns, ranked, with how long each takes to pay",
    caption: "85 majors, ranked by years to a first paycheck.",
    detail:
      "A short quiz shows which subjects fit you, what each one asks for at the door, and where it leads after graduation.",
  },
  {
    step: "03",
    stepLabel: "Compare",
    title: "The country",
    label:
      "Four destinations with the language bar each one sets, read against the band you have today",
    caption: "34 destinations, measured against the band you have today.",
    detail:
      "Fees, entry scores and deadlines for every destination, read against your current band — so you know where you can already apply.",
  },
  {
    step: "04",
    stepLabel: "Apply",
    title: "The university",
    label:
      "The universities list: entry band, tuition and deadline for each, with the university's own page cited behind every figure",
    caption: "329 universities, with every figure cited.",
    detail:
      "Entry band, tuition, scholarships and deadlines for each programme, every one linked to the university’s own page.",
  },
  {
    step: "05",
    stepLabel: "Work",
    title: "The job",
    label:
      "One job from the career map, answered: the diploma it needs, where it can be done from, the English it asks for",
    caption: "800+ jobs across 55 fields, researched one by one.",
    detail:
      "What the work is really like, whether it needs a diploma, where you can do it from, and how exposed it is to AI.",
  },
];

/* ══════════════════════════════════════════════════════════════════════════
   The list and the panels
   ══════════════════════════════════════════════════════════════════════════ */

/** One icon per step, in `PILLARS`' order. Outline weight, so the list reads
 *  as type with a mark beside it rather than as five buttons. */
const ICONS = [Exam, BookOpenText, GlobeHemisphereWest, Bank, Briefcase] as const;

/* ══════════════════════════════════════════════════════════════════════════
   The five panels

   Each panel is one painted scene of students at that step — studying in the
   park, choosing a path across campus, at the airport, celebrating an offer
   outside the main building, at work on a roof garden — with a line of real
   names drifting along its foot, the way the hero carries university marks.

     · **The scenes** are `public/landing/journey/<step>.webp`, painted to
       match the hero's park panorama so the section reads as the hero's world
       continuing down the page. Made in ChatGPT with the hero attached as the
       style reference, a shared style block carrying its sampled palette, and
       a group of students per scene, each with a different look. Regenerate
       the same way, or the set drifts. Shipped at 1536px and 900px. Each
       scene also needs a patch of open sky for the note the hero's plane
       delivers there (`note` in `STAGES`, `journey-flight.tsx`): the box
       up and to the right of the note's x/y, about 40% of the panel wide
       and 20% tall, with no faces in it. When a painting changes, move the
       x/y to fit it rather than painting around an old x/y.
     · **The moving strip** is the step's scope made visible, the way the
       hero's university logos are — white drawn marks and white names, no
       containers: question types marked by their section, majors and jobs
       each with an icon, every destination with its flag motif and in its
       own language (Italia, 한국, Magyarország), and universities from the
       cited list in a shield of their own abbreviation. See `STAGES` for where each name comes from.

   Three drawn passes came before this one and are worth not repeating: a thin
   frosted card per scene read as a widget on a wallpaper, overlapping bold
   app cards read as a screenshot collage, and product illustrations on a
   white sheet were correct and forgettable. People are what the reader sees
   themselves in.
   ══════════════════════════════════════════════════════════════════════════ */

type IconType = React.ComponentType<{ size?: number; weight?: "regular" | "duotone" | "fill"; color?: string; className?: string }>;

/** One badge in a panel's drifting strip: a mark and a line of text. */
type Badge =
  | { kind: "icon"; label: string; Icon: IconType }
  | { kind: "flag"; code: CountryCode }
  | { kind: "crest"; label: string; mark: string };

/**
 * The scene and the drifting badges for each step, in `PILLARS`' order.
 *
 * Every label is copied from the corpus it belongs to — the drill types in
 * `lib/drills-wire.ts`, `MAJORS`, the country registry, the universities
 * index, `fieldJobsBare()` — and not imported, because those modules are
 * whole corpora and this file ships to the client (see
 * `docs/content-architecture.md`). The one exception is the country registry,
 * which is imported: it is 34 flags and names, not a corpus, and a hand copy
 * of 34 endonyms would drift. If a name is renamed or removed at its source,
 * change it here.
 *
 * The university marks are each institution's own common abbreviation in a
 * plain drawn shield. They are not logos: the hero shows real logos for a
 * reason that does not carry to 194 rows, and a drawn crest that looked like
 * one would be a claim.
 */
/**
 * The message the plane delivers at a step — see `journey-flight.tsx`.
 *
 * `x`/`y` place the bottom-left corner of the bubble (its tail, and the point
 * the plane lands on) as a percentage of the panel. Keep the bubble in open
 * sky: it rises up and to the right of that point, so a corner on a face puts
 * the message over someone's head. On narrow panels it is pulled back inside
 * the right edge, and the plane follows it wherever it ends up.
 *
 * `text` is lead · **bold** · tail. These are illustrations of what the step
 * tells a student, not claims about the product — so no counts here; the
 * caption owns the one figure a step gets.
 */
type Note = { x: number; y: number; text: readonly [string, string, string]; time: string };

const STAGES: ReadonlyArray<{ scene: string; badges: readonly Badge[]; note: Note }> = [
  {
    scene: "study",
    note: { x: 57, y: 37, text: ["Your essay: ", "Band 7.0", ". Here’s what it takes to reach 7.5."], time: "21:14" },
    badges: [
      { kind: "icon", label: "Map / Plan Labelling", Icon: Headphones },
      { kind: "icon", label: "Matching Headings", Icon: BookOpen },
      { kind: "icon", label: "Task 1 · Process", Icon: PencilLine },
      { kind: "icon", label: "Part 2 · Long turn", Icon: Microphone },
      { kind: "icon", label: "Note Completion", Icon: Headphones },
      { kind: "icon", label: "True / False / Not Given", Icon: BookOpen },
      { kind: "icon", label: "Task 2 · Opinion", Icon: PencilLine },
      { kind: "icon", label: "Multiple Choice", Icon: Headphones },
      { kind: "icon", label: "Summary Completion", Icon: BookOpen },
      { kind: "icon", label: "Part 3 · Discussion", Icon: Microphone },
      { kind: "icon", label: "Diagram Labeling", Icon: BookOpen },
      { kind: "icon", label: "Table Completion", Icon: Headphones },
    ],
  },
  {
    scene: "major",
    // Over the book, clear of both faces — the plane lands on the map of
    // paths the two of them are choosing between.
    note: { x: 55, y: 66, text: ["Your strongest match: ", "Software engineering", "."], time: "16:40" },
    badges: [
      { kind: "icon", label: "Software engineering", Icon: Code },
      { kind: "icon", label: "Medicine", Icon: Stethoscope },
      { kind: "icon", label: "Architecture & urban planning", Icon: Buildings },
      { kind: "icon", label: "Data science & statistics", Icon: ChartBar },
      { kind: "icon", label: "Law", Icon: Scales },
      { kind: "icon", label: "Psychology", Icon: Brain },
      { kind: "icon", label: "AI & machine learning", Icon: Robot },
      { kind: "icon", label: "Finance & banking", Icon: TrendUp },
      { kind: "icon", label: "Civil engineering", Icon: Bridge },
      { kind: "icon", label: "Journalism", Icon: Newspaper },
      { kind: "icon", label: "Biotechnology & biochemistry", Icon: Dna },
      { kind: "icon", label: "Design (graphic, interior, fashion)", Icon: PaintBrush },
      { kind: "icon", label: "Travel & tourism", Icon: AirplaneTilt },
    ],
  },
  {
    scene: "abroad",
    note: { x: 45, y: 27, text: ["", "Italia", " is within reach of your band."], time: "11:05" },
    badges: (Object.keys(COUNTRY_META) as CountryCode[]).map((code) => ({ kind: "flag", code }) as const),
  },
  {
    scene: "offer",
    // The major from step 02, at a university that teaches it under that
    // name: TU Graz's cited "Software Engineering and Management"
    // (content/admission/universities/tugraz-ba.json).
    note: {
      x: 5,
      y: 31,
      text: ["Offer received: ", "Software engineering at TU Graz", "."],
      time: "09:30",
    },
    badges: [
      { kind: "crest", label: "Politecnico di Milano", mark: "PoliMi" },
      { kind: "crest", label: "RWTH Aachen University", mark: "RWTH" },
      { kind: "crest", label: "Hanyang University", mark: "HYU" },
      { kind: "crest", label: "Universiti Malaya", mark: "UM" },
      { kind: "crest", label: "Jagiellonian University", mark: "UJ" },
      { kind: "crest", label: "Czech Technical University in Prague", mark: "CTU" },
      { kind: "crest", label: "Nanjing University", mark: "NJU" },
      { kind: "crest", label: "Kyung Hee University", mark: "KHU" },
      { kind: "crest", label: "Graz University of Technology", mark: "TUG" },
      { kind: "crest", label: "Eötvös Loránd University", mark: "ELTE" },
      { kind: "crest", label: "Politecnico di Torino", mark: "PoliTo" },
      { kind: "crest", label: "Kaunas University of Technology", mark: "KTU" },
      { kind: "crest", label: "King Saud University", mark: "KSU" },
      { kind: "crest", label: "University of Sharjah", mark: "UoS" },
    ],
  },
  {
    scene: "work",
    note: { x: 38, y: 22, text: ["Welcome to the team. ", "See you on Monday.", ""], time: "18:02" },
    badges: [
      { kind: "icon", label: "Frontend developer", Icon: Code },
      { kind: "icon", label: "Nurse", Icon: FirstAidKit },
      { kind: "icon", label: "English teacher", Icon: ChalkboardTeacher },
      { kind: "icon", label: "Prompt engineer", Icon: Sparkle },
      { kind: "icon", label: "Graphic designer", Icon: Palette },
      { kind: "icon", label: "Cabin crew trainee", Icon: Airplane },
      { kind: "icon", label: "Data analyst", Icon: ChartLine },
      { kind: "icon", label: "Paramedic", Icon: Heartbeat },
      { kind: "icon", label: "Social media specialist", Icon: Megaphone },
      { kind: "icon", label: "Solar panel installer", Icon: SolarPanel },
      { kind: "icon", label: "Game QA", Icon: GameController },
      { kind: "icon", label: "Legal researcher", Icon: Gavel },
      { kind: "icon", label: "Photographer", Icon: Camera },
      { kind: "icon", label: "3D visualiser", Icon: Cube },
      { kind: "icon", label: "Gym trainer", Icon: Barbell },
    ],
  },
];

/** A university's abbreviation in a small drawn shield, in white. */
function Crest({ mark }: { mark: string }) {
  const size = mark.length > 4 ? 7.5 : mark.length > 3 ? 8.5 : 10;
  return (
    <svg viewBox="0 0 28 32" className="h-[28px] w-[25px] shrink-0" aria-hidden>
      <path
        d="M14 1.5 L25.5 5.3 V15 C25.5 22.8 20.3 28 14 30.5 C7.7 28 2.5 22.8 2.5 15 V5.3 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <text x="14" y="18.4" textAnchor="middle" fontSize={size} fontWeight="700" fill="currentColor">
        {mark}
      </text>
    </svg>
  );
}

/** The part of an endonym before its romanisation: "한국 · Hanguk" → "한국". */
const ownName = (endonym: string) => endonym.split(" · ")[0];

/**
 * One mark and its name, in white — the hero's university lockup, not a
 * button. The mark is always drawn: a Phosphor glyph for a question type,
 * major or job; the country's own flag motif (the one-colour drawing
 * `country-flags.tsx` keeps beside each flag) for a destination; a shield
 * around its abbreviation for a university.
 */
function BadgeView({ b }: { b: Badge }) {
  const name = "reading-serif text-[15.5px] font-bold leading-none tracking-[0.01em]";
  let mark: React.ReactNode;
  let label: React.ReactNode;
  if (b.kind === "icon") {
    mark = <b.Icon size={24} weight="regular" color="currentColor" />;
    label = <span className={name}>{b.label}</span>;
  } else if (b.kind === "flag") {
    const c = COUNTRIES[b.code];
    const own = ownName(c.endonym);
    mark = <c.Motif className="h-[24px] w-[24px] shrink-0" />;
    label =
      own !== c.name && b.code !== "gb" ? (
        <span className="flex items-baseline gap-2">
          <span className={name}>{own}</span>
          <span className="text-[12.5px] leading-none text-white/60">{c.name}</span>
        </span>
      ) : (
        <span className={name}>{c.name}</span>
      );
  } else {
    mark = <Crest mark={b.mark} />;
    label = <span className={name}>{b.label}</span>;
  }
  return (
    <span className="flex shrink-0 items-center gap-2.5 text-white/85">
      {mark}
      {label}
    </span>
  );
}

/**
 * The drifting strip along a panel's foot — the hero's university row, one
 * size down: `.marquee-strip` carries the slide and the pause-on-hover, two
 * copies make the loop seamless, the same edge fade and text shadow, and a
 * scrim rising out of the bottom edge so white marks never land on sunlit
 * grass. The speed is set per item so a strip of 34 countries drifts at the
 * same pace as one of 12 question types. The whole strip is `aria-hidden`:
 * it is texture over the panel's own label, and a screen reader reading
 * forty names aloud is not a description of a picture.
 */
function BadgeLine({ badges }: { badges: readonly Badge[] }) {
  return (
    <div aria-hidden className="absolute inset-x-0 bottom-0">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[210%] bg-[linear-gradient(180deg,transparent_0%,rgba(6,32,21,0.30)_40%,rgba(6,32,21,0.62)_100%)]" />
      <div className="journey-marquee relative overflow-hidden pb-5 pt-4 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)] [text-shadow:0_1px_3px_rgba(8,44,24,0.55),0_1px_12px_rgba(8,44,24,0.45)] sm:pb-6">
        <div className="marquee-strip flex items-center gap-12" style={{ animationDuration: `${badges.length * 3.6}s` }}>
          {[0, 1].map((copy) => (
            <div key={copy} className="flex items-center gap-12">
              {badges.map((b, k) => (
                <BadgeView key={`${copy}-${k}`} b={b} />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * The Telegram-style message the plane delivers on this panel.
 *
 * The wrapper has no height and no transform: its top-left corner is the
 * bubble's tail, and the zero-size `data-flight-anchor` sitting there is what
 * `journey-flight.tsx` measures as the landing point — measured off an
 * untransformed box so the bubble's pop-in scale can't move it. The flight
 * sets `data-delivered` on the wrapper as the plane lands; until then the
 * bubble is folded away (globals.css, `.flight-note`).
 */
function FlightNote({ i, note }: { i: number; note: Note }) {
  const [lead, strong, tail] = note.text;
  return (
    <div
      aria-hidden
      className="flight-note-wrap absolute h-0 w-[var(--note-w)] [--note-w:min(236px,74%)] sm:[--note-w:min(276px,76%)]"
      // On a phone the panel is barely 230px tall; the floor keeps a two-line
      // bubble from rising out of its top edge.
      style={{ left: `clamp(4%, ${note.x}%, calc(96% - var(--note-w)))`, top: `max(${note.y}%, 84px)` }}
    >
      <span data-flight-anchor={i} className="absolute left-0 top-0 h-0 w-0">
        <span className="flight-ring" />
      </span>
      <div className="flight-note absolute bottom-0 left-0 flex w-full items-end gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- the 64px mark, already cached by the header */}
        <img src="/imora.webp" alt="" width={28} height={28} className="h-[22px] w-[22px] shrink-0 rounded-full bg-white p-[2px] shadow-[0_2px_8px_rgba(6,46,101,0.18)] sm:h-7 sm:w-7 sm:p-[3px]" />
        <div className="flight-bubble relative min-w-0 rounded-[16px] rounded-bl-[5px] bg-white px-3 pb-1.5 pt-1.5 sm:rounded-[18px] sm:px-3.5 sm:pb-2 sm:pt-2 shadow-[0_10px_30px_-8px_rgba(6,46,101,0.45),0_2px_6px_rgba(6,46,101,0.12)]">
          <span className="block text-[11.5px] font-semibold leading-none text-[#229ED9] sm:text-[12.5px]">Imora</span>
          <span className="mt-1 block text-[12.5px] leading-[1.35] text-neutral-800 sm:mt-1.5 sm:text-[14px] sm:leading-[1.4]">
            {lead}
            <b className="font-semibold text-neutral-950">{strong}</b>
            {tail}
            <span className="ml-2 inline-block translate-y-[2px] text-[10.5px] leading-none text-neutral-400 nums">{note.time}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * One step's panel: the painted scene, settling from a slight zoom as it
 * arrives, with its line of names along the foot.
 *
 * `pillars-live` goes on each panel when it scrolls into view rather than on
 * the section, so a panel four screens down settles when it is reached.
 */
function StagePanel({ p, i }: { p: PillarSpec; i: number }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("pillars-live");
          io.unobserve(el);
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const { scene, badges, note } = STAGES[i];

  return (
    <div
      ref={ref}
      data-flight-panel
      role="img"
      aria-label={p.label}
      className="relative aspect-[3/2] w-full overflow-hidden rounded-[28px] bg-[#8fc3f5]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a static
          pre-sized WebP pair, the way the hero serves its own panorama */}
      <img
        src={`/landing/journey/${scene}.webp`}
        srcSet={`/landing/journey/${scene}-900.webp 900w, /landing/journey/${scene}.webp 1536w`}
        sizes="(min-width: 1024px) 700px, 100vw"
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full scale-[1.06] object-cover transition-transform duration-[1600ms] ease-out motion-reduce:scale-100 [.pillars-live_&]:scale-100"
      />
      <BadgeLine badges={badges} />
      <FlightNote i={i} note={note} />
    </div>
  );
}

/**
 * Which panel is nearest the middle of the screen.
 *
 * Measured on scroll rather than with an IntersectionObserver band: the
 * panels have gaps between them, and a band in the gap would leave the list
 * on the previous step until the next panel was already half way up.
 */
function useActiveStep() {
  const refs = React.useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = React.useState(0);
  React.useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const mid = window.innerHeight / 2;
      let best = 0;
      let bestGap = Infinity;
      refs.current.forEach((el, i) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        const gap = Math.abs(r.top + r.height / 2 - mid);
        if (gap < bestGap) {
          bestGap = gap;
          best = i;
        }
      });
      setActive(best);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return { refs, active };
}

/**
 * A row of the sticky list: icon, title, and — on the active row only — the
 * one sentence. The sentence opens with a `grid-template-rows` 0fr → 1fr
 * transition so the rows below slide rather than jump.
 *
 * A button, because clicking it brings that step's panel to the middle of the
 * screen, which is what makes it the active one.
 */
function StepRow({
  p,
  i,
  on,
  onPick,
}: {
  p: PillarSpec;
  i: number;
  on: boolean;
  onPick: () => void;
}) {
  const Icon = ICONS[i];
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        aria-current={on ? "step" : undefined}
        className={`group w-full py-3 text-left transition-colors duration-300 ${
          on ? "text-neutral-950" : "text-neutral-400 hover:text-neutral-600"
        }`}
      >
        <span className="flex items-center gap-4">
          <Icon size={30} weight="light" className="shrink-0" />
          <span className="text-[clamp(1.35rem,2.1vw,1.75rem)] font-medium leading-[1.2] tracking-[-0.02em]">
            {p.title}
          </span>
        </span>
        <span
          className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out ${
            on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <span className="overflow-hidden">
            <span className="block max-w-[30rem] pl-[46px] pt-2 text-[15px] leading-[1.6] text-neutral-500">
              <span className="block text-neutral-700">{p.caption}</span>
              <span className="mt-1.5 block">{p.detail}</span>
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

export function Pillars() {
  const { refs, active } = useActiveStep();

  const pick = (i: number) =>
    refs.current[i]?.scrollIntoView({ behavior: "smooth", block: "center" });

  return (
    <section id="platform-overview" className="scroll-mt-16 bg-white pt-16 pb-16 sm:pt-24 sm:pb-24">
      <div className="container-wide">
        <h2 className="mx-auto max-w-2xl text-center text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
          You won&rsquo;t walk this road alone
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-[15px] leading-[1.55] text-neutral-500">
          Five big decisions stand between your first mock and your first job.
          Imora is beside you for every one of them.
        </p>

        <div className="mt-12 grid gap-12 sm:mt-16 lg:grid-cols-[5fr_7fr] lg:gap-16">
          {/* The list. Desktop only — below `lg` each panel carries its own
              title, and a list pinned above a stack of panels would cover
              them. Sticky at mid-screen so it sits level with the panel it
              is describing. */}
          <div className="hidden lg:block">
            <ol className="sticky top-[calc(50vh-150px)]">
              {PILLARS.map((p, i) => (
                <StepRow key={p.step} p={p} i={i} on={active === i} onPick={() => pick(i)} />
              ))}
            </ol>
          </div>

          <div className="flex flex-col gap-14 lg:gap-[16vh] lg:py-[10vh]">
            {PILLARS.map((p, i) => {
              const Icon = ICONS[i];
              return (
                <div
                  key={p.step}
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  data-step={i}
                >
                  <div className="mb-5 lg:hidden">
                    <h3 className="flex items-center gap-3 text-[22px] font-medium tracking-[-0.02em] text-neutral-950">
                      <Icon size={26} weight="light" className="shrink-0" />
                      {p.title}
                    </h3>
                    <p className="mt-1.5 pl-[38px] text-[15px] leading-[1.55] text-neutral-500">
                      <span className="block text-neutral-700">{p.caption}</span>
                      <span className="mt-1 block">{p.detail}</span>
                    </p>
                  </div>
                  <StagePanel p={p} i={i} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
