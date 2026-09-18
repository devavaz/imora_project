"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowSquareOut,
  ArrowUpRight,
  CaretDown,
  X,
} from "@phosphor-icons/react";

import { Callout } from "@/components/lesson/blocks";
import LessonProvenance from "@/components/lesson/LessonProvenance";
import { cn } from "@/lib/utils";
import {
  countryName,
  KIND_META,
  bandOf,
  formatUsd,
  say,
  type Edge,
  type Field,
  type Lang,
} from "@/data/kasb/layout";
import { payRows, peakPay } from "@/data/kasb/pay";
import { pickJobSources, type KasbSource } from "@/data/kasb/sources-core";
import {
  admissionFor,
  admissionHref,
  langLabelFor,
  type AdmissionLink,
} from "@/data/kasb/admission";
import { FlagChip } from "@/components/admission/country-flags";
import type { Intent } from "@/lib/kasb/intent";
import { useKasbLang } from "@/components/kasb/lang-switch";
import { usePro } from "@/hooks/usePro";
import { ProPaywall } from "@/components/ProPaywall";
import {
  isStripped,
  readJobBody,
  type JobBody as JobBodyShape,
  type TeaserJob,
} from "@/lib/kasb/body";
import { useJobBody } from "@/lib/kasb/use-job-body";
import { splitProse } from "@/lib/kasb/prose";

const INTENTS: Array<{ key: Intent; uz: string; en: string }> = [
  { key: "interested", uz: "Qiziq", en: "Interested" },
  { key: "goal", uz: "Maqsadim", en: "My goal" },
  { key: "no", uz: "Mos emas", en: "Not for me" },
];

/**
 * Every heading and label the panel prints, in both languages.
 *
 * Kept as one table rather than sprinkled `lang === "en" ? …` ternaries so the
 * two readings can be checked against each other in one place — an English
 * heading that has quietly drifted from its Uzbek pair is the failure mode
 * here, and it is invisible when the strings live at their call sites.
 */
const COPY = {
  pay: { uz: "Qabul davlatlarida maosh", en: "Pay in the destination countries" },
  payNote: {
    uz: "Oylik, AQSH dollarida. Har bir davlat — Imora qabul paketi: bosing, oʻsha yoʻnalishning toʻlovi, tili va muddati chiqadi.",
    en: "Monthly, in US dollars. Each country is an Imora admission package — open one for that route's fees, language requirement and deadline.",
  },
  day: { uz: "Kuningiz qanday oʻtadi?", en: "What does the day look like?" },
  aiRisk: {
    uz: "Buni sunʼiy intellekt almashtiradimi?",
    en: "Will AI replace this job?",
  },
  need: { uz: "Boshlash uchun nima kerak?", en: "What do you need to start?" },
  study: { uz: "Qayerda va qancha oʻqiysiz?", en: "Where do you study, and for how long?" },
  fromUz: { uz: "Qayerda ishlash mumkin?", en: "Where can you actually work?" },
  findWork: { uz: "Ishni qayerdan topasiz?", en: "Where are the jobs posted?" },
  english: { uz: "Ingliz tili qanchalik kerak?", en: "How much English, honestly?" },
  firms: { uz: "Kim ishga oladi?", en: "Who hires for this?" },
  next: { uz: "Bu yerdan qayerga?", en: "Where does this lead?" },
  nextUp: { uz: "Keyingi bosqich", en: "Next step up" },
  nextFrom: { uz: "Bu yerga kelinadi", en: "People arrive from" },
  retrain: { uz: "qayta oʻqish kerak", en: "requires retraining" },
  verdict: { uz: "Bu ish sizga qanday?", en: "What do you make of this job?" },
  verdictLabel: { uz: "Bu ish haqida fikringiz", en: "Your view on this job" },
  back: { uz: "Butun xaritaga qaytish", en: "Back to the whole map" },
  close: { uz: "Yopish", en: "Close" },
  openPage: { uz: "Alohida sahifada ochish", en: "Open as a page" },
  sources: { uz: "Manbalar", en: "Sources" },
  sourcesMore: { uz: "Yana {n} ta manba", en: "Show {n} more sources" },
  sourcesLess: { uz: "Kamroq koʻrsatish", en: "Show fewer" },
  country: { uz: "Davlat", en: "Country" },
  monthly: { uz: "Oylik", en: "Monthly" },
  payMore: { uz: "Yana {n} ta davlat", en: "Show {n} more countries" },
  payLess: { uz: "Faqat eng yuqorilari", en: "Show only the top rows" },
  factTop: { uz: "Eng yuqori", en: "Highest" },
  factBand: { uz: "Tajriba", en: "Experience" },
  factDegree: { uz: "Diplom", en: "Degree" },
  factFirstPay: { uz: "Birinchi maosh", en: "First paycheck" },
  degreeYes: { uz: "Kerak", en: "Required" },
  degreeNo: { uz: "Shart emas", en: "Not required" },
  testTitle: { uz: "Darajangiz qanday?", en: "What's your level?" },
  testBody: {
    uz: "Bepul test topshiring — natijaga qarab shu ish uchun reja tuziladi.",
    en: "Take the free test — the plan for this job is built from your result.",
  },
  testCta: { uz: "Darajani tekshirish", en: "Check your level" },
  langHint: { uz: "Oʻzbekcha", en: "English" },
  lockTitle: {
    uz: "Bu kasbning toʻliq tahlili — Pro'da",
    en: "The full reading of this job is Pro",
  },
  lockBody: {
    uz: "Kuningiz qanday oʻtishi, nima kerakligi, qayerda va qancha oʻqish, ishni qayerdan topish — har bir javob manba bilan yozilgan. IT sohasi hamma uchun ochiq: avval oʻsha yerdan bittasini oʻqib koʻring.",
    en: "What the day looks like, what you need, where you study and where the jobs are posted — every answer written from a cited source. The IT field is open to everyone; read one there first.",
  },
  lockHint: {
    uz: "Bepul: IT sohasi toʻliq · Pro: 50 ta soha",
    en: "Free: the whole IT field · Pro: all 50 fields",
  },
  lockCta: { uz: "IT sohasini ochish", en: "Open the IT field" },
} as const;

/**
 * One job, written as a lesson.
 *
 * It is the same shape as a `/courses` or `/grammar` body and deliberately so:
 * eyebrow, one `h1`, a facts table, then `h2` questions answered in prose, with
 * the app's own `Callout` where the answer turns into advice. A reader who has
 * finished a grammar lesson already knows how to read this page, and the type
 * scale, the table and the callout are literally the ones `mdx-body.tsx` maps —
 * so the two cannot drift into separate dialects of the same product.
 *
 * The questions are questions, not labels, because that is how the reader
 * arrives — "can I do this from here?", not "location" — and the order never
 * varies, so two jobs can be held side by side in the head.
 *
 * **The questions come in pairs, and that is the shape.** Each of the original
 * five answered *what*; each new one answers the *how and where* that a
 * seventeen-year-old asks half a second later and that the panel used to leave
 * hanging. "What do you need to start?" is followed by where that
 * qualification is actually taught and what it costs; "where can you work?" is
 * followed by the boards those vacancies are posted on. A new question that is
 * not the second half of an existing one does not belong here — the panel is a
 * reading, not a form.
 *
 * **The pay table is the seam with /admission.** Every country in it is a
 * country Imora already sells an admission package for, so a salary row and a
 * destination page are one decision seen from two ends. The row carries that
 * route's language requirement — which is *not* always IELTS, and saying so is
 * the most useful line in the table — and leads to the package.
 *
 * **Nothing but the close control sits above the title.** The three-way "what
 * do you think of this job" used to be a toolbar wedged under the header,
 * which is a control bar across the top of a page you have not read yet. It is
 * at the end now, after the reading, which is also when the reader can answer
 * it.
 *
 * Rendered in two places and it must not drift between them, so the variant
 * only decides the chrome: `modal` scrolls inside the dialog and closes;
 * `page` sits in the route's own column and links back to the map. Neither
 * draws a card — a lesson is text on the page, not a panel.
 */
export function JobPanel({
  field,
  job,
  jobs,
  edges,
  sources: fieldSources,
  intent,
  onIntent,
  onClose,
  onSelect,
  titleId,
  variant = "modal",
}: {
  field: Field;
  job: TeaserJob;
  /**
   * The field's map and citations, passed in rather than read from the data
   * modules: importing them here put all 50 fields' research into the client
   * bundle (see the note on `CareerMap`).
   */
  jobs: TeaserJob[];
  edges: Edge[];
  sources: KasbSource[];
  intent: Intent | null;
  onIntent: (next: Intent | null) => void;
  onClose?: () => void;
  /**
   * Modal only: swap the open job for another without closing the dialog, so
   * the "where does this lead" links walk the map instead of leaving it. The
   * page variant has no dialog to keep open and links to the job's own route.
   */
  onSelect?: (id: string) => void;
  /** Set in modal mode so the dialog can label itself from the heading. */
  titleId?: string;
  variant?: "modal" | "page";
}) {
  const lang = useKasbLang();
  const t = (key: keyof typeof COPY) => COPY[key][lang];

  /**
   * The reading is the product; the numbers are the shop window.
   *
   * The panel always prints the eyebrow, the title, the four facts, the whole
   * pay table and *one* researched answer — "what does the day look like" —
   * and that half is in the page's HTML for everyone. It is what the reader
   * came for, what search indexed, and enough of an answer that a page which
   * stops there has still earned its ranking. The six questions after it are
   * what Pro buys.
   *
   * **The gate is not this component's decision.** A locked field's pages are
   * built with the body stripped out entirely (`lib/kasb/body`), so there is
   * nothing here to hide — the paywall is drawn because the body is *absent*,
   * not to cover something present. That is the whole difference between this
   * and a client-side paywall: a reader who disables JavaScript, reads the
   * source or renders the page in a crawler gets the same teaser either way.
   *
   * So a Pro reader has to fetch what the build left out, and only they do:
   * `useJobBody` stays disabled unless the page was stripped *and* this
   * account might be allowed, so a free reader's paywall costs no round trip.
   */
  const { isPro, loading: proLoading } = usePro();
  const { body: fetched, sources: fetchedSources, loading: bodyLoading } = useJobBody(
    field.slug,
    job.id,
    isStripped(job) && isPro,
  );
  const answers = readJobBody(job) ?? fetched;
  /** Nothing to show yet, and not yet known to be locked either. */
  const waiting = !answers && (proLoading || bodyLoading);

  const meta = KIND_META[job.kind];
  const page = variant === "page";
  // The page's own, or the ones that arrived with the body it was missing.
  const sources = fieldSources.length
    ? pickJobSources(fieldSources, job.id)
    : fetchedSources;

  const peak = peakPay(job.pay);
  const facts: Array<[string, React.ReactNode]> = [
    [
      t("factTop"),
      `${formatUsd(peak.usd)} / ${lang === "en" ? "mo" : "oy"} · ${countryName(peak.country, lang)}`,
    ],
    [t("factBand"), say(bandOf(job).label, lang)],
    [t("factDegree"), job.degree ? t("degreeYes") : t("degreeNo")],
    [t("factFirstPay"), say(job.time, lang)],
  ];

  const body = (
    <article className="lesson-shell-enter">
      {page && (
        <Link
          href={`/job/${field.slug}?ish=${job.id}`}
          className="mb-5 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-foreground"
        >
          <ArrowLeft size={14} weight="bold" />
          {t("back")}
        </Link>
      )}

      {/* Eyebrow, then the title — the lesson header, one for one.
          No language switch here. The choice is made once on the hub, before
          the reader has opened anything, and a second control repeating it at
          the top of every job would be a setting sitting where the reading
          starts — three lines above the money, on a panel whose whole argument
          is that nothing but the close control comes before the title. This
          panel reads the choice; it does not offer it again.

          The *modal* draws this in its own pinned header instead (see below),
          so a reader five screens into "where do you study" still knows which
          job they are in. A page has its own scroll and its own address bar;
          it keeps the title in the flow, where a document's title goes. */}
      {page && (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <KindChip meta={meta} lang={lang} />
            <LessonProvenance sources={sources} lang={lang} variant="kasb" />
          </div>

          <h1
            id={titleId}
            className="mb-6 text-[22px] font-semibold leading-tight tracking-tight text-foreground"
          >
            {say(job.name, lang)}
          </h1>
        </>
      )}

      {/* The numbers, as the body's own table rather than chips in a header:
          the money is the first thing anyone came for, and it was not on this
          page at all before — only on the plate that opened it.

          The label is the quiet half and the value is the loud one, which is
          the way round the majors panel has always had it and this one did
          not: a bold "Highest" against a muted "$8,200 / mo" asks the reader
          to read four words to find four numbers. */}
      <div
        className={cn(
          "overflow-x-auto rounded-xl border border-border",
          page ? "my-5" : "mb-5",
        )}
      >
        <table className="w-full border-collapse text-left text-sm leading-snug">
          <tbody>
            {facts.map(([label, value]) => (
              <tr key={label} className="border-b border-border/60 last:border-0">
                <th
                  scope="row"
                  className="w-[38%] px-3 py-2.5 align-top text-xs font-medium text-muted-foreground"
                >
                  {label}
                </th>
                <td className="px-3 py-2.5 align-top font-semibold tabular-nums text-foreground">
                  {value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <H2>{t("pay")}</H2>
      <p className="mb-3 text-[15px] leading-relaxed text-foreground/80">
        {t("payNote")}
      </p>
      <PayTable job={job} lang={lang} />

      <H2>{t("day")}</H2>
      <Prose text={say(job.day, lang)} />

      {answers ? (
        <JobBody body={answers} lang={lang} t={t} />
      ) : waiting ? (
        <BodySkeleton />
      ) : (
        <ProPaywall
          variant="page"
          className="mt-6 min-h-0 p-0"
          title={t("lockTitle")}
          description={t("lockBody")}
          freeHint={t("lockHint")}
          secondaryHref="/job/it"
          secondaryLabel={t("lockCta")}
        />
      )}

      {/* Outside the gate on purpose. "Where does this lead" is the map's own
          navigation — names and arrows, nothing researched — and it is how a
          locked page still hands the reader somewhere to go, including back to
          the free field. Taking it away would end the page at the paywall. */}
      <NextSteps
        field={field}
        job={job}
        jobs={jobs}
        edges={edges}
        lang={lang}
        onSelect={onSelect}
        page={page}
      />

      <SourceList sources={sources} lang={lang} t={t} />

      <hr className="my-8 border-border/60" />

      {/* Asked at the end, where the reader can actually answer it. */}
      <div role="group" aria-label={t("verdictLabel")}>
        <p className="mb-2 text-sm font-semibold text-foreground">{t("verdict")}</p>
        <div className="flex flex-wrap gap-1.5">
          {INTENTS.map((i) => {
            const on = intent === i.key;
            return (
              <button
                key={i.key}
                type="button"
                aria-pressed={on}
                onClick={() => onIntent(on ? null : i.key)}
                className={cn(
                  "inline-flex h-8 items-center rounded-lg px-3.5 text-xs font-medium ring-1 transition-all",
                  on
                    ? "bg-primary text-white ring-transparent"
                    : "bg-card text-muted ring-foreground/10 hover:text-foreground hover:ring-foreground/15",
                )}
              >
                {lang === "en" ? i.en : i.uz}
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );

  if (page) return body;

  /**
   * The modal's header, which does not scroll.
   *
   * It used to be a floating close button over the top of the article, and
   * the title went with the article: a reader four screens into "where do you
   * study" — which is eight hundred words about six universities in five
   * countries — had nothing on screen saying which job any of it was about.
   * The panel is a reading of one plate on a map the scrim is still showing,
   * and the one thing it cannot afford to lose is which plate.
   *
   * So the eyebrow and the name are pinned, the same shape the majors panel
   * has always had, and the two controls sit at the end of that row rather
   * than over the prose. The pay is deliberately *not* up here: the first row
   * of the facts table is that same figure, sixty pixels below, and a header
   * that repeats the number the reader is already looking at is noise at the
   * one moment the panel has their full attention. What the header is for is
   * the thing that goes missing — which job this is.
   *
   * `Alohida sahifada ochish` is the other half: `?ish=` is a view state the
   * map owns, and the address a reader shares or a search engine indexes is
   * the job's own route — the popup had no way to reach it at all.
   */
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="flex items-start gap-3 border-b border-border px-6 py-4 max-md:px-4">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <KindChip meta={meta} lang={lang} />
            <LessonProvenance sources={sources} lang={lang} variant="kasb" />
          </div>
          <h1
            id={titleId}
            className="text-lg font-semibold leading-tight tracking-tight text-foreground"
          >
            {say(job.name, lang)}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link
            href={`/job/${field.slug}/${job.id}`}
            aria-label={t("openPage")}
            title={t("openPage")}
            className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
          >
            <ArrowSquareOut size={14} weight="bold" />
          </Link>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="grid h-7 w-7 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-foreground"
            >
              <X size={14} weight="bold" />
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-10 pt-5 max-md:px-4">
        {body}
      </div>
    </div>
  );
}

/** The job's kind, as the colour it is drawn in on the map. */
function KindChip({
  meta,
  lang,
}: {
  meta: (typeof KIND_META)[keyof typeof KIND_META];
  lang: Lang;
}) {
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
      style={{ background: meta.surface, color: meta.color }}
    >
      {say(meta.label, lang)}
    </span>
  );
}

/**
 * The six researched answers — the half of a job page that Pro buys.
 *
 * Its own component because its props are `JobBody`, not `Job`: whether these
 * sections can be drawn is exactly the question of whether the body is here,
 * and giving that question a type means the panel never has to assert it. The
 * three optional sections inside (`aiRisk`, `study`, `findWork`) are optional
 * for a different reason — the research pipeline has not reached that job —
 * and a missing one still reads better than an invented one.
 */
function JobBody({
  body,
  lang,
  t,
}: {
  body: JobBodyShape;
  lang: Lang;
  t: (key: keyof typeof COPY) => string;
}) {
  return (
    <>
      {/* The second half of the question above, and the pairing the panel was
          missing: "what does the day look like" describes work that a reader is
          betting four years of study on, and says nothing about which of it a
          machine is already doing. Answered from the published exposure indices
          with a year attached, never from opinion — the honest answer for most
          jobs is "parts of it, and here is which parts", which is neither the
          reassurance nor the scare a teenager gets everywhere else. Absent
          until the pipeline reaches this job. */}
      {body.aiRisk && (
        <>
          <H2>{t("aiRisk")}</H2>
          <Prose text={say(body.aiRisk, lang)} />
        </>
      )}

      <H2>{t("need")}</H2>
      <Prose text={say(body.need, lang)} />

      {/* The second half of the question above, and the reason the panel was
          reopened: "what you need" is a list of skills until someone says which
          diploma, taught where, over how long, at what price. Absent until the
          research pipeline reaches this job — a missing section reads better
          than an invented one. */}
      {body.study && (
        <>
          <H2>{t("study")}</H2>
          <Prose text={say(body.study, lang)} />
        </>
      )}

      <H2>{t("fromUz")}</H2>
      <Prose text={say(body.fromUz, lang)} />

      {body.findWork && (
        <>
          <H2>{t("findWork")}</H2>
          <Prose text={say(body.findWork, lang)} />
        </>
      )}

      <H2>{t("english")}</H2>
      <Prose text={say(body.englishNote, lang)} />
      {/* The one place the answer turns into advice, so the one callout. It
          replaces the promo card that used to sit at the foot of the panel
          shouting the same offer with no question in front of it. */}
      <Callout type="tip" title={t("testTitle")}>
        <p>
          {t("testBody")}{" "}
          <Link href="/tests" className="font-medium text-primary hover:underline">
            {t("testCta")}
          </Link>
        </p>
      </Callout>

      <H2>{t("firms")}</H2>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {body.firms.map((f) => (
          <span
            key={f}
            className="rounded-full bg-surface px-2.5 py-1 text-xs text-muted ring-1 ring-foreground/10"
          >
            {f}
          </span>
        ))}
      </div>
    </>
  );
}

/**
 * The body's shape while it is on its way.
 *
 * Only a Pro reader ever sees this — a free one is shown the paywall, which
 * needs no fetch — so it is the load state of content the reader has paid
 * for, not a tease. Headings and rules rather than grey bars, because that is
 * what is about to be there.
 */
function BodySkeleton() {
  return (
    <div aria-busy="true" className="mt-8 space-y-6">
      {[0, 1, 2].map((i) => (
        <div key={i} className="space-y-2.5">
          <div className="h-5 w-2/5 rounded skeleton" />
          <div className="h-3.5 w-full rounded skeleton" />
          <div className="h-3.5 w-11/12 rounded skeleton" />
          <div className="h-3.5 w-3/4 rounded skeleton" />
        </div>
      ))}
    </div>
  );
}

/**
 * The lesson body's own `h2` — same classes `mdx-body.tsx` maps it to, and the
 * page where the size was decided: six questions in one short column is the
 * worst case for a loud heading, and 18 is what stops them reading as six
 * announcements. See the scale note on `mdxComponents`.
 */
function H2({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mt-8 mb-3 text-lg font-bold text-foreground">{children}</h2>
  );
}

/**
 * Pay by destination — and the row is a door.
 *
 * The countries here are exactly the countries `/admission` publishes a
 * package for, which was true before and did nothing: a reader saw "$5,400 in
 * Germany" and had no way from that number to the thing that would get them
 * there. Now the country name leads to the package, and under it sits the two
 * facts that decide whether the row is real for this reader — what the route
 * asks of their language, and what a year costs.
 *
 * The language line is the reason this is worth the vertical space. Seven of
 * the twenty-three destinations are not gated on IELTS at all — Austria wants
 * German, Japan JLPT, China HSK, the United States TOEFL — and a student on an
 * IELTS platform who is quietly assuming otherwise is making a year-long
 * mistake. The label travels with the number so the row cannot imply it.
 */
/**
 * How many rows the table opens with.
 *
 * All twenty-three destinations are worth having, but not worth *arriving* at:
 * every row is two lines deep (the country, then its language gate and
 * tuition), so the full table runs longer than any section of prose on the
 * panel and pushes "what does the day look like?" a screen and a half down.
 * The rows are sorted by pay, so the first six are the answer to the question
 * the reader actually asked — the rest is the reference table they open when
 * one of those six is not their country.
 */
const PAY_ROWS_SHOWN = 6;

function PayTable({ job, lang }: { job: TeaserJob; lang: Lang }) {
  const peak = peakPay(job.pay);
  const rows = payRows(job.pay);
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, PAY_ROWS_SHOWN);
  const hidden = rows.length - shown.length;
  return (
    <div className="my-5 overflow-hidden rounded-xl border border-border">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[22rem] border-collapse text-left text-sm leading-snug">
          <thead className="bg-secondary/50">
            <tr className="border-b border-border/60">
              <th scope="col" className="px-3 py-2.5 font-bold text-foreground">
                {COPY.country[lang]}
              </th>
              <th
                scope="col"
                className="px-3 py-2.5 text-right font-bold text-foreground"
              >
                {COPY.monthly[lang]}
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ country, usd }) => {
              const top = country === peak.country;
              const pkg = admissionFor(country);
              return (
                <tr
                  key={country}
                  className={cn(
                    "border-b border-border/60 last:border-0",
                    top && "bg-secondary/60",
                  )}
                >
                  <th scope="row" className="px-3 py-2 align-top font-medium">
                    <span className="inline-flex items-start gap-2">
                      <FlagChip code={country} className="mt-0.5 h-3.5 w-[21px] shrink-0" />
                      <span className="flex flex-col">
                        {pkg ? (
                          <Link
                            href={admissionHref(pkg)}
                            className={cn(
                              "inline-flex items-center gap-0.5 hover:text-primary hover:underline",
                              top ? "text-foreground" : "text-foreground/80",
                            )}
                          >
                            {countryName(country, lang)}
                            <ArrowUpRight size={11} weight="bold" className="opacity-50" />
                          </Link>
                        ) : (
                          <span className={top ? "text-foreground" : "text-foreground/80"}>
                            {countryName(country, lang)}
                          </span>
                        )}
                        {pkg && <RouteNote pkg={pkg} lang={lang} />}
                      </span>
                    </span>
                  </th>
                  <td
                    className={cn(
                      "px-3 py-2 text-right align-top tabular-nums",
                      top ? "font-semibold text-foreground" : "text-foreground/80",
                    )}
                  >
                    {formatUsd(usd)}
                    {top && (
                      <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        max
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hidden > 0 || all ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="flex w-full items-center justify-center gap-1.5 border-t border-border/60 bg-secondary/30 px-3 py-2.5 text-xs font-medium text-muted transition-colors hover:bg-secondary/60 hover:text-foreground"
        >
          {all ? COPY.payLess[lang] : COPY.payMore[lang].replace("{n}", String(hidden))}
          <CaretDown
            size={11}
            weight="bold"
            className={cn("transition-transform", all && "rotate-180")}
          />
        </button>
      ) : null}
    </div>
  );
}

/** The route's language gate and its price, under the country name. */
function RouteNote({ pkg, lang }: { pkg: AdmissionLink; lang: Lang }) {
  const label = langLabelFor(pkg, lang);
  const bits = [label && `${label} ${pkg.langValue}`.trim(), pkg.tuition].filter(Boolean);
  if (!bits.length) return null;
  return (
    <span className="mt-0.5 text-[11px] font-normal text-muted">
      {bits.join(" · ")}
    </span>
  );
}

/**
 * Where this job leads, and what leads to it.
 *
 * The map already knows: a field's `EDGES` are the moves people genuinely
 * make, and they are drawn as lines on the board. But the moment the panel
 * opens over that board the reader cannot see them any more, and the panel
 * used to end with no way onward except closing it. These are the same edges,
 * read as sentences, and they cost nothing to author — the data has been there
 * the whole time.
 *
 * A dashed edge (`retrain`) is a real move that costs a requalification, and
 * it is labelled rather than hidden: it is the difference between a promotion
 * and a second degree.
 */
function NextSteps({
  field,
  job,
  jobs,
  edges,
  lang,
  onSelect,
  page,
}: {
  field: Field;
  job: TeaserJob;
  jobs: TeaserJob[];
  edges: Edge[];
  lang: Lang;
  onSelect?: (id: string) => void;
  page: boolean;
}) {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const up = edges.filter((e) => e.from === job.id);
  const from = edges.filter((e) => e.to === job.id);
  if (!up.length && !from.length) return null;

  const link = (id: string, retrain: boolean | undefined) => {
    const target = byId.get(id);
    if (!target) return null;
    const label = (
      <>
        {say(target.name, lang)}
        {retrain && (
          <span className="ml-1 text-[10px] font-normal text-muted">
            · {COPY.retrain[lang]}
          </span>
        )}
      </>
    );
    const className =
      "inline-flex items-center rounded-lg bg-card px-3 py-1.5 text-xs font-medium text-foreground ring-1 ring-foreground/10 transition-colors hover:bg-surface hover:ring-foreground/20";
    // In the popup the map is still behind the scrim, so walking an edge swaps
    // the open job rather than navigating away from the board.
    return onSelect && !page ? (
      <button key={id} type="button" onClick={() => onSelect(id)} className={className}>
        {label}
      </button>
    ) : (
      <Link key={id} href={`/job/${field.slug}/${id}`} className={className}>
        {label}
      </Link>
    );
  };

  return (
    <>
      <H2>{COPY.next[lang]}</H2>
      {up.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
            {COPY.nextUp[lang]}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {up.map((e) => link(e.to, e.retrain))}
          </div>
        </div>
      )}
      {from.length > 0 && (
        <div className="mb-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
            {COPY.nextFrom[lang]}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {from.map((e) => link(e.from, e.retrain))}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * How many citations the foot opens with. The rest is a reference list, and
 * the panel already has this disclosure on the pay table — see PAY_ROWS_SHOWN.
 */
const SOURCES_SHOWN = 6;

/**
 * The bibliography, at the foot of the reading.
 *
 * Every one of these was already on the page, behind the green chip at the
 * top — which opens a *second* dialog on top of the panel, over the reading,
 * to answer a question the reader has not asked yet. That modal is the right
 * home for the method (how the research was done, what it refuses to claim);
 * it is the wrong home for the list, which is not an argument about the
 * pipeline but the evidence for the twelve hundred words above it. So the
 * list is here, where the majors panel has always put it: last, quiet, and
 * checkable without leaving the page.
 *
 * Absent on a locked field, and correctly — a paywalled page has no answers
 * on it to cite.
 */
function SourceList({
  sources,
  lang,
  t,
}: {
  sources: KasbSource[];
  lang: Lang;
  t: (key: keyof typeof COPY) => string;
}) {
  const [all, setAll] = useState(false);
  if (sources.length === 0) return null;
  const shown = all ? sources : sources.slice(0, SOURCES_SHOWN);
  const hidden = sources.length - shown.length;

  return (
    <section className="mt-8 border-t border-border/60 pt-4">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {t("sources")}
      </h3>
      <ol className="mt-2 space-y-1.5">
        {shown.map((s, i) => {
          const line = (
            <>
              <span className="font-medium text-foreground">{s.authors}</span>
              {s.title ? `, ${s.title}` : ""}
              {s.year ? ` (${s.year})` : ""}
            </>
          );
          return (
            <li
              key={`${s.url ?? s.title}-${i}`}
              className="text-xs leading-relaxed text-muted-foreground"
            >
              {s.url ? (
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="underline-offset-2 hover:text-foreground hover:underline"
                >
                  {line}
                </a>
              ) : (
                line
              )}
            </li>
          );
        })}
      </ol>
      {hidden > 0 || all ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-foreground"
        >
          {all
            ? COPY.sourcesLess[lang]
            : COPY.sourcesMore[lang].replace("{n}", String(hidden))}
          <CaretDown
            size={11}
            weight="bold"
            className={cn("transition-transform", all && "rotate-180")}
          />
        </button>
      ) : null}
    </section>
  );
}

/**
 * An answer of any length. Blank lines break paragraphs, the same convention
 * a news post's body uses — so a field can grow from one line to several
 * without this component or the data's type changing. The paragraph itself is
 * the lesson's, down to the class list — see the scale on `mdxComponents`.
 */
function Prose({ text }: { text: string }) {
  if (!text) return null;
  return (
    <>
      {text.split("\n\n").map((para, i) => (
        <p
          key={i}
          className="mb-3 break-words text-[15px] leading-relaxed text-foreground/80"
        >
          {/* The job boards are the most actionable thing on the panel and
              were the one thing that could not be clicked — see
              `lib/kasb/prose`, where the splitting is done and tested. */}
          {splitProse(para).map((seg, j) =>
            seg.kind === "link" ? (
              <a
                key={j}
                href={seg.href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                {seg.value}
              </a>
            ) : (
              seg.value
            ),
          )}
        </p>
      ))}
    </>
  );
}
