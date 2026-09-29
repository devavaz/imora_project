"use client";

import React from "react";
import {
  Books,
  CalendarCheck,
  ChartLineUp,
  Exam,
  Flame,
  GraduationCap,
  Headphones,
  ListChecks,
  Microphone,
  Path,
  PenNib,
  Suitcase,
} from "@phosphor-icons/react";

/**
 * "Everything under one login" — the six areas, as a list with one panel.
 *
 * ── The shape ──────────────────────────────────────────────────────────────
 * The journey's list, made clickable. Six areas set large in grey with an
 * outline icon each; the active one goes dark, opens its one sentence and a
 * hairline that fills while it is up, and the panel beside it shows that
 * area's stage — a piece of the product drawn at its own type sizes — on a
 * soft tint. The list moves on by itself while the section is on screen and
 * stops for good once the reader picks one.
 *
 * It replaced a 3×2 grid of white sheets, each with a hairline border, an 8px
 * slab under it and a clay object resting in its corner. Beside the journey
 * and the FAQ, which are both this same quiet list, that grid was the one
 * block on the page that looked assembled from a different kit. The stages
 * were always the part doing the work, so they are what stayed.
 *
 * Why clickable rather than the journey's scroll-driven list: the same
 * mechanism twice in a row makes the page feel like one section repeated,
 * and six panels scrolling past would add two screens of height for an
 * inventory a reader wants to scan, not travel through.
 *
 * ── Six areas, not twelve features ────────────────────────────────────────
 * A card is an **area**, and the sentence under it names what is inside. A
 * grid of mechanics has no natural place to stop — the first cut here was
 * eight cards proving one mechanic each and still missed the writing drills,
 * the drawn plans and the universities list — while a visitor scanning a
 * landing page is asking "what is in here", not "list your endpoints".
 *
 * ── What the stages may say ───────────────────────────────────────────────
 * Pillars owns the headline counts (papers, drills, destinations, majors,
 * fields, jobs — see `landing-facts.test.ts`), and this grid stays off them.
 * What a stage shows is *product state*: a band, a plan, a road half walked.
 * Every figure drawn inside a stage is a plausible single reading, never a
 * claim about the corpus, which is what lets it be an illustration rather
 * than a statistic that has to be pinned to a file.
 */

/* ══════════════════════════════════════════════════════════════════════════
   The six sketches

   One editorial line drawing per area, as if from a sketchbook: single-weight
   navy ink on dotted paper, white as the only fill for shapes, green as the
   only colour — and green only where something is *done* (an answer given, a
   step crossed, a document in). A note in italic with a hand-drawn arrow says
   the one thing the drawing is there to say.

   The line work runs through a faint displacement filter so it wobbles like
   a pen line rather than sitting ruler-straight; text is kept out of that
   filter so it stays crisp. Real product words stay where they make a claim
   — the Roadmap steps and the career rungs are both checked by
   `landing-facts.test.ts` — and everything else is shape.

   It replaced six drawn landscapes in the hero's palette, which on a page of
   painted panels read as a second, louder kind of picture. Ink is the one
   register that sits beside paintings without competing with them.

   Every sketch is one 600×400 SVG. Filter and pattern ids are prefixed per
   sketch, because on a phone all six can be on the page at once.
   ══════════════════════════════════════════════════════════════════════════ */

const INK = "#10233f";
const GREEN = "#6db802";

/** The page: dotted paper, and the pen filter every sketch draws through. */
function Sheet({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <pattern id={`${id}-dots`} width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="9" cy="9" r="0.9" fill="#c9d3cc" />
        </pattern>
        <filter id={`${id}-pen`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="2.2" />
        </filter>
      </defs>
      <rect width="600" height="400" fill="#fbfcf8" />
      <rect width="600" height="400" fill={`url(#${id}-dots)`} />
      {children}
    </svg>
  );
}

/** Pen lines: everything inside is drawn in navy ink through the pen filter. */
function Ink({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <g fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" filter={`url(#${id}-pen)`}>
      {children}
    </g>
  );
}

/** Crisp text in ink. */
function T({
  x,
  y,
  children,
  size = 13,
  anchor = "start",
  color = INK,
  weight = 500,
}: {
  x: number;
  y: number;
  children: React.ReactNode;
  size?: number;
  anchor?: "start" | "middle" | "end";
  color?: string;
  weight?: number;
}) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={weight} textAnchor={anchor} fill={color}>
      {children}
    </text>
  );
}

/** A margin note: italic serif, the way a sketchbook is annotated. */
function Note({ x, y, children, anchor = "start" }: { x: number; y: number; children: React.ReactNode; anchor?: "start" | "middle" | "end" }) {
  return (
    <text x={x} y={y} fontSize="16" fontStyle="italic" textAnchor={anchor} fill={INK} fontFamily="Georgia, 'Times New Roman', serif">
      {children}
    </text>
  );
}

/* ══ 1 · Mock exams ════════════════════════════════════════════════════════
   `/tests` — the desk: a laptop open on the Listening paper, the gap filled
   in green, headphones, a stopwatch and a cup. The note says the claim — the
   screen is the one you meet on test day. */
function ExamStage() {
  return (
    <Sheet id="ke">
      <Ink id="ke">
        {/* desk line */}
        <path d="M40 318 H560" />
        {/* laptop */}
        <rect x="150" y="96" width="260" height="170" rx="10" fill="#fff" />
        <rect x="164" y="110" width="232" height="142" rx="4" />
        <path d="M120 266 H440 L424 290 H136 Z" fill="#fff" />
        <path d="M252 266 h56" />
        <path d="M164 130 H396" />
        <path d="M176 196 h60" />
        <rect x="244" y="182" width="84" height="26" rx="4" stroke={GREEN} strokeWidth="2.4" />
        <path d="M336 196 h30" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <rect key={i} x={176 + i * 30} y={224} width={24} height={16} rx={3} fill={i < 4 ? GREEN : "none"} stroke={i < 4 ? GREEN : INK} />
        ))}
        {/* headphones */}
        <path d="M444 290 C444 236 518 236 518 290" strokeWidth="2.4" />
        <rect x="434" y="276" width="22" height="34" rx="9" fill="#fff" />
        <rect x="506" y="276" width="22" height="34" rx="9" fill="#fff" />
        {/* stopwatch */}
        <circle cx="498" cy="150" r="30" fill="#fff" />
        <path d="M498 150 L498 130 M498 150 L512 158 M492 114 h12 M498 114 v6" />
        {/* cup */}
        <path d="M70 262 h52 l-6 56 h-40 Z" fill="#fff" />
        <path d="M122 276 c16 0 16 22 -2 22" />
        <path d="M86 248 c-6 -8 6 -12 0 -22 M104 248 c-6 -8 6 -12 0 -22" strokeWidth="1.6" />
      </Ink>
      <T x={176} y={124} size={10.5} color="#5e6b7c">Listening · Part 2</T>
      <T x={386} y={124} size={10.5} anchor="end" color="#5e6b7c">32:14</T>
      <T x={286} y={200} size={13} anchor="middle" weight={600}>north gate</T>
      <T x={498} y={196} size={11} anchor="middle" color="#5e6b7c">32:14</T>
      <Note x={88} y={62}>the screen you meet on test day</Note>
      <Ink id="ke">
        <path d="M150 70 C170 84 186 92 206 100" strokeWidth="1.6" />
        <path d="M196 92 l10 8 l-12 3" strokeWidth="1.6" />
      </Ink>
    </Sheet>
  );
}

/* ══ 2 · Question drills ═══════════════════════════════════════════════════
   `/drills` — an open notebook with a park plan drawn in it, pins A–D on the
   plan (the two already labelled filled green), the pencil that is doing it,
   and a flashcard for a Reading type beside it. */
function DrillsStage() {
  const pins = [
    { l: "A", x: 170, y: 150, done: true },
    { l: "B", x: 250, y: 118, done: true },
    { l: "C", x: 250, y: 236, done: false },
    { l: "D", x: 164, y: 250, done: false },
  ];
  return (
    <Sheet id="kd">
      <Ink id="kd">
        {/* notebook */}
        <path d="M90 90 C150 80 230 84 300 96 C370 84 450 80 510 90 V320 C450 310 370 314 300 326 C230 314 150 310 90 320 Z" fill="#fff" />
        <path d="M300 96 V326" />
        {/* the plan on the left page */}
        <path d="M110 200 C150 180 200 214 240 196 S280 170 290 176" strokeWidth="1.8" />
        <path d="M200 100 C196 150 214 200 206 314" strokeWidth="1.8" />
        <ellipse cx="240" cy="270" rx="36" ry="20" />
        <path d="M222 270 c6 -4 12 4 18 0 s12 -4 18 0" strokeWidth="1.4" />
        <rect x="124" y="120" width="34" height="24" />
        <path d="M250 150 l12 -14 l12 14" />
        <circle cx="126" cy="270" r="10" />
        <circle cx="140" cy="284" r="8" />
        {/* answer lines on the right page */}
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M346 ${140 + i * 38} H470`} />
        ))}
        {/* pencil */}
        <path d="M430 346 L560 250 L572 262 L442 358 Z" fill="#fff" />
        <path d="M430 346 L424 366 L442 358" />
        <path d="M548 258 L560 270" />
      </Ink>
      {pins.map((p) => (
        <g key={p.l}>
          <circle cx={p.x} cy={p.y} r="11" fill={p.done ? GREEN : "#fff"} stroke={p.done ? GREEN : INK} strokeWidth="2" />
          <T x={p.x} y={p.y + 4.5} size={12} anchor="middle" weight={700} color={p.done ? "#fff" : INK}>
            {p.l}
          </T>
        </g>
      ))}
      {pins.map((p, i) => (
        <g key={`a-${p.l}`}>
          <T x={326} y={136 + i * 38} size={13} weight={600}>{p.l}</T>
          {p.done ? <T x={352} y={134 + i * 38} size={13} color="#3d7a2e">{["café", "car park"][i]}</T> : null}
        </g>
      ))}
      <Note x={346} y={68}>Map / Plan Labelling</Note>
      <Note x={40} y={368}>one drill for every question type</Note>
    </Sheet>
  );
}

/* ══ 3 · Writing & Speaking marking ════════════════════════════════════════
   `/tests/(exam)/writing` — an essay page with the phrase that is costing the
   band struck through and rewritten above it in green, a band stamp, and a
   microphone beside the page for the speaking half. */
function GradeStage() {
  return (
    <Sheet id="km">
      <Ink id="km">
        {/* the page */}
        <path d="M96 60 H380 V350 H96 Z" fill="#fff" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <path key={i} d={`M118 ${118 + i * 28} H${i === 1 || i === 2 ? 188 : i % 3 === 0 ? 350 : 330}`} strokeWidth="1.6" />
        ))}
        <path d="M198 170 H368" stroke="#e0493a" strokeWidth="2" />
        {/* the stamp */}
        <circle cx="330" cy="300" r="34" stroke={GREEN} strokeWidth="2.4" />
        <circle cx="330" cy="300" r="27" stroke={GREEN} strokeWidth="1.2" strokeDasharray="3 4" />
        {/* microphone */}
        <rect x="452" y="110" width="52" height="96" rx="26" fill="#fff" />
        <path d="M466 138 h24 M466 156 h24 M466 174 h24" strokeWidth="1.4" />
        <path d="M436 176 C436 224 520 224 520 176" />
        <path d="M478 222 V264 M452 264 H504" />
        <path d="M534 136 c10 10 10 30 0 40 M548 124 c16 18 16 46 0 64" strokeWidth="1.6" />
      </Ink>
      <T x={198} y={174} size={13.5} color="#5e6b7c">A lot of people thinks that</T>
      <T x={198} y={150} size={14} weight={600} color="#3d7a2e">Many commentators argue that</T>
      <T x={330} y={306} size={20} anchor="middle" weight={600} color="#3d7a2e">7.0</T>
      <T x={330} y={322} size={8} anchor="middle" color="#3d7a2e">BAND</T>
      <Note x={404} y={306}>the phrase that</Note>
      <Note x={404} y={326}>was costing you</Note>
      <Note x={404} y={346}>the band</Note>
      <Ink id="km">
        <path d="M400 290 C370 250 368 200 360 160" strokeWidth="1.6" />
        <path d="M352 170 l8 -12 l6 13" strokeWidth="1.6" />
      </Ink>
    </Sheet>
  );
}

/* ══ 4 · Roadmap & vocabulary ══════════════════════════════════════════════
   `/roadmap` — a unit's five steps as a dotted road to a flag, the first two
   filled green, and a vocabulary card pinned beside it. The names are
   `ROADMAP_STEPS`, in order; the test reads this function for them. */
function RoadmapStage() {
  const steps = [
    { title: "Word Bank", done: true },
    { title: "Pronunciation", done: true },
    { title: "Listen & Write", done: false },
    { title: "Think in English", done: false },
    { title: "Shadowing", done: false },
  ];
  const at = [
    [130, 330],
    [220, 262],
    [170, 184],
    [264, 112],
    [370, 70],
  ];
  return (
    <Sheet id="kr">
      <Ink id="kr">
        <path d="M110 372 C130 350 200 300 220 262 S150 220 170 184 S240 130 264 112 S340 70 370 70 S420 60 440 48" strokeDasharray="2 8" />
        {/* flag */}
        <path d="M440 48 V8 M440 10 L476 22 L440 34" fill="#fff" />
        {/* the vocabulary card */}
        <g transform="rotate(4 480 230)">
          <rect x="400" y="160" width="160" height="120" rx="8" fill="#fff" />
          <path d="M416 236 H540 M416 254 H510" strokeWidth="1.4" />
        </g>
        <path d="M470 160 l6 -14 l6 14" />
      </Ink>
      {steps.map((s, i) => {
        const [x, y] = at[i];
        return (
          <g key={s.title}>
            <circle cx={x} cy={y} r="13" fill={s.done ? GREEN : "#fff"} stroke={s.done ? GREEN : INK} strokeWidth="2" />
            {s.done ? <path d={`M${x - 5} ${y} l3.5 4 l7 -8`} fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /> : null}
            {/* The first and last labels sit left of their stones: the road
                leaves those two up and to the right, through where a
                right-hand label would be. */}
            <T
              x={i === 0 || i === 4 ? x - 22 : x + 22}
              y={y + 5}
              size={13.5}
              anchor={i === 0 || i === 4 ? "end" : "start"}
              weight={s.done ? 600 : 500}
              color={s.done ? "#3d7a2e" : INK}
            >
              {s.title}
            </T>
          </g>
        );
      })}
      <g transform="rotate(4 480 230)">
        <T x={418} y={200} size={20} weight={600}>resilient</T>
        <T x={418} y={220} size={11.5} color="#5e6b7c">adj. · /rɪˈzɪliənt/</T>
      </g>
      <Note x={410} y={320}>one topic, five short steps</Note>
    </Sheet>
  );
}

/* ══ 5 · Admission center ══════════════════════════════════════════════════
   `/admission` — a Germany track: the passport with the IELTS stamp in green,
   the checklist of the file with two items in, and a paper plane looping off
   the page along a dashed line. */
function AdmissionStage() {
  const items = [
    { k: "IELTS 6.5", done: true },
    { k: "Transcript", done: true },
    { k: "Statement of purpose", done: false },
  ];
  return (
    <Sheet id="ka">
      <Ink id="ka">
        {/* open passport */}
        <path d="M70 110 H200 V300 H70 Z M200 110 H330 V300 H200 Z" fill="#fff" />
        <path d="M200 110 V300" strokeWidth="2.4" />
        <rect x="90" y="140" width="46" height="58" rx="4" />
        <circle cx="113" cy="160" r="9" />
        <path d="M100 190 c4 -12 22 -12 26 0" />
        <path d="M90 222 H180 M90 240 H160 M90 258 H172" strokeWidth="1.4" />
        {/* the stamp */}
        <g transform="rotate(-10 266 196)">
          <rect x="222" y="160" width="88" height="70" rx="8" stroke={GREEN} strokeWidth="2.4" />
          <rect x="228" y="166" width="76" height="58" rx="5" stroke={GREEN} strokeWidth="1" strokeDasharray="3 3" />
        </g>
        {/* checklist */}
        <rect x="370" y="168" width="190" height="130" rx="8" fill="#fff" />
        {items.map((it, i) => (
          <rect key={it.k} x="386" y={188 + i * 36} width="16" height="16" rx="3" fill={it.done ? GREEN : "#fff"} stroke={it.done ? GREEN : INK} />
        ))}
        {/* paper plane and its loop */}
        <path d="M330 120 C360 60 420 40 440 70 C456 94 420 110 410 88 C400 66 460 40 500 44" strokeDasharray="3 7" strokeWidth="1.6" />
        <path d="M500 44 L556 30 L530 70 Z" fill="#fff" />
        <path d="M500 44 L530 70 L524 52 Z" />
      </Ink>
      <g transform="rotate(-10 266 196)">
        <T x={266} y={190} size={10} anchor="middle" color="#3d7a2e" weight={600}>IELTS</T>
        <T x={266} y={214} size={22} anchor="middle" color="#3d7a2e" weight={600}>6.5</T>
      </g>
      {items.map((it, i) => (
        <g key={it.k}>
          {it.done ? <path d={`M${389} ${196 + i * 36} l3.5 4 l7 -8`} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /> : null}
          <T x={412} y={201 + i * 36} size={13} weight={it.done ? 600 : 500} color={it.done ? "#3d7a2e" : INK}>
            {it.k}
          </T>
        </g>
      ))}
      <T x={386} y={160} size={11.5} color="#5e6b7c">Germany track</T>
      <Note x={70} y={348}>your file, built with someone who has done it</Note>
    </Sheet>
  );
}

/* ══ 6 · Careers ═══════════════════════════════════════════════════════════
   `/job` — the IT career map as a ladder of three real jobs up a sketched
   hill, the first rung reached. The rungs are real IT jobs joined by real map
   edges — `landing-facts.test.ts` checks both against `fieldJobsBare("it")`
   and `fieldEdges("it")` — and nothing here prints pay, because no pay in the
   corpus is sourced. */
function CareerStage() {
  const rungs = [
    { id: "data-analitik", label: "Data analyst", note: "0–1 yrs · no degree", x: 120, y: 290 },
    { id: "data-engineer", label: "Data engineer", note: "2–4 yrs", x: 270, y: 200 },
    { id: "ml-muhandis", label: "ML engineer", note: "5+ yrs · degree", x: 420, y: 110 },
  ];
  return (
    <Sheet id="kc">
      <Ink id="kc">
        <path d="M40 372 C170 366 260 330 340 280 S480 186 560 164" />
        <path d="M120 290 C180 262 220 230 270 200 S370 140 420 110" strokeDasharray="3 8" strokeWidth="1.8" />
        {/* briefcase */}
        <rect x="470" y="250" width="86" height="62" rx="8" fill="#fff" />
        <path d="M496 250 v-12 h34 v12 M470 276 H556" />
        {/* laptop, small */}
        <rect x="360" y="286" width="80" height="50" rx="5" fill="#fff" />
        <path d="M350 336 H450 L444 346 H356 Z" fill="#fff" />
        <path d="M374 302 l-8 8 l8 8 M426 302 l8 8 l-8 8 M406 298 l-12 26" strokeWidth="1.6" />
      </Ink>
      {rungs.map((r, i) => (
        <g key={r.id}>
          <circle cx={r.x} cy={r.y} r="12" fill={i === 0 ? GREEN : "#fff"} stroke={i === 0 ? GREEN : INK} strokeWidth="2" />
          <T x={r.x + 20} y={r.y - 4} size={15} weight={600} color={i === 0 ? "#3d7a2e" : INK}>{r.label}</T>
          <T x={r.x + 20} y={r.y + 13} size={11.5} color="#5e6b7c">{r.note}</T>
        </g>
      ))}
      <Note x={40} y={62}>what the job is like, before you choose the degree</Note>
    </Sheet>
  );
}

/* ══ 7 · Speaking practice ═════════════════════════════════════════════════
   `/examiner-room` — the examiner's question in one bubble, the reader's
   answer in the other as a spoken waveform, and the Part 2 cue card with its
   one-minute timer. */
function SpeakingStage() {
  const wave = [8, 16, 26, 14, 30, 20, 34, 18, 24, 12, 28, 16, 22, 10, 18, 8];
  return (
    <Sheet id="ks">
      <Ink id="ks">
        <path d="M60 70 H330 a14 14 0 0 1 14 14 V150 a14 14 0 0 1 -14 14 H110 L84 188 L88 164 H60 a14 14 0 0 1 -14 -14 V84 a14 14 0 0 1 14 -14 Z" fill="#fff" />
        <path d="M270 196 H530 a14 14 0 0 1 14 14 V262 a14 14 0 0 1 -14 14 H510 L514 300 L488 276 H270 a14 14 0 0 1 -14 -14 V210 a14 14 0 0 1 14 -14 Z" fill="#fff" />
        <g transform="rotate(-5 150 300)">
          <rect x="60" y="240" width="190" height="120" rx="6" fill="#fff" />
          <path d="M78 300 H220 M78 318 H200 M78 336 H212" strokeWidth="1.4" />
        </g>
        <circle cx="498" cy="104" r="34" fill="#fff" />
        <path d="M498 104 V82 M488 64 h20" />
      </Ink>
      <path d="M498 70 A34 34 0 0 1 532 104" fill="none" stroke={GREEN} strokeWidth="4" strokeLinecap="round" />
      {wave.map((h, i) => (
        <rect key={i} x={290 + i * 14} y={236 - h / 2} width="6" height={h} rx="3" fill={GREEN} />
      ))}
      <T x={66} y={104} size={12} color="#5e6b7c">Examiner</T>
      <T x={66} y={130} size={16} weight={500}>Let&rsquo;s talk about your hometown.</T>
      <T x={66} y={150} size={16} weight={500}>What do you like most about it?</T>
      <g transform="rotate(-5 150 300)">
        <T x={78} y={266} size={10.5} color="#5e6b7c">Part 2 · cue card</T>
        <T x={78} y={286} size={13} weight={600}>Describe a place you love</T>
      </g>
      <T x={498} y={110} size={14} anchor="middle" weight={600}>1:00</T>
      <Note x={286} y={336}>the examiner asks,</Note>
      <Note x={286} y={356}>you answer out loud</Note>
    </Sheet>
  );
}

/* ══ 8 · Podcast room ══════════════════════════════════════════════════════
   `/podcast` — a BBC Learning English episode playing, the transcript beside
   it with the line being spoken marked in green, the rest waiting. */
function PodcastStage() {
  const lines = [
    { t: "Hello and welcome to 6 Minute English.", on: false },
    { t: "Today we are talking about sleep —", on: true },
    { t: "why we need it, and why so many of us", on: false },
    { t: "don't get enough of it.", on: false },
  ];
  return (
    <Sheet id="kp">
      <Ink id="kp">
        <path d="M70 240 C70 130 220 130 220 240" strokeWidth="2.6" />
        <rect x="52" y="220" width="40" height="72" rx="16" fill="#fff" />
        <rect x="198" y="220" width="40" height="72" rx="16" fill="#fff" />
        <rect x="270" y="80" width="290" height="230" rx="10" fill="#fff" />
        <path d="M270 120 H560" />
        <circle cx="300" cy="278" r="14" fill="#fff" />
        <path d="M296 271 L306 278 L296 285 Z" fill={INK} />
        <path d="M326 278 H540" />
      </Ink>
      <path d="M326 278 H420" stroke={GREEN} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="420" cy="278" r="5" fill={GREEN} />
      <T x={286} y={106} size={12} color="#5e6b7c">BBC Learning English</T>
      {lines.map((l, i) => (
        <g key={i}>
          {l.on ? <rect x="280" y={140 + i * 28} width="264" height="24" rx="5" fill="#eef8e4" /> : null}
          <T x={288} y={157 + i * 28} size={13} weight={l.on ? 600 : 400} color={l.on ? "#3d7a2e" : INK}>
            {l.t}
          </T>
        </g>
      ))}
      <Note x={40} y={350}>real audio, the transcript moving with it</Note>
    </Sheet>
  );
}

/* ══ 9 · Lessons ═══════════════════════════════════════════════════════════
   `/courses` — the three shelves standing up (the course names are the
   sidebar's own), one of them open on a lesson with its exercise below. */
function LessonsStage() {
  const spines = ["IELTS Lessons", "Mindset", "Career & Majors"];
  return (
    <Sheet id="kl">
      <Ink id="kl">
        <path d="M40 320 H300" />
        {spines.map((_, i) => (
          <rect key={i} x={60 + i * 62} y={120 + i * 14} width="52" height={200 - i * 14} rx="4" fill="#fff" />
        ))}
        <path d="M320 110 C380 98 420 102 450 116 C480 102 520 98 570 110 V320 C520 308 480 312 450 326 C420 312 380 308 320 320 Z" fill="#fff" />
        <path d="M450 116 V326" />
        <path d="M338 186 H430 M338 204 H420 M338 222 H428" strokeWidth="1.4" />
        {[0, 1, 2].map((i) => (
          <rect key={i} x="464" y={160 + i * 40} width="16" height="16" rx="3" fill={i === 0 ? GREEN : "#fff"} stroke={i === 0 ? GREEN : INK} />
        ))}
      </Ink>
      {spines.map((s, i) => (
        <text key={s} x={0} y={0} fontSize="13" fontWeight="600" fill={INK} transform={`translate(${92 + i * 62} ${300}) rotate(-90)`}>
          {s}
        </text>
      ))}
      <path d="M467 168 l3.5 4 l7 -8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <T x={338} y={144} size={11} color="#5e6b7c">IELTS · Lesson 3</T>
      <T x={338} y={166} size={16} weight={600}>Paraphrasing</T>
      {["same meaning", "new words", "check grammar"].map((t, i) => (
        <T key={t} x={486} y={173 + i * 40} size={11.5} color={i === 0 ? "#3d7a2e" : INK} weight={i === 0 ? 600 : 400}>
          {t}
        </T>
      ))}
      <Note x={40} y={368}>a short lesson, then practice straight after</Note>
    </Sheet>
  );
}

/* ══ 10 · Study plan ═══════════════════════════════════════════════════════
   `/planner` — the day page: the countdown and the target at the top, the
   day's route as three timed tasks with the first done, and the month beside
   it with the days already studied in green. */
function PlanStage() {
  const tasks = [
    { t: "Reading · Matching Headings", m: "20 min", done: true },
    { t: "Listening · Part 2", m: "15 min", done: false },
    { t: "Vocabulary review", m: "10 min", done: false },
  ];
  const studied = new Set([0, 1, 2, 4, 5, 7, 8, 9, 10, 11, 14, 15]);
  return (
    <Sheet id="kn">
      <Ink id="kn">
        <rect x="50" y="70" width="300" height="260" rx="10" fill="#fff" />
        <path d="M50 130 H350" />
        {tasks.map((_, i) => (
          <rect key={i} x="70" y={158 + i * 50} width="18" height="18" rx="4" fill={i === 0 ? GREEN : "#fff"} stroke={i === 0 ? GREEN : INK} />
        ))}
        <rect x="390" y="100" width="170" height="170" rx="10" fill="#fff" />
        <path d="M410 90 v20 M540 90 v20" />
      </Ink>
      <path d="M73.5 167 l3.5 4 l7 -8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <T x={70} y={98} size={16} weight={600}>Today</T>
      <T x={70} y={118} size={12} color="#5e6b7c">34 days to exam · target 7.0</T>
      {tasks.map((k, i) => (
        <g key={k.t}>
          <T x={100} y={172 + i * 50} size={13.5} weight={k.done ? 600 : 500} color={k.done ? "#3d7a2e" : INK}>{k.t}</T>
          <T x={332} y={172 + i * 50} size={12} anchor="end" color="#5e6b7c">{k.m}</T>
        </g>
      ))}
      {Array.from({ length: 21 }, (_, d) => (
        <circle key={d} cx={414 + (d % 7) * 20.5} cy={140 + Math.floor(d / 7) * 34} r="7" fill={studied.has(d) ? GREEN : "none"} stroke={studied.has(d) ? GREEN : "#b6c1cc"} strokeWidth="1.4" />
      ))}
      <T x={475} y={128} size={11} anchor="middle" color="#5e6b7c">this month</T>
      <Note x={390} y={310}>miss a day and it</Note>
      <Note x={390} y={330}>re-plans the rest</Note>
    </Sheet>
  );
}

/* ══ 11 · Streak, XP & the daily nudge ═════════════════════════════════════
   `/home`, `/leaderboard`, the Telegram bot — what used to be its own section
   ("What gets you back tomorrow") folded into the list as one area. The week
   of the streak with a freeze covering a missed day, the XP rates in their
   pinned wording, and the morning message in Telegram.

   The two rule lines are quoted exactly as `landing-facts.test.ts` pins them
   against `src/lib/streak.ts`, `session-xp.ts` and `curriculum-core.ts`:
   edit the rates there, not here. */
function HabitStage() {
  const days = ["M", "T", "W", "T", "F", "S", "S"];
  const state = ["done", "done", "done", "freeze", "done", "done", "today"];
  return (
    <Sheet id="kh">
      <Ink id="kh">
        {/* phone */}
        <rect x="400" y="60" width="150" height="280" rx="22" fill="#fff" />
        <path d="M455 76 h40" />
        <path d="M416 150 H530 a8 8 0 0 1 8 8 V232 a8 8 0 0 1 -8 8 H428 L414 252 L416 240 a8 8 0 0 1 -8 -8 V158 a8 8 0 0 1 8 -8 Z" fill="#fff" />
      </Ink>
      {days.map((d, i) => {
        const s = state[i];
        const x = 70 + i * 44;
        return (
          <g key={i}>
            <T x={x} y={104} size={11} anchor="middle" color="#5e6b7c">{d}</T>
            <circle cx={x} cy={130} r="15" fill={s === "done" ? GREEN : "#fff"} stroke={s === "done" ? GREEN : s === "freeze" ? "#6aa9e0" : INK} strokeWidth="2" strokeDasharray={s === "today" ? "4 4" : undefined} />
            {s === "done" ? <path d={`M${x - 5} 130 l3.5 4 l7 -8`} fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /> : null}
            {s === "freeze" ? (
              <path d={`M${x} 120 V140 M${x - 9} 125 L${x + 9} 135 M${x - 9} 135 L${x + 9} 125`} fill="none" stroke="#6aa9e0" strokeWidth="1.8" strokeLinecap="round" />
            ) : null}
          </g>
        );
      })}
      <T x={55} y={186} size={13} weight={600}>One problem a day · a freeze bridges up to two</T>
      <T x={55} y={214} size={13} weight={600}>Exam 5 XP a correct answer · Drill 3 XP · Lesson 25 XP</T>
      <T x={416} y={132} size={11} color="#5e6b7c">Imora bot · 08:00</T>
      <T x={426} y={176} size={12.5} weight={600}>Good morning!</T>
      <T x={426} y={196} size={12}>34 days to exam</T>
      <T x={426} y={214} size={12}>Today: 2 tasks</T>
      <T x={426} y={232} size={12} color="#3d7a2e">Open the route →</T>
      <Note x={55} y={290}>the thing that gets you back tomorrow</Note>
      <Ink id="kh">
        <path d="M300 280 C340 270 366 250 392 222" strokeWidth="1.6" />
        <path d="M382 224 l11 -3 l-2 11" strokeWidth="1.6" />
      </Ink>
    </Sheet>
  );
}

/* ══ 12 · Country packages ═════════════════════════════════════════════════
   `/admission` packages — a shelf of country courses, one open on its lesson
   with the progress through it drawn in green. */
function PackagesStage() {
  const books = ["Germany", "Italy", "South Korea", "Türkiye"];
  return (
    <Sheet id="kk">
      <Ink id="kk">
        {books.map((_, i) => (
          <g key={i} transform={`rotate(${-5 + i * 3} ${96 + i * 80} 250)`}>
            <rect x={60 + i * 80} y="160" width="76" height="130" rx="8" fill="#fff" />
            <path d={`M${72 + i * 80} 270 H${124 + i * 80}`} strokeWidth="1.4" />
          </g>
        ))}
        <rect x="376" y="60" width="200" height="130" rx="10" fill="#fff" />
        <path d="M396 160 H556" />
      </Ink>
      {books.map((b, i) => (
        <g key={b} transform={`rotate(${-5 + i * 3} ${96 + i * 80} 250)`}>
          <T x={98 + i * 80} y={186} size={11.5} anchor="middle" weight={600}>{b}</T>
        </g>
      ))}
      <path d="M396 160 H486" stroke={GREEN} strokeWidth="3.5" strokeLinecap="round" />
      <T x={396} y={90} size={11} color="#5e6b7c">Germany track · Lesson 9 of 14</T>
      <T x={396} y={118} size={15} weight={600}>Statement of purpose</T>
      <T x={396} y={140} size={12} color="#5e6b7c">What the committee reads first</T>
      <Note x={60} y={350}>how to apply, country by country</Note>
    </Sheet>
  );
}

/* ── The six areas ─────────────────────────────────────────────────────────
   The stages are the variety — a stepper, a gauge, a fan, a plan, a screen,
   a plot — and six of *those* in one template is a set, not a stamp.

   `body` is ONE sentence naming what is inside the area. No figures: Pillars
   owns the counts, and a stage is an illustration rather than a statistic. */
const FEATURES: {
  title: string;
  body: string;
  /** What a screen reader is told the stage shows. */
  label: string;
  /** Outline icon beside the title — the journey list's vocabulary. */
  icon: React.ComponentType<{ size?: number; weight?: "light"; className?: string }>;
  stage: React.ReactNode;
}[] = [
  {
    title: "Mock Exams",
    body: "Full Listening, Reading, Writing and Speaking papers on the same screen you will sit in front of on test day.",
    label: "The computer-delivered exam screen, mid-paper",
    icon: Exam,
    stage: <ExamStage />,
  },
  {
    /* The body names all four sections because nothing else on the page does.
       Pillars sells drills as "2,700+ drills cut by question type" and its
       "4 skills" chip is about *marking* — so a reader met a drills card
       describing a listening plan, then a card titled "Writing & Speaking
       Marking", and reasonably concluded the productive skills are graded but
       never drilled. They are: `/drills/writing` is Task 1 and Task 2 by type,
       `/drills/speaking` is the test's own three parts.

       Each section is named with the unit it is actually cut by rather than
       the four being listed flat — "Writing by task" is true where "Writing by
       question type" is not, and the differing units are themselves the
       evidence that these are four real hubs and not one hub with four
       filters. It does not open on the skill names because card 1 does, and
       two adjacent cards reciting the same four words read as padding.

       Keep `title` and `body` adjacent: `landing-facts.test.ts`
       finds a card by matching the two in sequence, so a comment between
       them drops the card from the inventory and every count in that block
       silently goes one short. */
    title: "Question Drills",
    body: "Every section of the test: Listening and Reading by question type, Writing by task, Speaking by part — with the plan or diagram drawn right there.",
    label: "The drills area: Listening, Reading, Writing and Speaking, each cut into its own types",
    icon: ListChecks,
    stage: <DrillsStage />,
  },
  {
    title: "Writing & Speaking Marking",
    body: "AI marks your essay and your recording, and rewrites the phrase that is costing you the band.",
    label: "A marked essay with its band report",
    icon: PenNib,
    stage: <GradeStage />,
  },
  {
    title: "Speaking Practice",
    body: "The examiner asks and you answer out loud: read a model answer, shadow it, then say it your way.",
    label: "The examiner's question, a spoken answer, and a Part 2 cue card with its timer",
    icon: Microphone,
    stage: <SpeakingStage />,
  },
  {
    title: "Podcast Room",
    body: "Real BBC Learning English episodes, with the transcript following the audio and the new words pulled out.",
    label: "A podcast episode playing beside its transcript, the spoken line marked",
    icon: Headphones,
    stage: <PodcastStage />,
  },
  {
    title: "Roadmap & Vocabulary",
    body: "One IELTS topic at a time in short steps, plus word decks and review games that keep it fresh.",
    label: "A Roadmap unit: steps finished and the next ones waiting",
    icon: Path,
    stage: <RoadmapStage />,
  },
  {
    title: "Lessons",
    body: "Short courses for IELTS, for the mindset that carries you through it, and for choosing a career and a major.",
    label: "Three course shelves, one open on a lesson and its exercise",
    icon: Books,
    stage: <LessonsStage />,
  },
  {
    title: "Study Plan",
    body: "Give it your test date and target band; every morning it hands you the day's route, and re-plans when you miss one.",
    label: "Today's route: the countdown, three timed tasks, and the month's studied days",
    icon: CalendarCheck,
    stage: <PlanStage />,
  },
  {
    title: "Streak, XP & a daily nudge",
    body: "One solved problem keeps the streak alive, a freeze covers a missed day, and a Telegram message each morning says what today holds.",
    label: "A week of the streak with a freeze, the XP rates, and the morning Telegram message",
    icon: Flame,
    stage: <HabitStage />,
  },
  {
    title: "Package Courses",
    body: "A course for each country that walks you through applying there, lesson by lesson.",
    label: "A shelf of country courses, one open on its lesson",
    icon: Suitcase,
    stage: <PackagesStage />,
  },
  {
    title: "Admission Center",
    body: "1-on-1 Strategy sessions on your file, and a Universities list with every fee cited.",
    label: "An application file: documents, the language gate met",
    icon: GraduationCap,
    stage: <AdmissionStage />,
  },
  {
    title: "Career Map",
    body: "Every job in a field, researched: what a day is like, what it needs, and whether AI is coming for it.",
    label: "The career map, with one route drawn across it",
    icon: ChartLineUp,
    stage: <CareerStage />,
  },
];

/**
 * Adds `pillars-live` to the panel a beat after each stage mounts, which is
 * what plays the `.pf-*` reveals in globals.css. Per stage rather than once
 * for the section: the panel swaps its stage in place, and a class set once
 * would leave every stage after the first arriving already at rest.
 *
 * Also reports whether the section is on screen, which is what gates the
 * auto-advance — a carousel turning itself four screens below the reader is
 * work nobody sees, and it would land them on a random card when they arrive.
 */
function useInView<T extends HTMLElement>() {
  const ref = React.useRef<T>(null);
  const [inView, setInView] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, inView };
}

/** How long each area stays up before the list moves on by itself. */
const DWELL_MS = 6500;

/**
 * The one panel: the active area's sketch, full bleed at 3:2 — the journey's
 * panel shape, so the two sections sit on one grid. Keyed on the area, so a
 * switch remounts the sketch and its fade plays again.
 */
function Panel({ f }: { f: (typeof FEATURES)[number] }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const t = requestAnimationFrame(() => el.classList.add("pillars-live"));
    return () => cancelAnimationFrame(t);
  }, []);
  return (
    <div
      ref={ref}
      id="features-panel"
      role="tabpanel"
      aria-label={f.label}
      className="fg-in relative aspect-[3/2] w-full overflow-hidden rounded-[28px] bg-[#fbfcf8] ring-1 ring-[#e6ebe5]"
    >
      {f.stage}
    </div>
  );
}

export function FeatureGrid() {
  const { ref, inView } = useInView<HTMLElement>();
  const [active, setActive] = React.useState(0);
  const [held, setHeld] = React.useState(false);
  const [reduced, setReduced] = React.useState(false);
  const [wide, setWide] = React.useState(true);

  React.useEffect(() => {
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lg = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      setReduced(rm.matches);
      setWide(lg.matches);
    };
    sync();
    rm.addEventListener("change", sync);
    lg.addEventListener("change", sync);
    return () => {
      rm.removeEventListener("change", sync);
      lg.removeEventListener("change", sync);
    };
  }, []);

  /* The list turns itself while the section is on screen, the reader is not
     pointing at it, and they have not asked for less motion. A click stops it
     for good: once someone has chosen a card, moving it out from under them
     is the one thing a carousel must not do. */
  const [chosen, setChosen] = React.useState(false);
  const auto = inView && !held && !reduced && !chosen;
  React.useEffect(() => {
    if (!auto) return;
    const t = window.setTimeout(() => setActive((i) => (i + 1) % FEATURES.length), DWELL_MS);
    return () => window.clearTimeout(t);
  }, [auto, active]);

  const pick = (i: number) => {
    setActive(i);
    setChosen(true);
  };

  return (
    <section id="features" ref={ref} className="scroll-mt-16 bg-white py-16 sm:py-24">
      <div className="container-wide grid gap-10 lg:grid-cols-[5fr_7fr] lg:items-start lg:gap-16">
        <div onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
          <h2 className="max-w-md text-balance text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
            Everything under one login
          </h2>
          <p className="mt-3 max-w-sm text-pretty text-[15.5px] leading-[1.6] text-neutral-500">
            Every part of the app, working from the same account.
          </p>

          <div role="tablist" aria-label="What is inside Imora" className="mt-8">
            {FEATURES.map((f, i) => {
              const on = i === active;
              const Icon = f.icon;
              return (
                <div key={f.title}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={on}
                    aria-controls="features-panel"
                    onClick={() => pick(i)}
                    onFocus={() => setHeld(true)}
                    onBlur={() => setHeld(false)}
                    className={`w-full py-2.5 text-left transition-colors duration-300 ${
                      on ? "text-neutral-950" : "text-neutral-400 hover:text-neutral-600"
                    }`}
                  >
                    <span className="flex items-center gap-4">
                      <Icon size={28} weight="light" className="shrink-0" />
                      <span className="text-[clamp(1.2rem,1.9vw,1.6rem)] font-medium leading-[1.2] tracking-[-0.02em]">
                        {f.title}
                      </span>
                    </span>
                    <span
                      className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out ${
                        on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                      }`}
                    >
                      <span className="overflow-hidden">
                        <span className="block max-w-[30rem] pl-[44px] pt-2 text-[15px] leading-[1.6] text-neutral-500">
                          {f.body}
                        </span>
                        {/* The dwell, drawn: a hairline that fills while this
                            area is up, so the reader can see the list is
                            about to move rather than being surprised by it. */}
                        <span className="ml-[44px] mt-3 block h-[2px] max-w-[30rem] overflow-hidden rounded-full bg-neutral-100">
                          {on && auto ? (
                            <span
                              key={active}
                              className="fg-dwell block h-full rounded-full bg-[var(--green)]"
                              style={{ animationDuration: `${DWELL_MS}ms` }}
                            />
                          ) : null}
                        </span>
                      </span>
                    </span>
                  </button>
                  {/* Below `lg` the panel opens under its own row, so a phone
                      reads the list as an accordion with pictures. */}
                  {!wide && on ? (
                    <div className="pb-4 pt-2">
                      <Panel key={f.title} f={f} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky: the list is taller than the panel, so the panel rides
            beside it while the reader moves down the rows. */}
        {wide ? (
          <div className="sticky top-[calc(50vh-210px)] mt-[118px]">
            <Panel key={FEATURES[active].title} f={FEATURES[active]} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
