"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Buildings, GraduationCap } from "@phosphor-icons/react";

import { ACTION, GHOST, ReceiptLayout, Stat } from "@/components/drills/productive/shell";
import { BoardShell } from "@/components/drills/productive/shell";
import { LangSwitch } from "@/components/kasb/lang-switch";
import { say, type Bilingual, type Lang } from "@/data/majors/layout";
import type { MajorAvailability } from "@/lib/majors/availability";
import type { MajorAnswers } from "@/lib/majors/quiz-model";
import { encodeMajors } from "@/lib/majors/quiz-core";
import { cn } from "@/lib/utils";
import {
  matchMajors,
  type Compromise,
  type MajorMatch,
  type Readiness,
} from "@/lib/majors/quiz-match";

const COPY = {
  eyebrow: { uz: "Natija", en: "Your result" },
  title: { uz: "Senga eng yaqin oltita yoʻnalish", en: "The six closest to you" },
  note: {
    uz: "Bu tanlov emas, boshlanish nuqtasi. Har birini ochib, nima oʻqilishini va nimani yopishini koʻr.",
    en: "This is a starting point, not a decision. Open each one and see what it actually involves.",
  },
  openMap: { uz: "Xaritada koʻrish", en: "See them on the map" },
  again: { uz: "Qaytadan", en: "Take it again" },
  // The consultation this result leads to. Offered here rather than before the
  // quiz because this is the moment the question changes from "what suits me"
  // to "what do I actually do now", which is the one a person wants to ask out
  // loud — and the one a list of six plates cannot answer.
  survivors: { uz: "shartlaringga mos", en: "fit your conditions" },
  top: { uz: "Eng yaqini", en: "Closest" },
  best: { uz: "Eng mosi", en: "Best match" },
  years: { uz: "yil", en: "yrs" },
  subjects: { uz: "Kirish fanlari", en: "Entrance subjects" },
  universities: { uz: "Qayerda oʻqiladi", en: "Where it's taught" },
  from: { uz: "dan", en: "from" },
  band: { uz: "IELTS", en: "IELTS" },
  sharedNote: {
    uz: "Bu raqam soha boʻyicha — xaritada shu kodni boʻlishadigan boshqa yoʻnalishlar ham bor.",
    en: "That count is for the field — other majors on the map share this code.",
  },
} as const;

const READINESS: Record<Readiness, { label: Bilingual; tone: "good" | "warn" | "bad" | "plain" }> = {
  reachable: {
    label: { uz: "Ballaring yetadigan koʻrinadi", en: "Looks within reach" },
    tone: "good",
  },
  stretch: {
    label: { uz: "Biroz tirishish kerak", en: "A stretch" },
    tone: "warn",
  },
  work: {
    label: { uz: "Fanlar ustida ishlash kerak", en: "Needs work on the subjects" },
    tone: "bad",
  },
  unknown: { label: { uz: "—", en: "—" }, tone: "plain" },
};

const COMPROMISE: Record<Exclude<Compromise, null>, Bilingual> = {
  route: { uz: "Joy sharti kengaytirildi", en: "Widened where" },
  cost: { uz: "Toʻlov shartidan yuqori", en: "Above your budget" },
  years: { uz: "Aytganingdan uzunroq", en: "Longer than you said" },
};

/**
 * The result.
 *
 * Six plates, each with the four things a seventeen-year-old is actually
 * deciding between: what it is, how long, whether their subjects get them in,
 * and — where the research exists — where it is taught and what it costs.
 *
 * The university line is the one that will change most, and it changes on its
 * own: `availability` is joined on the server from the researched corpus, and a
 * major with nothing behind it simply prints no line. It never moves a plate up
 * or down the page, which `quiz-match.test.ts` asserts.
 */
export function MajorsResult({
  constraints,
  answers,
  code,
  availability,
  lang,
}: {
  constraints: number[];
  answers: MajorAnswers;
  code: string | null;
  availability: Record<string, MajorAvailability>;
  lang: Lang;
}) {
  const t = (k: keyof typeof COPY) => say(COPY[k], lang);

  const result = useMemo(
    () => matchMajors(constraints, answers, { availability }),
    [constraints, answers, availability],
  );

  const share = code ?? encodeMajors(constraints, answers);
  const top = result.matches[0];

  return (
    <BoardShell
      back="/majors"
      backLabel={say({ uz: "Ortga", en: "Back" }, lang)}
      dot="bg-primary"
      title={say(COPY.eyebrow, lang)}
      srTitle={t("title")}
      badge={<LangSwitch lang={lang} />}
    >
      <ReceiptLayout
        width="wide"
        eyebrow={t("eyebrow")}
        eyebrowClass="text-primary"
        title={t("title")}
        note={t("note")}
        stats={
          <>
            <Stat label={t("top")} value={say(top.major.name, lang)} />
            <Stat label="%" value={`${top.percent}`} tone="good" />
            <Stat label={t("survivors")} value={`${result.survivors}`} />
          </>
        }
        actions={
          <>
            {/* The map, ordered by this result — which is what `?y=` is for. */}
            <Link href={`/majors?y=${encodeURIComponent(share)}`} className={ACTION}>
              {t("openMap")}
              <ArrowRight size={16} weight="bold" />
            </Link>
            <Link href="/majors/test" className={GHOST}>
              {t("again")}
            </Link>
          </>
        }
      >
        <ul className="grid items-start gap-3 md:grid-cols-2 lg:grid-cols-3">
          {result.matches.map((match, i) => (
            <MatchCard key={match.id} rank={i + 1} match={match} lang={lang} />
          ))}
        </ul>
      </ReceiptLayout>
    </BoardShell>
  );
}

/**
 * One plate in the three-across grid. Each card is only as tall as what it
 * holds — stretching them to the row left short plates mostly empty.
 */
function MatchCard({ rank, match, lang }: { rank: number; match: MajorMatch; lang: Lang }) {
  const { major, availability } = match;
  const readiness = READINESS[match.readiness];
  const top = rank === 1;

  return (
    <li
      className={cn(
        "flex flex-col rounded-xl border p-3.5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md hover:shadow-primary/5",
        top ? "border-primary/40 bg-primary/[0.05]" : "border-border bg-background/60",
      )}
    >
      <div className="flex items-start gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted/70">
            #{rank}
            {top && <span className="ml-1.5 text-primary">{say(COPY.best, lang)}</span>}
          </p>
          <p className="text-sm font-semibold leading-snug tracking-tight">{say(major.name, lang)}</p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-lg px-2 py-1 text-sm font-bold tabular-nums leading-none",
            top ? "bg-primary text-white" : "bg-primary/10 text-primary",
          )}
        >
          {match.percent}%
        </span>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-muted">{say(match.why, lang)}</p>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="rounded bg-secondary/60 px-1.5 py-0.5 font-semibold tabular-nums">
          {major.years} {say(COPY.years, lang)}
        </span>
        {match.readiness !== "unknown" && (
          <span
            className={`rounded px-1.5 py-0.5 font-semibold ${
              readiness.tone === "good"
                ? "bg-primary/10 text-primary"
                : readiness.tone === "warn"
                  ? "bg-gold/15 text-gold"
                  : "bg-coral/10 text-coral"
            }`}
          >
            {say(readiness.label, lang)}
          </span>
        )}
        {match.compromise && (
          <span className="rounded bg-gold/15 px-1.5 py-0.5 font-semibold text-gold">
            {say(COMPROMISE[match.compromise], lang)}
          </span>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-start gap-1.5 text-[11px] text-muted">
        <GraduationCap size={13} weight="bold" className="mt-px" aria-hidden />
        <span className="font-semibold uppercase tracking-wider">{say(COPY.subjects, lang)}:</span>
        <span>{major.subjects.join(" · ")}</span>
      </div>

      {availability && (
        <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-border/70 bg-card px-2.5 py-2 text-[11px]">
          <Buildings size={13} weight="bold" className="mt-0.5 shrink-0 text-muted" aria-hidden />
          <p className="leading-relaxed text-muted">
            <span className="font-semibold text-foreground">
              {availability.count} {say(COPY.universities, lang).toLowerCase()}
            </span>
            {" · "}
            {say(COPY.band, lang)} {availability.minBand}
            {" · "}
            {say(COPY.from, lang)} ${availability.minTuitionUsd.toLocaleString("en-US")}
            {availability.countries.length > 0 && ` · ${availability.countries.join(", ")}`}
            {/* Fifteen universities teach 0613, not "AI & machine learning".
                Where the code is shared the copy has to say so, or the figure
                claims a precision the join does not have. */}
            {availability.sharedWith > 1 && (
              <span className="block opacity-80">{say(COPY.sharedNote, lang)}</span>
            )}
          </p>
        </div>
      )}

      {major.closes && (
        <p className="mt-2 rounded-lg border-l-2 border-gold/60 bg-gold/5 px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground">
          {say(major.closes, lang)}
        </p>
      )}
    </li>
  );
}
