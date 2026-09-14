"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CaretDown,
  Compass as CompassIcon,
  GraduationCap,
  SlidersHorizontal,
  Sparkle,
} from "@phosphor-icons/react";

import { ACTION, BoardShell, BriefLayout, GHOST } from "@/components/drills/productive/shell";
import { LangSwitch, useKasbLang } from "@/components/kasb/lang-switch";
import { clusterOf, say, type ClusterSlug, type Lang } from "@/data/majors/layout";
import {
  CONSTRAINT_CARDS,
  INTEREST_CARDS,
  SUBJECT_CARDS,
  SUBJECT_CHOICES,
  VALUE_LABEL,
  VALUE_PROMPT,
} from "@/data/majors/quiz";
import { SCENE_CHOICES } from "@/data/kasb/quiz";
import type { MajorAvailability } from "@/lib/majors/availability";
import {
  FACET_IDS,
  VALUE_BLOCKS,
  emptyAnswers,
  type MajorAnswers,
} from "@/lib/majors/quiz-model";
import {
  MAX_ITEMS,
  WARMUP,
  canFinish,
  nextCard,
  totalAnswered,
  type Channel,
  type DeckItem,
} from "@/lib/majors/quiz-deck";
import { readRack } from "@/lib/majors/rack";
import { cn } from "@/lib/utils";
import {
  allowedMajors,
  decodeMajors,
  deckRng,
  encodeMajors,
  seedFromCareer,
} from "@/lib/majors/quiz-core";
import { Rack } from "./rack";
import { MajorsResult } from "./result";

const COPY = {
  eyebrow: { uz: "Yoʻnalish testi", en: "Majors quiz" },
  title: { uz: "Qaysi yoʻnalish seniki?", en: "Which major is yours?" },
  blurb: {
    uz: "Savollar javoblaringga qarab tanlanadi, shuning uchun test qisqa. Hech qanday roʻyxatdan oʻtish shart emas.",
    en: "The questions are chosen from your answers as you go, so it stays short. No sign-up.",
  },
  start: { uz: "Boshlash", en: "Start" },
  tip: {
    uz: "Toʻgʻri javob yoʻq — faqat sen bor.",
    en: "There are no right answers here, only yours.",
  },
  back: { uz: "Ortga", en: "Back" },
  finish: { uz: "Shu yerda tugatish", en: "Finish here" },
  seeded: {
    uz: "Kasb testidagi javoblaring hisobga olindi — qiziqish savollari qisqardi.",
    en: "Your career-quiz answers carried over, so the interest questions are fewer.",
  },
  boardTitle: { uz: "Yoʻnalish testi", en: "Majors quiz" },
  rack: { uz: "Sohalar", en: "Fields" },
  closest: { uz: "Hozircha yaqinroq", en: "Leaning toward" },
} as const;

/**
 * How many of the eighty-five are still on offer, once the constraints have
 * been answered. The same sentence the result screen prints, and deliberately
 * the *only* place the constraint cards are reported: they say what a reader
 * can reach, never what suits them, so they belong under the rack rather than
 * in it. See `lib/majors/rack.ts`.
 */
const SURVIVORS = {
  uz: (n: number, total: number) => `${total} tadan ${n} tasi shartlaringga mos`,
  en: (n: number, total: number) => `${n} of ${total} still fit your conditions`,
} as const;

/**
 * Before this the rack fills but says nothing out loud.
 *
 * `WARMUP` is the deck's own boundary: six fixed interest items, one per
 * Holland type, answered before any card is chosen adaptively — which is the
 * first moment the profile has a shape rather than a handful of points. Naming
 * a field earlier is cheap to do and expensive to be wrong about: a machine
 * that announces "Health" on card three and "Business" on card five has told
 * the reader it is guessing.
 */
const NAME_AFTER = WARMUP.length;

/** Card chrome per channel. A new kind is a row here, not a branch. */
const KIND = {
  constraint: { tint: "bg-blue/10", text: "text-blue", Icon: SlidersHorizontal },
  interest: { tint: "bg-primary/10", text: "text-primary", Icon: CompassIcon },
  subject: { tint: "bg-gold/10", text: "text-gold", Icon: GraduationCap },
  value: { tint: "bg-coral/10", text: "text-coral", Icon: Sparkle },
} as const;

type Phase = "brief" | "play" | "done";

/**
 * The deck.
 *
 * Its state is held twice on purpose — in React state for rendering and in refs
 * for the keyboard handler — which is the lesson `/kasb/test` records: the
 * `keydown` listener is attached once per phase, and a state-only version
 * closed over a stale index and dropped keystrokes.
 *
 * Unlike the career deck, **the card order is not fixed**. `nextCard` chooses
 * it from what has been answered so far, seeded by `deckRng` from those same
 * answers, so the deck is a pure function of the run: a re-render can never
 * deal a different card under a finger.
 */
export function MajorsQuizClient({
  availability,
}: {
  availability: Record<string, MajorAvailability>;
}) {
  const lang = useKasbLang();
  const t = useCallback((k: keyof typeof COPY) => say(COPY[k], lang), [lang]);

  const [phase, setPhase] = useState<Phase>("brief");
  const [constraints, setConstraints] = useState<(number | null)[]>(
    CONSTRAINT_CARDS.map(() => null),
  );
  const [answers, setAnswers] = useState<MajorAnswers>(emptyAnswers);
  const [history, setHistory] = useState<Channel[]>([]);
  const [seeded, setSeeded] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [stripOpen, setStripOpen] = useState(true);

  const constraintsRef = useRef(constraints);
  const answersRef = useRef(answers);
  const historyRef = useRef(history);

  /* Read the address bar once on mount, not through `useSearchParams` — that
     hook would opt this whole route out of static rendering, and this page is
     the top of the funnel. `?y=` resumes a majors run; `?j=` carries a career
     result, whose twenty-four interest answers are the same items this deck
     asks, so they seed the channel instead of being asked again. */
  /* eslint-disable react-hooks/set-state-in-effect -- reading the address bar
     on mount is exactly what this effect is for; there is no render-time source
     for it that does not opt the route out of static rendering. */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const resumed = decodeMajors(params.get("y"));
    if (resumed) {
      constraintsRef.current = resumed.constraints;
      answersRef.current = resumed.answers;
      setConstraints(resumed.constraints);
      setAnswers(resumed.answers);
      setCode(params.get("y"));
      setPhase("done");
      return;
    }
    const fromCareer = seedFromCareer(params.get("j"));
    if (fromCareer) {
      answersRef.current = fromCareer;
      setAnswers(fromCareer);
      setSeeded(true);
    }
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const constraintStep = constraints.findIndex((v) => v === null);
  const onConstraints = constraintStep >= 0;

  const allowed = useMemo(
    () => (onConstraints ? null : allowedMajors(constraints.map((v) => v ?? 0))),
    [constraints, onConstraints],
  );

  /** The card on screen. Recomputed from the answers, never stored. */
  const card = useMemo<DeckItem | null>(() => {
    if (onConstraints) return null;
    const flat = constraints.map((v) => v ?? 0);
    const next = nextCard(answers, allowed, history, deckRng(flat, answers));
    return next?.item ?? null;
  }, [onConstraints, constraints, answers, allowed, history]);

  const answered = totalAnswered(answers);

  /* The instrument's reading. Same inputs as `card` above, so this is a second
     pass over the same posterior — cheap next to `nextCard`, which scores every
     candidate answer against it, and worth having separate: the deck asks what
     to deal, the rack asks what has been learned. */
  const rack = useMemo(() => readRack(answers, allowed), [answers, allowed]);
  const named = !onConstraints && answered >= NAME_AFTER;
  const leadName = named && rack.lead ? say(clusterOf(rack.lead).name, lang) : null;

  const finish = useCallback(
    (final: MajorAnswers, flat: number[]) => {
      const next = encodeMajors(flat, final);
      setCode(next);
      setPhase("done");
      const url = new URL(window.location.href);
      url.searchParams.set("y", next);
      url.searchParams.delete("j");
      // `replaceState`, not a router navigation: the result is already in hand
      // and a soft nav would remount the whole board to show it.
      window.history.replaceState(null, "", url);
    },
    [],
  );

  const answer = useCallback(
    (value: number) => {
      if (onConstraints) {
        const next = [...constraintsRef.current];
        next[constraintStep] = value;
        constraintsRef.current = next;
        setConstraints(next);
        return;
      }
      if (!card) return;
      const next: MajorAnswers = {
        ...answersRef.current,
        [card.channel]: answersRef.current[card.channel].map((v, i) =>
          i === card.index ? value : v,
        ),
      };
      answersRef.current = next;
      historyRef.current = [...historyRef.current, card.channel];
      setAnswers(next);
      setHistory(historyRef.current);

      const flat = constraintsRef.current.map((v) => v ?? 0);
      const more = nextCard(next, allowed, historyRef.current, deckRng(flat, next));
      if (!more) finish(next, flat);
    },
    [onConstraints, constraintStep, card, allowed, finish],
  );

  const options = useMemo(() => {
    if (onConstraints) return CONSTRAINT_CARDS[constraintStep].options;
    if (!card) return [];
    if (card.channel === "interest") return SCENE_CHOICES;
    if (card.channel === "subject") return SUBJECT_CHOICES;
    return VALUE_BLOCKS[card.index].map((v) => VALUE_LABEL[v]);
  }, [onConstraints, constraintStep, card]);

  /* Number keys, attached once per phase. The handler reads refs rather than
     state for the reason the career deck's header records. */
  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= options.length) {
        e.preventDefault();
        answer(n - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, options.length, answer]);

  if (phase === "brief") {
    return (
      <BoardShell
        back="/majors"
        backLabel={t("back")}
        dot="bg-primary"
        title={t("boardTitle")}
        srTitle={t("title")}
        badge={<LangSwitch lang={lang} />}
      >
        <BriefLayout
          eyebrow={t("eyebrow")}
          eyebrowClass="text-primary"
          title={t("title")}
          blurb={t("blurb")}
          extra={
            seeded ? (
              <p className="rounded-xl border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-sm text-foreground">
                {t("seeded")}
              </p>
            ) : undefined
          }
          action={
            <button type="button" className={ACTION} onClick={() => setPhase("play")}>
              {t("start")}
            </button>
          }
          tip={t("tip")}
          tipClass="text-muted"
        />
      </BoardShell>
    );
  }

  if (phase === "done") {
    return (
      <MajorsResult
        constraints={constraints.map((v) => v ?? 0)}
        answers={answers}
        code={code}
        availability={availability}
        lang={lang}
      />
    );
  }

  const kind = KIND[onConstraints ? "constraint" : (card?.channel ?? "interest")];
  const prompt = onConstraints
    ? say(CONSTRAINT_CARDS[constraintStep].text, lang)
    : card?.channel === "interest"
      ? say(INTEREST_CARDS[card.index].text, lang)
      : card?.channel === "subject"
        ? say(SUBJECT_CARDS[card.index].text, lang)
        : say(VALUE_PROMPT, lang);

  // Against `MAX_ITEMS` plus the constraints, so the bar can only move forward
  // even though the deck decides its own length as it goes.
  const done = (constraints.filter((v) => v !== null).length + answered);
  const progress = Math.min(100, (done / (CONSTRAINT_CARDS.length + MAX_ITEMS)) * 100);

  return (
    <BoardShell
      back="/majors"
      backLabel={t("back")}
      dot="bg-primary"
      title={t("boardTitle")}
      /* The *deck*'s length, not the corpus's. It read "0 dan 85" — the number
         of majors — which promises eighty-five questions to a reader about to
         answer nineteen. `MAX_ITEMS` is a ceiling the deck usually stops well
         short of, so this is an upper bound rather than a target, which is the
         honest shape for a quiz that decides its own length. */
      subtitle={`${done} / ${CONSTRAINT_CARDS.length + MAX_ITEMS}`}
      srTitle={t("title")}
      badge={<LangSwitch lang={lang} />}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="h-1 shrink-0 bg-border/50" aria-hidden>
          <div
            className="h-full bg-primary transition-[width] duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <RackStrip
          levels={rack.levels}
          survivors={rack.survivors}
          left={rack.left}
          corpus={rack.corpus}
          lang={lang}
          live={!onConstraints && answered > 0}
          lead={named ? rack.lead : null}
          leadName={leadName}
          showSurvivors={!onConstraints}
          open={stripOpen}
          onToggle={() => setStripOpen((o) => !o)}
        />

        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-5 py-8">
          <div className="flex items-start gap-3">
            <span
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${kind.tint} ${kind.text}`}
              aria-hidden
            >
              <kind.Icon size={18} weight="bold" />
            </span>
            <p className="text-lg font-semibold leading-snug tracking-tight">{prompt}</p>
          </div>

          {card?.channel === "subject" && (
            <p className="-mt-3 text-sm text-muted">
              {say(
                { uz: "Bu fandan oʻzingni qanday baholaysan?", en: "How do you rate yourself in this?" },
                lang,
              )}
            </p>
          )}

          <div className={`grid gap-2.5 ${options.length === 4 && !onConstraints && card?.channel === "interest" ? "sm:grid-cols-2" : "grid-cols-1"}`}>
            {options.map((option, i) => (
              <button
                key={i}
                type="button"
                onClick={() => answer(i)}
                className="rounded-xl border border-border bg-background/60 px-4 py-3 text-left text-sm font-semibold transition-colors hover:border-primary/50 hover:bg-primary/5"
              >
                {say(option, lang)}
              </button>
            ))}
          </div>

          {!onConstraints && canFinish(answers, allowed) && (
            <button
              type="button"
              className={`${GHOST} self-end`}
              onClick={() => finish(answers, constraints.map((v) => v ?? 0))}
            >
              {t("finish")}
            </button>
          )}
        </div>
      </div>
    </BoardShell>
  );
}

/**
 * The rack, folded above the question.
 *
 * `/kasb/test`'s `CompassStrip` is the parent, and the two things it learned
 * carry over unchanged. It **collapses**, because the instrument and the
 * question share one pane and on a short laptop window an always-open strip
 * pushes the thing being asked below the fold. And the two caption slots are
 * **held open** whether or not they have anything in them, so the field being
 * named on card six does not shove the question down the screen mid-run.
 *
 * What is new is that there are two captions rather than one, and they answer
 * different halves of the deck. The survivors line is the constraint cards'
 * only report — it appears the moment the last one is answered and then never
 * moves again. The leader line is the rack's, and it says nothing until the
 * warm-up is done.
 */
function RackStrip({
  levels,
  survivors,
  left,
  corpus,
  lang,
  live,
  lead,
  leadName,
  showSurvivors,
  open,
  onToggle,
}: {
  levels: number[];
  survivors: number[];
  left: number;
  corpus: number;
  lang: Lang;
  live: boolean;
  lead: ClusterSlug | null;
  leadName: string | null;
  showSurvivors: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted"
      >
        <span>{say(COPY.rack, lang)}</span>
        <CaretDown
          size={14}
          weight="bold"
          className={cn("transition-transform", open && "rotate-180")}
        />
      </button>
      {/* One centred block. The captions are measured against the bench rather
          than the strip (`.mq-gauge`): a line running wider than the instrument
          it reports on reads as a second object. */}
      <div className={cn("px-4 pb-3", !open && "hidden")}>
        <div className="mq-rack-box mx-auto flex flex-col items-center gap-2">
          <div className="w-full">
            <Rack levels={levels} survivors={survivors} lang={lang} live={live} lead={lead} />
          </div>
          <p className="mq-gauge h-4 text-center text-xs leading-4 text-muted/80">
            {showSurvivors && SURVIVORS[lang](left, corpus)}
          </p>
          <p className="mq-gauge h-4 text-center text-xs leading-4">
            {leadName && (
              <>
                <span className="text-muted/70">{say(COPY.closest, lang)}: </span>
                <span className="font-semibold text-foreground">{leadName}</span>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

export { FACET_IDS };
