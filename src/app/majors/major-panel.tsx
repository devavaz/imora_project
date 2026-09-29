"use client";

import { useState } from "react";
import { ArrowSquareOut, X } from "@phosphor-icons/react";

/* `country-meta`, never `country-flags`: the flag set is 29 hand-drawn SVGs
   and 33KB of source, which is not a price this bundle should pay for a
   section that is empty on most plates. The country's name beside its city
   reads as well and costs 4KB. */
import { COUNTRY_META, type CountryCode } from "@/components/admission/country-meta";
import LessonProvenance from "@/components/lesson/LessonProvenance";
import { ProPaywall } from "@/components/ProPaywall";
import { MAJORS_COPY } from "@/components/lesson/provenance-copy";
import { usePro } from "@/hooks/usePro";
import type { AiExposure, MajorDetail, MajorFigure } from "@/lib/majors/detail-wire";
import type { MajorUniversity } from "@/lib/majors/universities";
import { isMajorClusterFree } from "@/lib/pro/majors";
import { cn } from "@/lib/utils";
import { resolveFeeds } from "@/data/majors/feeds";
import {
  SUBJECT_LABEL,
  clusterOf,
  say,
  type Lang,
  type Major,
} from "@/data/majors/layout";
import { useMajorDetail } from "./use-major-detail";

/**
 * One major, opened over the board.
 *
 * Ordered by what a seventeen-year-old asks in the order they ask it: what is
 * this, what do I need to be good at now, how long and how much, where does it
 * lead — and then the two questions no university publishes, which are what it
 * closes and how exposed the work is.
 *
 * The last three sections are **researched rather than written**, and that is
 * what shapes how they render. Every number arrives as a figure carrying the
 * page it was read off (`lib/content/majors.ts` refuses a file where prose
 * prints a number no figure holds), so each one is printed beside its
 * publisher and links there — the reader can check it, which is the only thing
 * that makes a salary on this screen worth printing at all. Where research has
 * not reached a plate the section still appears and says so, unchanged from
 * the day it shipped: a missing answer reads better than an invented one.
 */

const COPY = {
  close: { uz: "Yopish", en: "Close" },
  study: { uz: "Nima oʻqiysiz", en: "What you study" },
  subjects: { uz: "Hozir kuchli boʻlishi kerak", en: "Be good at these now" },
  facts: { uz: "Raqamlar", en: "The numbers" },
  years: { uz: "Necha yil", en: "Length" },
  cost: { uz: "Narx darajasi", en: "Cost tier" },
  route: { uz: "Qayerda oʻqiladi", en: "Where it's taught" },
  isced: { uz: "Xalqaro kod", en: "ISCED code" },
  leadsTo: { uz: "Qaysi ishlarga olib boradi", en: "Where it leads" },
  leadsNone: {
    uz: "Bu yoʻnalish olib boradigan ish hali kasblar xaritasida yoʻq.",
    en: "The career map has no plate yet for the work this leads to.",
  },
  closes: { uz: "Nimani yopadi", en: "What it closes" },
  fit: { uz: "Sizga mosligi", en: "Fit for you" },
  fitNote: {
    uz: "Qiziqish testi javoblaringiz bilan solishtirildi. Bu qobiliyat emas — nima yoqishi haqidagi baho.",
    en: "Measured against your interest test. This is about what you'd enjoy, not what you can do.",
  },
  pending: {
    uz: "Bu boʻlim tekshirilgan tadqiqotdan toʻldiriladi: har bir raqam oʻz manbasi bilan chiqadi.",
    en: "This section fills in from verified research — every figure arrives with the source it was read from.",
  },
  earnings: { uz: "Maosh va ishga joylashish", en: "Earnings & employment" },
  where: { uz: "Qaysi universitetlarda", en: "Which universities" },
  whereNote: {
    uz: "Bizning tekshirilgan roʻyxatimizdan — har bir raqam universitetning oʻz sahifasiga havolalangan.",
    en: "From our researched list — every figure is cited to the university's own page.",
  },
  whereAll: { uz: "Barcha universitetlar", en: "All universities" },
  whereMore: { uz: "Yana koʻrsatish", en: "Show more" },
  whereLess: { uz: "Kamroq koʻrsatish", en: "Show less" },
  whereEmpty: {
    uz: "Bu yoʻnalish boʻyicha tekshirilgan universitet hali yoʻq. Roʻyxat toʻldirilgani sari shu yerda paydo boʻladi.",
    en: "No researched university teaches this yet. They appear here as the list fills in.",
  },
  bandShort: { uz: "IELTS", en: "IELTS" },
  perYear: { uz: "yiliga", en: "a year" },
  deadlineShort: { uz: "Muddat", en: "Deadline" },
  ma: { uz: "magistratura", en: "master's" },
  ai: { uz: "AI bu ishni oladimi", en: "Will AI take this work" },
  loading: { uz: "Yuklanmoqda…", en: "Loading…" },
  aiExposed: { uz: "AI bajara oladigan vazifalar", en: "Tasks AI can do" },
  aiDurable: { uz: "Odamda qoladigan vazifalar", en: "Tasks that stay with a person" },
  low: { uz: "Past taʼsir", en: "Low exposure" },
  moderate: { uz: "Oʻrtacha taʼsir", en: "Moderate exposure" },
  high: { uz: "Yuqori taʼsir", en: "High exposure" },
  sources: { uz: "Manbalar", en: "Sources" },
  checked: { uz: "Tekshirilgan", en: "Checked" },
  uz: { uz: "Oʻzbekistonda", en: "In Uzbekistan" },
  abroad: { uz: "Chet elda", en: "Abroad" },
  both: { uz: "Ikkalasida ham", en: "Both" },
  yrs: { uz: "yil", en: "yrs" },
  lockTitle: {
    uz: "Bu yoʻnalishning toʻliq tahlili — Pro'da",
    en: "The full reading of this major is Pro",
  },
  lockBody: {
    uz: "Qaysi kasblarga olib borishi, nimani yopishi, maosh va ishga joylashish, universitetlar hamda AI taʼsiri — tekshirilgan manbalar bilan. IT yoʻnalishlari hamma uchun ochiq: avval bittasini koʻrib chiqing.",
    en: "Career paths, trade-offs, earnings and employment, universities, and AI exposure — backed by verified sources. IT majors are open to everyone; explore one there first.",
  },
  lockHint: {
    uz: "Bepul: barcha IT yoʻnalishlari · Pro: 10 ta sohaning barchasi",
    en: "Free: every IT major · Pro: all 10 clusters",
  },
  lockCta: { uz: "IT yoʻnalishini ochish", en: "Open an IT major" },
} as const;

/* A popular major matches most of the corpus, and a plate that lists every one
   of them buries the AI section below it. Show a handful, grow on request. */
const UNIS_FIRST = 5;
const UNIS_STEP = 10;

export function MajorPanel({
  major,
  lang,
  titleId,
  fit,
  universities,
  onClose,
  onSelectFreeSample,
}: {
  major: Major;
  lang: Lang;
  titleId: string;
  fit: number | undefined;
  /** Resolved by the server page — see `lib/majors/universities.ts`. */
  universities: MajorUniversity[];
  onClose: () => void;
  onSelectFreeSample: () => void;
}) {
  const t = (k: keyof typeof COPY) => say(COPY[k], lang);
  // The catalogue keys this panel by major id, so a new plate starts collapsed.
  const [unisShown, setUnisShown] = useState(UNIS_FIRST);
  const cluster = clusterOf(major.cluster);
  const free = isMajorClusterFree(major.cluster);
  const { isPro, loading: proLoading } = usePro();
  const unlocked = free || isPro;
  /* Fetched on open rather than handed down by the page: `/majors` is one
     static document holding all 85 plates, and resolving the research on the
     server would put every researched answer into the HTML of a page where a
     reader opens one. See `use-major-detail.ts`. */
  const { detail, loading } = useMajorDetail(major.id, unlocked);
  const waiting = (!free && proLoading) || (unlocked && loading);
  /* Resolved here rather than in the list so an id the corpus has dropped
     disappears from the section instead of rendering an empty bullet. */
  const jobs = resolveFeeds(major.feeds);
  const route = major.route === "both" ? t("both") : major.route === "uz" ? t("uz") : t("abroad");

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Nothing comes before the title but the close control — the same rule
          the job panel keeps. */}
      <div className="flex items-start gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0 flex-1">
          {/* Cluster and the provenance pill share the line above the title,
              the way the job panel pairs its kind chip with the same card.
              Method only — `sources={[]}`: the bibliography is printed at the
              foot of this panel with live links, and a second copy of it
              inside the card would be the same list twice. */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: cluster.color }}
            >
              <span aria-hidden className="h-[7px] w-[7px] rounded-full" style={{ background: cluster.color }} />
              {say(cluster.name, lang)}
            </span>
            <LessonProvenance sources={[]} lang={lang} variant="majors" />
          </div>
          <h2 id={titleId} className="mt-1 text-xl font-semibold leading-tight tracking-tight">
            {say(major.name, lang)}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground ring-1 ring-foreground/10 transition-colors hover:bg-surface hover:text-foreground"
        >
          <X size={15} weight="bold" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
        {fit != null && (
          <section>
            <SectionTitle>{t("fit")}</SectionTitle>
            <div className="mt-2 flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-border">
                <div
                  className="h-full rounded-full transition-[width] duration-500"
                  style={{ width: `${fit}%`, background: cluster.color }}
                />
              </div>
              <span className="text-sm font-bold tabular-nums">{fit}%</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{t("fitNote")}</p>
          </section>
        )}

        <section>
          <SectionTitle>{t("study")}</SectionTitle>
          <p className="mt-1.5 text-sm leading-relaxed">{say(major.blurb, lang)}</p>
        </section>

        <section>
          <SectionTitle>{t("subjects")}</SectionTitle>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {major.subjects.map((s) => (
              <span
                key={s}
                className="rounded-full bg-surface px-2.5 py-1 text-xs font-medium ring-1 ring-foreground/10"
              >
                {say(SUBJECT_LABEL[s], lang)}
              </span>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle>{t("facts")}</SectionTitle>
          <dl className="mt-2 divide-y divide-border rounded-lg ring-1 ring-foreground/10">
            <Row label={t("years")} value={`${major.years} ${t("yrs")}`} />
            <Row label={t("cost")} value={"$".repeat(major.cost)} />
            <Row label={t("route")} value={route} />
            {/* Not decoration: this code is the key the OECD earnings and
                Eurostat employment figures are published against, which is
                what will let the two sections below print a cited number
                instead of an opinion. */}
            <Row label={t("isced")} value={`ISCED-F ${major.isced}`} mono />
          </dl>
        </section>

        {waiting ? (
          <MajorBodySkeleton />
        ) : !unlocked ? (
          <ProPaywall
            variant="page"
            className="min-h-0 px-0 py-4"
            title={t("lockTitle")}
            description={t("lockBody")}
            freeHint={t("lockHint")}
            secondaryLabel={t("lockCta")}
            secondaryOnClick={onSelectFreeSample}
          />
        ) : (
          <>
        <section>
          <SectionTitle>{t("leadsTo")}</SectionTitle>
          {/* Links, because `feeds` is job ids now and every plate is its own
              static page at `/job/<field>/<job>`. The name comes out of the
              frozen `feeds.json`, so this stays clear of the kasb barrel —
              see `data/majors/feeds.ts`. */}
          {jobs.length === 0 ? (
            <p className="mt-2 text-sm opacity-60">{t("leadsNone")}</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {jobs.map((job) => (
                <li key={job.id} className="flex items-center gap-2 text-sm">
                  <span aria-hidden className="h-1 w-1 shrink-0 rounded-full" style={{ background: cluster.color }} />
                  <a href={job.href} className="underline-offset-2 hover:underline">
                    {say(job.name, lang)}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>

        {major.closes && (
          <section className="rounded-lg border border-amber-500/30 bg-amber-500/[0.06] p-3.5">
            <SectionTitle>{t("closes")}</SectionTitle>
            <p className="mt-1.5 text-sm leading-relaxed">{say(major.closes, lang)}</p>
          </section>
        )}

        {detail ? (
          <section>
            <SectionTitle>{t("earnings")}</SectionTitle>
            <p className="mt-1.5 text-sm leading-relaxed">{say(detail.earnings.summary, lang)}</p>
            <FigureList figures={detail.earnings.figures} detail={detail} lang={lang} />
          </section>
        ) : (
          <Pending title={t("earnings")} note={loading ? t("loading") : t("pending")} />
        )}

        {/* The one researched section that is wired: the universities come out
            of `content/admission/universities/`, joined on this major's ISCED-F
            code by the server page. Empty is the normal state for most plates
            today and says so — the same rule the two sections around it keep,
            and the reason this is not hidden when there is nothing in it. */}
        {universities.length === 0 ? (
          <Pending title={t("where")} note={t("whereEmpty")} />
        ) : (
          <section>
            <SectionTitle>{t("where")}</SectionTitle>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {t("whereNote")}
            </p>
            <ul className="mt-2 space-y-1.5">
              {universities.slice(0, unisShown).map((u) => (
                <UniRowItem key={u.id} uni={u} lang={lang} t={t} />
              ))}
            </ul>
            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              {universities.length > UNIS_FIRST && (
                <button
                  type="button"
                  onClick={() =>
                    setUnisShown((n) =>
                      n >= universities.length ? UNIS_FIRST : n + UNIS_STEP,
                    )
                  }
                  className="inline-flex items-center rounded-md border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  {unisShown >= universities.length
                    ? t("whereLess")
                    : `${t("whereMore")} (${universities.length - unisShown})`}
                </button>
              )}
              {/* The list is the fuller reading — filters, alternatives to
                  IELTS, the citations behind each figure. This section is the
                  two lines of it that answer *this* plate. */}
              <a
                href="/admission/universities"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                {t("whereAll")} →
              </a>
            </div>
          </section>
        )}

        {detail ? (
          <section>
            <div className="flex items-center justify-between gap-3">
              <SectionTitle>{t("ai")}</SectionTitle>
              <ExposureBadge level={detail.ai.exposure} label={t(detail.ai.exposure)} />
            </div>
            <p className="mt-1.5 text-sm leading-relaxed">{say(detail.ai.summary, lang)}</p>

            {/* Two lists, never one verdict. An index scores *tasks*, so the
                honest shape of the answer is which of this field's tasks it
                scores and which it does not — a reader deciding on a degree
                needs to know what the work becomes, not whether to panic. */}
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <TaskList title={t("aiExposed")} items={detail.ai.exposed} lang={lang} tone="exposed" />
              <TaskList title={t("aiDurable")} items={detail.ai.durable} lang={lang} tone="durable" />
            </div>

            <FigureList figures={detail.ai.figures} detail={detail} lang={lang} />
          </section>
        ) : (
          <Pending title={t("ai")} note={loading ? t("loading") : t("pending")} />
        )}

        {/* One list at the foot, after both researched sections, because it
            backs them both — every figure above already links to its own page,
            and this is the bibliography a reader who wants to check the lot
            reads instead of clicking eight links to find out who published
            what. */}
        {detail && (
          <section className="border-t border-border pt-4">
            <div className="flex items-baseline justify-between gap-3">
              <SectionTitle>{t("sources")}</SectionTitle>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {t("checked")} {isoDay(detail.updated, lang)}
              </span>
            </div>
            {/* Read from the provenance card's own copy rather than restated
                here: a claim about how the research is made must not exist
                twice, or the two copies drift and the reader who finds them
                disagreeing has a reason to believe neither. */}
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {MAJORS_COPY[lang].sourcesNote}
            </p>
            <ol className="mt-2 space-y-1.5">
              {detail.sources.map((s) => (
                <li key={s.url} className="text-xs leading-relaxed text-muted-foreground">
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline-offset-2 hover:text-foreground hover:underline"
                  >
                    <span className="font-medium text-foreground">{s.publisher}</span>, {s.title} (
                    {s.year})
                  </a>
                </li>
              ))}
            </ol>
          </section>
        )}
          </>
        )}
      </div>
    </div>
  );
}

/** Holds the gate's space while account access and the paid payload resolve. */
function MajorBodySkeleton() {
  return (
    <div aria-label="Loading major details" className="space-y-5 animate-pulse">
      <div className="space-y-2">
        <div className="h-3 w-32 rounded bg-border" />
        <div className="h-3 w-full rounded bg-border/70" />
        <div className="h-3 w-4/5 rounded bg-border/70" />
      </div>
      <div className="space-y-2">
        <div className="h-3 w-40 rounded bg-border" />
        <div className="h-20 rounded-lg bg-border/50" />
      </div>
    </div>
  );
}

/**
 * The figures behind a researched section.
 *
 * The value carries the type weight, not the label: this is the one part of
 * the panel a reader scans rather than reads, and on a plate with four figures
 * the numbers have to be findable without reading four sentences. Each is a
 * link to the page it was read off — a salary nobody can check is an opinion
 * with a dollar sign on it, which is exactly what this section refused to
 * print for as long as it was empty.
 */
function FigureList({
  figures,
  detail,
  lang,
}: {
  figures: MajorFigure[];
  detail: MajorDetail;
  lang: Lang;
}) {
  if (figures.length === 0) return null;
  const publisherOf = (url: string) => detail.sources.find((s) => s.url === url)?.publisher ?? "";

  return (
    <ul className="mt-3 space-y-2">
      {figures.map((f, i) => (
        <li key={`${f.sourceUrl}-${i}`} className="rounded-lg p-2.5 ring-1 ring-foreground/10">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 text-xs text-muted-foreground">{say(f.label, lang)}</span>
            <span className="shrink-0 text-sm font-bold tabular-nums">{f.value}</span>
          </div>
          {f.note && (
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {say(f.note, lang)}
            </p>
          )}
          <a
            href={f.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            {publisherOf(f.sourceUrl)}
            <ArrowSquareOut size={11} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The exposure band, as a word rather than a score.
 *
 * The published indices run on different scales — ILO 0–1 over ISCO groups,
 * the OECD over tasks, WEF over employer surveys — so averaging them into one
 * decimal would invent a precision none of them claims. The band is the
 * reading; the figures under it are the evidence.
 */
const EXPOSURE_TONE: Record<AiExposure, string> = {
  low: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/30 dark:text-emerald-400",
  moderate: "bg-amber-500/10 text-amber-700 ring-amber-500/30 dark:text-amber-400",
  high: "bg-rose-500/10 text-rose-700 ring-rose-500/30 dark:text-rose-400",
};

function ExposureBadge({ level, label }: { level: AiExposure; label: string }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
        EXPOSURE_TONE[level],
      )}
    >
      {label}
    </span>
  );
}

function TaskList({
  title,
  items,
  lang,
  tone,
}: {
  title: string;
  items: readonly (string | { uz: string; en: string })[];
  lang: Lang;
  tone: "exposed" | "durable";
}) {
  return (
    <div className="rounded-lg bg-surface p-2.5 ring-1 ring-foreground/10">
      <h4 className="text-[11px] font-semibold text-muted-foreground">{title}</h4>
      <ul className="mt-1.5 space-y-1">
        {items.map((item, i) => (
          <li key={i} className="flex gap-1.5 text-xs leading-relaxed">
            <span
              aria-hidden
              className={cn(
                "mt-1.5 h-1 w-1 shrink-0 rounded-full",
                tone === "exposed" ? "bg-amber-500" : "bg-emerald-500",
              )}
            />
            <span>{say(item, lang)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </h3>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("text-sm font-semibold", mono && "font-mono text-xs")}>{value}</dd>
    </div>
  );
}

/** A section that exists, is named, and honestly has nothing in it yet. */
function Pending({ title, note }: { title: string; note: string }) {
  return (
    <section className="rounded-lg border border-dashed border-border p-3.5">
      <SectionTitle>{title}</SectionTitle>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{note}</p>
    </section>
  );
}

/**
 * One university, as three facts and a link.
 *
 * Band first because on a site selling IELTS preparation that is the number
 * the reader arrived holding, and it is what decides whether a row is on the
 * table at all — the same reason the join sorts on it. The deadline is
 * formatted by splitting the ISO string rather than through `new Date()`: an
 * instant puts the same deadline on different days for a reader in Tashkent
 * and one in London, and a locale-formatted date breaks hydration.
 */
function UniRowItem({
  uni,
  lang,
  t,
}: {
  uni: MajorUniversity;
  lang: Lang;
  t: (k: keyof typeof COPY) => string;
}) {
  return (
    <li>
      <a
        href={uni.website}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-start gap-2.5 rounded-lg p-2.5 ring-1 ring-foreground/10 transition-colors hover:bg-surface"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5">
            <span className="truncate text-sm font-semibold">{uni.name}</span>
            {uni.level === "master" && (
              <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {t("ma")}
              </span>
            )}
          </span>
          {/* The matching programme's own name, which is what a reader takes
              to the university's search box. */}
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {uni.city}, {COUNTRY_META[uni.country as CountryCode]?.name ?? uni.country} ·{" "}
            {uni.programs.join(", ")}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] tabular-nums text-muted-foreground">
            <span className="font-semibold text-foreground">
              {uni.band === null ? (uni.englishNote ?? "—") : `${t("bandShort")} ${uni.band.toFixed(1)}`}
            </span>
            <span>${uni.tuitionUsd.toLocaleString("en-US")} {t("perYear")}</span>
            <span>
              {t("deadlineShort")} {isoDay(uni.deadline, lang)}
            </span>
          </span>
        </span>
        <ArrowSquareOut size={13} className="mt-0.5 shrink-0 text-muted-foreground" />
      </a>
    </li>
  );
}

const MONTH = {
  uz: ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
} as const;

/** `2027-04-30` → `30 apr 2027`. String arithmetic, never `new Date()`. */
function isoDay(iso: string, lang: Lang): string {
  const [y, m, d] = iso.split("-");
  const month = MONTH[lang][Number(m) - 1] ?? m;
  return `${Number(d)} ${month} ${y}`;
}
