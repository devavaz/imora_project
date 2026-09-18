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
        <ul className="space-y-3">
          {result.matches.map((match) => (
            <MatchCard key={match.id} match={match} lang={lang} />
          ))}
        </ul>
      </ReceiptLayout>
    </BoardShell>
  );
}

function MatchCard({ match, lang }: { match: MajorMatch; lang: Lang }) {
  const { major, availability } = match;
  const readiness = READINESS[match.readiness];

  return (
    <li className="rounded-2xl border border-border bg-background/60 p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold tracking-tight">{say(major.name, lang)}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted">{say(match.why, lang)}</p>
        </div>
        <span className="shrink-0 rounded-lg bg-primary/10 px-2.5 py-1 text-sm font-bold tabular-nums text-primary">
          {match.percent}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-md bg-secondary/60 px-2 py-1 font-semibold tabular-nums">
          {major.years} {say(COPY.years, lang)}
        </span>
        {match.readiness !== "unknown" && (
          <span
            className={`rounded-md px-2 py-1 font-semibold ${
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
          <span className="rounded-md bg-gold/15 px-2 py-1 font-semibold text-gold">
            {say(COMPROMISE[match.compromise], lang)}
          </span>
        )}
      </div>

      {availability && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-border/70 bg-card px-3 py-2.5 text-xs">
          <Buildings size={15} weight="bold" className="mt-0.5 shrink-0 text-muted" aria-hidden />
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

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
        <GraduationCap size={13} weight="bold" aria-hidden />
        <span className="font-semibold uppercase tracking-wider">{say(COPY.subjects, lang)}:</span>
        <span>{major.subjects.join(" · ")}</span>
      </div>

      {major.closes && (
        <p className="mt-3 rounded-xl border-l-2 border-gold/60 bg-gold/5 px-3 py-2 text-xs leading-relaxed text-foreground">
          {say(major.closes, lang)}
        </p>
      )}
    </li>
  );
}
