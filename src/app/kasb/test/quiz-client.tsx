"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  Compass as CompassIcon,
  Function as FunctionIcon,
  Funnel,
  Percent,
  ShieldCheck,
  SlidersHorizontal,
  SquaresFour,
} from "@phosphor-icons/react";

import {
  ACTION,
  BoardShell,
  BriefLayout,
  BriefRow,
} from "@/components/drills/productive/shell";
import { LangSwitch, useKasbLang } from "@/components/kasb/lang-switch";
import { FIELDS } from "@/data/kasb/fields";
import { fieldCopy } from "@/data/kasb/field-copy";
import { say, type Bilingual, type Lang } from "@/data/kasb/layout";
import {
  CARDS,
  FACETS,
  FIELD_RIASEC,
  SCENE_CHOICES,
  type AreasCard,
  type QuizCard,
  type RiasecType,
} from "@/data/kasb/quiz";
import {
  CARD_COUNT,
  canFinishEarly,
  compassPoint,
  decodeAnswers,
  encodeAnswers,
  hollandCode,
  rankFields,
  riasecProfile,
  type Answers,
} from "@/lib/kasb/quiz-core";
import { cn } from "@/lib/utils";

import { Compass } from "./compass";
import { QuizResult } from "./result";

/**
 * The career quiz.
 *
 * `/kasb` is 887 plates across 55 fields, which is the right size for a map
 * and the wrong size for a first visit: a stranger cannot browse their way to
 * an answer. This is the two-minute way in — and it is the cheapest page on
 * the site to reach on purpose, with no account, no gate and no round trip
 * until the last card.
 *
 * **It is a drill, structurally, so it wears the drill's chrome.** Brief,
 * play, receipt; a pinned strip at the top holding the thing being worked on
 * and the question centred below it. Those components are the real ones from
 * `components/drills/productive/shell` — `BoardShell`, `BriefLayout` and
 * `ReceiptLayout` were split out of the drill board so this screen could use
 * them rather than imitate them. What the quiz cannot borrow is
 * `ProductiveKind`: it is not a Writing or Speaking drill, has no criterion or
 * grade, and its receipt must not write a practice session.
 *
 * **The URL is the only place a result is stored.** Finishing rewrites the
 * address to carry the answer code, so a refresh, a bookmark and a forwarded
 * link all rebuild the same page — and nothing about a stranger who has not
 * signed up is written anywhere. `window.location` rather than
 * `useSearchParams`, which would opt this route out of static rendering; the
 * brief is what search indexes and it must stay static.
 */

const COPY = {
  board: { uz: "Kasb testi", en: "Career quiz" },
  boardSub: { uz: "Qaysi kasb senga mos", en: "Which career fits you" },
  minutes: { uz: "3 daqiqa", en: "3 minutes" },
  eyebrow: { uz: "Kasb · Yoʻnalish", en: "Career · Direction" },
  title: { uz: "Qaysi kasb senga mos?", en: "Which career fits you?" },
  /**
   * Counted, not typed. This said "Twenty-seven" for as long as the deck had
   * twenty-eight cards — the areas card was added and the sentence that
   * promises the reader how long this takes was not.
   */
  blurb: {
    uz: `${CARD_COUNT} ta savol, uch daqiqa. 823 ta ishdan senga eng yaqin oltitasi.`,
    en: `${CARD_COUNT} questions, three minutes. The six jobs, out of 823, closest to you.`,
  },
  tip: { uz: "Nom emas — kun tanlanadi.", en: "You are choosing a day, not a title." },
  start: { uz: "Boshlash", en: "Start" },
  back: { uz: "Orqaga", en: "Back" },
  backToMap: { uz: "Kasb yoʻllariga qaytish", en: "Back to career paths" },
  compass: { uz: "Kompas", en: "Compass" },
  closest: { uz: "Hozircha eng yaqin", en: "Closest so far" },
  sceneKind: { uz: "Qaysi kun seniki", en: "Which day is yours" },
  pickKind: { uz: "Sening sharting", en: "Your constraint" },
  areasKind: { uz: "Sohalarni tanla", en: "Pick your areas" },
  areasNext: { uz: "Davom etish", en: "Continue" },
  seeResult: { uz: "Natijani koʻrish", en: "See my result" },
  failed: {
    uz: "Natijani ochib boʻlmadi. Testni qaytadan topshirib koʻring.",
    en: "That result could not be opened. Try taking the quiz again.",
  },
  how: { uz: "Bu qanday hisoblanadi?", en: "How this is worked out" },
} as const;

/**
 * How the quiz decides, stated on the brief itself.
 *
 * A stranger is being asked to hand over three minutes and then believe six
 * plates, and the honest reason to believe them is that this is a published
 * instrument scored by a stated method rather than a personality quiz with a
 * confident voice. So the method is on the page and not only in these files:
 * the model it runs on, what the arithmetic actually asks, that the
 * constraints *remove* jobs instead of docking points, what the percentage is
 * and is not, and that nothing is kept.
 *
 * **Folded shut, one line high.** The thing to do on this screen is start, so
 * the method must not stand between the blurb and the button as five
 * paragraphs; a reader who wants it opens it. `BriefLayout`'s `foldRows` is
 * the same `<details>` a drill brief folds its own rows behind.
 *
 * **Counted, not typed** — the blurb above learned this the hard way. The
 * field and facet counts come off the corpus, so a field added to
 * `FIELD_RIASEC` cannot leave this paragraph claiming the old number.
 */
const FIELD_COUNT = Object.keys(FIELD_RIASEC).length;
const FACET_COUNT = FACETS.length;

const HOW: ReadonlyArray<{
  icon: ReactNode;
  label: Bilingual;
  text: Bilingual;
}> = [
  {
    icon: <CompassIcon size={16} weight="bold" />,
    label: { uz: "Model", en: "The model" },
    text: {
      uz: `Savollar Hollandning RIASEC modeli ustida ishlaydi — oltita qiziqish turi va ular ostidagi ${FACET_COUNT} ta tor qiziqish, har biriga bitta sahna. Shu model AQSh Mehnat vazirligining O*NET Interest Profiler testi ostida ham turadi. Javob berayotganda koʻrinadigan kompas — oʻsha modelning ikki oʻqi: Odamlar–Narsalar va Maʼlumot–Gʻoyalar.`,
      en: `The deck runs on Holland's RIASEC model — six interest types and the ${FACET_COUNT} narrower interests beneath them, one scene each. It is the model underneath the U.S. Department of Labor's O*NET Interest Profiler. The compass you watch while answering is that same model on its two standard axes: People–Things and Data–Ideas.`,
    },
  },
  {
    icon: <FunctionIcon size={16} weight="bold" />,
    label: { uz: "Hisob", en: "The arithmetic" },
    text: {
      uz: `Har bir javob ball emas, dalil. Dastur ${FIELD_COUNT} ta soha uchun bitta savolga hisob chiqaradi: shu javoblarni bergan odam qaysi sohadan chiqishi ehtimolliroq. Sohalarni bir-biridan ajratadigan savol koʻproq vazn oladi, hamma bir xil javob beradigani deyarli hech narsani surmaydi. Umuman baland javob berish odati ham modelga kiritilib, natijadan chiqarib tashlanadi — javoblaringizning shakli hisoblanadi, balandligi emas.`,
      en: `An answer is evidence, not a point. For all ${FIELD_COUNT} fields the engine works out one thing: how likely each is to be the field these answers came from. An item that separates fields carries weight; one everybody answers the same way barely moves anything. How high you answer in general is modelled too, and taken back out — the shape of your answers counts, not the level.`,
    },
  },
  {
    icon: <Funnel size={16} weight="bold" />,
    label: { uz: "Shartlaringiz", en: "Your constraints" },
    text: {
      uz: "Yoʻnalish, oʻqish muddati, ingliz tili va tanlagan sohalaringiz balldan ayirmaydi — mos kelmagan ishni roʻyxatdan butunlay olib tashlaydi. Olti yil oʻqishga imkoni yoʻq odam uchun olti yillik ish «biroz yomonroq variant» emas, umuman variant emas. Shu shartlar bilan yetarli ish qolmasa, ular bittalab yumshatiladi va kartochka qaysi shart yumshatilganini oʻzi aytadi.",
      en: "Route, study length, English and the areas you picked do not dock points — they take a job off the list. For someone who cannot study for six years, a six-year job is not a slightly worse match; it is not a match. If too few jobs are left, the constraints are relaxed one at a time, and the card says which one it had to relax.",
    },
  },
  {
    icon: <Percent size={16} weight="bold" />,
    label: { uz: "Foiz nimani bildiradi", en: "What the figure means" },
    text: {
      uz: "Kartochkadagi foiz — javoblaringiz shu sohaga qanchalik oʻxshashi, 55–96 oraligʻiga keltirilgan. Bu ehtimollik emas va baho emas. Oltita ish — oʻrganib koʻrish uchun roʻyxat, hukm emas; har biri xaritadagi oʻz plitasiga olib boradi.",
      en: "The figure on a card is how closely your answers look like that field, rescaled onto a 55–96 range. It is not a probability and not a grade. The six jobs are a shortlist to look into, not a verdict — each one opens its own plate on the map.",
    },
  },
  {
    icon: <ShieldCheck size={16} weight="bold" />,
    label: { uz: "Maxfiylik", en: "Privacy" },
    text: {
      uz: "Hech narsa saqlanmaydi. Javoblaringiz manzil satriga kodlanadi, shuning uchun havolani ulashish — natijani ulashish, va ochish uchun akkaunt kerak emas.",
      en: "Nothing is stored. Your answers are packed into the address bar, so sharing the link is sharing the result — and opening one needs no account.",
    },
  },
];

/** Answers held mid-quiz: `null` until the card is dealt with. */
type Draft = ReadonlyArray<number | null>;

const BLANK: Draft = CARDS.map(() => null);

/**
 * An unanswered card as the **share code** reads it.
 *
 * The code packs a fixed number of values and has no way to write "not
 * answered", so a deck sent early has to put something in the gap; choice 1
 * ("Unchamas") is the mildest thing available.
 *
 * **Nothing scores this.** The compass and the running leader read `draft`
 * directly, nulls and all — see `DraftAnswers`. They used to read this filled
 * copy, on the reasoning that "Unchamas" leans nothing: true of a correlation,
 * which centres the profile and so cannot see a constant, and false of the
 * likelihood that scores the deck now, to which every filled gap is an answer
 * the reader did not give. At card six that was twenty invented answers
 * against four real ones, all of them pulling the dot toward whichever fields
 * expect a mild yes.
 */
const NEUTRAL = 1;

function settle(draft: Draft): Answers {
  return draft.map((v, i) => v ?? (CARDS[i].kind === "scene" ? NEUTRAL : 0));
}

/** How far in before the compass is worth believing out loud. */
const NAME_AFTER = 5;

export function QuizClient() {
  const lang = useKasbLang();
  const t = (key: keyof typeof COPY) => COPY[key][lang];

  const [phase, setPhase] = useState<"brief" | "play" | "done">("brief");
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [index, setIndex] = useState(0);
  const [code, setCode] = useState<string | null>(null);
  const [badCode, setBadCode] = useState(false);
  const [stripOpen, setStripOpen] = useState(true);

  /**
   * The deck's position, held in refs beside the state that draws it.
   *
   * Not redundancy. Driving the flow from state alone meant the key handler
   * closed over an `index` one render stale, and a tap arriving before React
   * had caught up was applied to the wrong card or dropped outright — nine of
   * seventeen keystrokes went missing on a dev build. Refs settle
   * synchronously, so the listener can be attached once and every tap counts.
   */
  const indexRef = useRef(0);
  const draftRef = useRef<Draft>(BLANK);

  // A shared link lands here, not on a route of its own: the quiz and its
  // result are the same page in two states, so a friend who opens the link and
  // then presses "take it yourself" never leaves.
  //
  // `set-state-in-effect` is disabled for this one, deliberately. The rule
  // guards against cascading renders; this runs once, on mount, and the state
  // it sets cannot be computed any earlier. Reading `location` during render
  // would give the server `null` and the browser a code, so the first client
  // render would disagree with the HTML it is hydrating — and rendering this
  // route on the server instead is exactly what the page must not do, since a
  // static document is the whole point of an acquisition page.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("j");
    if (!param) return;
    const answers = decodeAnswers(param);
    if (!answers) {
      setBadCode(true);
      return;
    }
    setDraft(answers);
    draftRef.current = answers;
    setCode(param);
    setPhase("done");
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const finish = useCallback((full: Draft) => {
    const next = encodeAnswers(settle(full));
    setCode(next);
    setPhase("done");
    // `replaceState`, not a router navigation: the answers are already in
    // memory and re-rendering the route to read them back out of the URL would
    // throw away the deck's state for nothing.
    const url = new URL(window.location.href);
    url.searchParams.set("j", next);
    window.history.replaceState(null, "", url);
  }, []);

  /**
   * The last mask the reader confirmed on the areas card.
   *
   * Separate from `draft` on purpose. `goBack` nulls the answer it returns to,
   * so that progress and `canFinishEarly` only ever count cards the reader has
   * actually settled — correct, and invisible on a card you answer with one
   * tap. On the areas card it would throw away eight toggles, so the *draft*
   * stays null while the picker is re-seeded from here.
   *
   * State rather than a ref because it is read during render, which is exactly
   * what a ref may not be used for.
   */
  const [lastAreas, setLastAreas] = useState(0);

  const answer = useCallback(
    (value: number) => {
      const i = indexRef.current;
      if (CARDS[i].kind === "areas") setLastAreas(value);
      const next = [...draftRef.current];
      next[i] = value;
      draftRef.current = next;
      setDraft(next);
      if (i === CARDS.length - 1) {
        finish(next);
        return;
      }
      indexRef.current = i + 1;
      setIndex(i + 1);
    },
    [finish],
  );

  const goBack = useCallback(() => {
    const i = indexRef.current;
    if (i === 0) return;
    const next = [...draftRef.current];
    next[i - 1] = null;
    draftRef.current = next;
    indexRef.current = i - 1;
    setDraft(next);
    setIndex(i - 1);
  }, []);

  /**
   * Start over.
   *
   * A `<Link href="/kasb/test">` looks like the obvious way and is wrong: the
   * reader is already on that route, so the App Router re-renders rather than
   * remounts, the mount effect that reads the code never runs again, and the
   * button does nothing at all. Resetting here is also the only thing that
   * clears the refs the deck is driven from.
   */
  const restart = useCallback(() => {
    indexRef.current = 0;
    draftRef.current = BLANK;
    setDraft(BLANK);
    setIndex(0);
    setCode(null);
    setBadCode(false);
    setStripOpen(true);
    setPhase("play");
    const url = new URL(window.location.href);
    url.searchParams.delete("j");
    window.history.replaceState(null, "", url);
  }, []);

  // The whole deck is playable from the keyboard: 1–4 answer, Backspace goes
  // back. Seventeen cards is a lot of mouse travel on a laptop, and a reader
  // who finds the shortcut finishes in half the time.
  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Backspace" || e.key === "ArrowLeft") {
        e.preventDefault();
        goBack();
        return;
      }
      const n = Number(e.key);
      const card = CARDS[indexRef.current];
      const count = card.kind === "scene" ? 4 : card.options.length;
      if (Number.isInteger(n) && n >= 1 && n <= count) answer(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, answer, goBack]);

  const settled = useMemo(() => settle(draft), [draft]);
  const point = useMemo(() => compassPoint(draft), [draft]);

  const answered = draft.filter((v) => v !== null).length;

  /** The type the dot is leaning hardest into, lit on the dial's rim. */
  const leadType = useMemo<RiasecType | null>(() => {
    if (answered < NAME_AFTER) return null;
    return hollandCode(riasecProfile(draft))[0] ?? null;
  }, [answered, draft]);

  const leader = useMemo(() => {
    if (answered < NAME_AFTER) return null;
    const top = rankFields(draft)[0];
    const field = FIELDS.find((f) => f.slug === top?.slug);
    return field ? fieldCopy(field, lang).label : null;
  }, [answered, draft, lang]);

  return (
    <BoardShell
      back="/kasb"
      backLabel={COPY.backToMap[lang]}
      dot="bg-primary"
      title={t("board")}
      subtitle={t("boardSub")}
      badge={
        <span className="flex items-center gap-2">
          <LangSwitch lang={lang} />
          <span className="hidden items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary sm:inline-flex">
            <CompassIcon size={12} weight="fill" /> {t("minutes")}
          </span>
        </span>
      }
      srTitle={t("title")}
    >
      {phase === "brief" && (
        <BriefLayout
          eyebrow={t("eyebrow")}
          eyebrowClass="text-primary"
          title={t("title")}
          blurb={t("blurb")}
          foldRows={t("how")}
          rows={HOW.map((row) => (
            <BriefRow
              key={say(row.label, "en")}
              icon={row.icon}
              label={say(row.label, lang)}
              text={say(row.text, lang)}
              tone="text-primary"
            />
          ))}
          extra={
            badCode ? (
              <p className="rounded-xl bg-module-start-surface px-4 py-2.5 text-xs text-module-start">
                {t("failed")}
              </p>
            ) : undefined
          }
          action={
            <div className="flex items-center gap-3">
              <button type="button" className={ACTION} onClick={restart}>
                {t("start")} <ArrowRight size={16} weight="bold" />
              </button>
              <span className="text-xs text-muted">{t("minutes")}</span>
            </div>
          }
          tip={t("tip")}
          tipClass="bg-brand-surface text-primary"
        />
      )}

      {phase === "play" && (
        /* `drill-board` marks this as a drill column so the question text is
           scaled against the strip above it — the same rule the writing drills
           run under, and the reason this screen reads at the same size. */
        <div className="drill-board flex min-h-0 flex-1 flex-col">
          <CompassStrip
            point={point}
            lang={lang}
            index={index}
            leader={leader}
            leadType={leadType}
            open={stripOpen}
            onToggle={() => setStripOpen((o) => !o)}
          />
          <Question
            // `key` because AreaPicker holds the selection in state: without it
            // the mask would survive into the next card the reader sees.
            key={CARDS[index].id}
            card={CARDS[index]}
            lang={lang}
            value={lastAreas}
            onAnswer={answer}
            onBack={index > 0 ? goBack : undefined}
            onFinish={canFinishEarly(draft) ? () => finish(draft) : undefined}
          />
        </div>
      )}

      {phase === "done" && (
        <QuizResult
          answers={settled}
          code={code}
          lang={lang}
          point={point}
          onRestart={restart}
        />
      )}
    </BoardShell>
  );
}

/**
 * The pinned strip: the compass where a Task 1 drill puts its chart.
 *
 * Same frame, same collapse, same reason for the collapse — the pane's height
 * is shared with the question, and on a phone a picture that takes half the
 * screen pushes the thing being asked below the fold. What sits here is the
 * one thing the reader is building, which is what a drill's strip is for.
 */
function CompassStrip({
  point,
  lang,
  index,
  leader,
  leadType,
  open,
  onToggle,
}: {
  point: { x: number; y: number };
  lang: Lang;
  index: number;
  leader: string | null;
  leadType: RiasecType | null;
  open: boolean;
  onToggle: () => void;
}) {
  const progress = (index / CARDS.length) * 100;
  return (
    <div className="shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted"
      >
        <span>
          {COPY.compass[lang]}
          <span className="font-medium normal-case tracking-normal text-muted/80">
            {" "}
            · {index + 1} / {CARDS.length}
          </span>
        </span>
        <CaretDown size={14} weight="bold" className={cn("transition-transform", open && "rotate-180")} />
      </button>
      {/* One centred block, the way the chart sits centred in its frame. Laid
          out side by side first, which left a thin progress bar floating in a
          half-empty column beside a small dial — two objects sharing a strip
          that has one subject. */}
      <div className={cn("px-4 pb-3", !open && "hidden")}>
        {/* `.kq-dial` sizes the column, not the drawing inside it: the gauge
            below is a percentage of the case, and a percentage needs a box
            that is actually the dial's width to resolve against. */}
        <div className="kq-dial mx-auto flex flex-col items-center gap-3">
          <div className="w-full">
            <Compass point={point} lang={lang} live={index > 0} lead={leadType} />
          </div>
          {/* The bar is the case's width, not the strip's and not the whole
              drawing's — see `.kq-gauge`. A rule running wider than the thing
              it reports on reads as a second object. */}
          <div className="kq-gauge h-1.5 overflow-hidden rounded-full bg-foreground/8">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          {/* The slot is held open so naming the leading field on card five
              does not shove the question down the screen mid-run. */}
          <p className="kq-gauge h-4 text-center text-xs leading-4">
            {leader && (
              <>
                <span className="text-muted/70">{COPY.closest[lang]}: </span>
                <span className="font-semibold text-foreground">{leader}</span>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

/** The three kinds of card, named and tinted the way the deck names an exercise. */
const KIND = {
  scene: { tint: "bg-primary/10", text: "text-primary", Icon: CompassIcon },
  pick: { tint: "bg-blue/10", text: "text-blue", Icon: SlidersHorizontal },
  areas: { tint: "bg-gold/10", text: "text-gold", Icon: SquaresFour },
} as const;

const KIND_LABEL = {
  scene: COPY.sceneKind,
  pick: COPY.pickKind,
  areas: COPY.areasKind,
} as const;

/**
 * The areas card: the one multi-select in the deck.
 *
 * Its answer is a bitmask over `AREAS`, not an option index, so it cannot use
 * the tap-to-answer the other two kinds share — a tap here toggles, and the
 * reader says when they are done. The button carries that difference: while
 * nothing is picked it reads "Show me everything" and sends an empty mask,
 * which is the honest default rather than a skipped question.
 *
 * `value` seeds the selection so stepping back onto this card does not throw
 * away what was chosen. It is state and not a controlled prop because a toggle
 * must not cost a round trip through the parent's draft on every tap.
 */
function AreaPicker({
  card,
  lang,
  value,
  onAnswer,
}: {
  card: AreasCard;
  lang: Lang;
  value: number;
  onAnswer: (mask: number) => void;
}) {
  const [mask, setMask] = useState(value);

  return (
    <>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">{say(card.hint, lang)}</p>

      <div className="mt-6 grid grid-cols-2 gap-2.5 max-sm:grid-cols-1">
        {card.options.map((option, i) => {
          const on = (mask & (1 << i)) !== 0;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={on}
              onClick={() => setMask((m) => m ^ (1 << i))}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border px-5 py-4 text-left text-[17px] font-medium transition-all active:scale-[0.985]",
                on
                  ? "border-primary bg-brand-surface text-foreground"
                  : "border-border bg-background text-foreground hover:border-primary/40 hover:bg-brand-surface",
              )}
            >
              <span>{say(option.label, lang)}</span>
              <span
                className={cn(
                  "grid h-5 w-5 shrink-0 place-items-center rounded-md border text-[11px] font-black",
                  on ? "border-primary bg-primary text-white" : "border-border text-transparent",
                )}
              >
                ✓
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-7 flex justify-end">
        <button type="button" className={ACTION} onClick={() => onAnswer(mask)}>
          {mask === 0 ? say(card.anyLabel, lang) : say(COPY.areasNext, lang)}
          <ArrowRight size={16} weight="bold" />
        </button>
      </div>
    </>
  );
}

/**
 * One card, laid out exactly as the practice deck lays out an exercise:
 * the task named in the header, the question centred in what is left, the
 * answers under it. `my-auto` collapses the moment the content is taller than
 * the pane, so a long card scrolls instead of being cut.
 */
function Question({
  card,
  lang,
  value,
  onAnswer,
  onBack,
  onFinish,
}: {
  card: QuizCard;
  lang: Lang;
  /** The mask last confirmed on the areas card — see `lastAreasRef`. */
  value: number;
  onAnswer: (value: number) => void;
  onBack?: () => void;
  /** Present once every type has been read twice — see `EARLY_EXIT_AFTER`. */
  onFinish?: () => void;
}) {
  const kind = KIND[card.kind];

  return (
    <section className="flex h-full min-h-0 flex-col">
      <div className="drill-ask flex min-h-0 flex-1 flex-col overflow-y-auto px-8 max-md:px-4">
        <div className="mx-auto my-auto w-full max-w-[42rem] shrink-0">
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-lg", kind.tint)}>
                <kind.Icon size={15} weight="bold" className={kind.text} />
              </span>
              <p className={cn("truncate text-xs font-bold uppercase tracking-[0.08em]", kind.text)}>
                {KIND_LABEL[card.kind][lang]}
              </p>
            </div>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-secondary/60 px-3 py-1.5 text-xs font-bold text-muted transition-colors hover:bg-secondary hover:text-foreground"
              >
                <ArrowLeft size={14} weight="bold" />
                {COPY.back[lang]}
              </button>
            )}
          </header>

          <div
            key={card.id}
            className="mt-4 animate-in fade-in slide-in-from-right-4 duration-300 sm:mt-6"
          >
            {/* Bigger than a drill's question on purpose. A drill's text is
                read *against* a chart the reader keeps looking back at; this
                one is the whole screen, and `.drill-board` scales the column
                to 0.88, so 21px was landing at 18. */}
            <p className="text-balance text-[26px] font-medium leading-snug text-foreground sm:text-[28px]">
              {say(card.text, lang)}
            </p>

            {card.kind === "areas" ? (
              <AreaPicker card={card} lang={lang} value={value} onAnswer={onAnswer} />
            ) : (
              <div
                className={cn(
                  "mt-7 grid gap-2.5",
                  card.kind === "scene" ? "grid-cols-2 max-sm:grid-cols-1" : "grid-cols-1",
                )}
              >
                {(card.kind === "scene" ? SCENE_CHOICES : card.options).map((option, value) => (
                  <button
                    key={`${card.id}-${value}`}
                    type="button"
                    onClick={() => onAnswer(value)}
                    className={cn(
                      "group flex items-center justify-between gap-2 rounded-xl border border-border bg-background px-5 py-4 text-left text-[17px] font-medium text-foreground transition-all",
                      "hover:border-primary/40 hover:bg-brand-surface active:scale-[0.985]",
                    )}
                  >
                    <span>{say(option, lang)}</span>
                    <span className="shrink-0 rounded border border-border px-1.5 text-[10px] font-semibold tabular-nums text-muted/70 opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">
                      {value + 1}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Quiet, and under the answers rather than beside them: the
                offer is a way out for a reader who has had enough, not a
                second thing to weigh against answering the card. */}
            {onFinish && (
              <p className="mt-4 text-right">
                <button
                  type="button"
                  onClick={onFinish}
                  className="text-xs font-semibold text-muted transition-colors hover:text-primary"
                >
                  {COPY.seeResult[lang]} →
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
