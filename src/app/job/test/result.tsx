"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import {
  ArrowRight,
  BookmarkSimple,
  Check,
  GraduationCap,
  MapTrifold,
  ShareNetwork,
} from "@phosphor-icons/react";

import {
  ACTION,
  GHOST,
  ReceiptLayout,
  Stat,
} from "@/components/drills/productive/shell";
import { ProBadge } from "@/components/ProPaywall";
import { FIELDS } from "@/data/kasb/fields";
import { fieldCopy } from "@/data/kasb/field-copy";
import {
  KIND_META,
  PAY_SOURCED,
  countryName,
  formatUsd,
  say,
  type Bilingual,
  type JobKind,
  type KasbCountry,
  type Lang,
} from "@/data/kasb/layout";
import { TYPE_SHORT, type RiasecType } from "@/data/kasb/quiz";
import { useKasbIntent } from "@/hooks/useKasbIntent";
import { useAuth } from "@/context/AuthContext";
import { englishOf, encodeAnswers, type Answers } from "@/lib/kasb/quiz-core";
import { isKasbFieldFree } from "@/lib/pro/kasb";
import { cn } from "@/lib/utils";

import { Compass } from "./compass";

/** Mirrors `QuizMatch` in `lib/kasb/quiz-match`, which is server-only. */
type Match = {
  id: string;
  name: Bilingual;
  kind: JobKind;
  degree: boolean;
  fieldSlug: string;
  fieldLabel: string;
  href: string;
  payUsd: number;
  payCountry: KasbCountry;
  band: Bilingual;
  why: Bilingual;
  match: number;
  /** Set when a constraint had to be relaxed to offer this plate at all. */
  compromise?: "route" | "zone";
};

type Payload = {
  matches: Match[];
  fields: Array<{ slug: string; label: string; href: string; score: number }>;
  /** The reader's three-letter Holland code, strongest first. */
  code: RiasecType[];
  /** True when the answers expressed no direction at all. */
  flat: boolean;
};

const COPY = {
  eyebrow: { uz: "Test tugadi", en: "Quiz complete" },
  fallbackTitle: { uz: "Sening yoʻnalishing", en: "Your direction" },
  note: {
    uz: "823 ta ishdan oltitasi senga eng yaqin turibdi. Har biri xaritada — ochib, kuning qanday oʻtishini oʻqishing mumkin.",
    en: "Six jobs out of 823 sit closest to you. Each one is on the map — open it and read what the day actually looks like.",
  },
  statField: { uz: "Soha", en: "Field" },
  statMatch: { uz: "Moslik", en: "Match" },
  statOpen: { uz: "Diplomsiz", en: "No degree" },
  dialCaption: {
    uz: "Javoblaring seni shu nuqtaga olib keldi.",
    en: "Your answers landed you here.",
  },
  yourType: { uz: "Sening turing", en: "Your type" },
  flatTitle: { uz: "Yoʻnalish aniqlanmadi", en: "No clear direction" },
  flatNote: {
    uz: "Deyarli hamma kartaga bir xil javob berilgan, shuning uchun qiziqishing qaysi tomonga ekanini ayta olmaymiz. Pastdagilar — shartlaringga toʻgʻri keladigan ishlar, lekin bu tanlov emas. Qaytadan topshirib koʻr: rostini bos, hammasiga «ha» dema.",
    en: "Almost every card got the same answer, so we cannot say which way your interests point. What is below fits your constraints, but it is not a choice about you. Take it again and answer honestly rather than saying yes to everything.",
  },
  compromiseRoute: { uz: "boshqa joydan", en: "different place" },
  compromiseZone: { uz: "koʻproq oʻqish", en: "more study" },
  loading: { uz: "Javoblaring oʻqilyapti…", en: "Reading your answers…" },
  failed: { uz: "Natijani yuklab boʻlmadi.", en: "Could not load the result." },
  saveAll: { uz: "Hammasini saqlash", en: "Save all six" },
  saved: { uz: "Saqlandi", en: "Saved" },
  openMap: { uz: "Xaritani ochish", en: "Open the map" },
  majors: {
    uz: "Qaysi yoʻnalishda oʻqish kerak?",
    en: "Which major gets you there?",
  },
  share: { uz: "Ulashish", en: "Share" },
  copied: { uz: "Nusxa olindi", en: "Link copied" },
  again: { uz: "Qaytadan topshirish", en: "Take it again" },
  shareText: {
    uz: "Men Imora kasb testini topshirdim. Sen ham urinib koʻr:",
    en: "I took the Imora career quiz. Try it:",
  },
  savedNote: {
    uz: "Saqlanganlar xaritada belgilanadi va bosh sahifangda koʻrinadi.",
    en: "Saved jobs are marked on the map and show up on your dashboard.",
  },
  signIn: {
    uz: "Hisobingga kir — saqlaganlaring har qurilmada qoladi.",
    en: "Sign in and your saved jobs follow you to every device.",
  },
  signInCta: { uz: "Kirish", en: "Sign in" },
  englishTitle: {
    uz: "Bu ishlarning koʻpi ingliz tilini soʻraydi",
    en: "Most of these ask for English",
  },
  englishBody: {
    uz: "Masofaviy va chet eldagi ish — ikkalasi ham til bilan ochiladi. Shu yerdan boshlash mumkin.",
    en: "Remote work and work abroad both open with language. This is where to start.",
  },
  englishCta: { uz: "IELTS mashqlarini koʻrish", en: "See the IELTS practice" },
  sampleTag: { uz: "Daraja", en: "Level" },
  sample: {
    uz: "Maosh raqamlari darajani koʻrsatadi — 2025/26 malakali ish haqi nisbatlari asosida, taqqoslash uchun.",
    en: "The salary figures show a level, on 2025/26 skilled-wage gaps — they are for comparing, not a quote.",
  },
  degreeChip: { uz: "diplom", en: "degree" },
  noDegreeChip: { uz: "diplomsiz", en: "no degree" },
} as const;

/**
 * The receipt.
 *
 * `ReceiptLayout` is the drill's own — split out of `Receipt` so this screen
 * could use it rather than copy it. What it deliberately does not take is
 * `record`: a drill's receipt logs a practice session, and a two-minute quiz
 * is not practice. Paying it XP would make the leaderboard farmable by tapping.
 */
export function QuizResult({
  answers,
  code,
  lang,
  point,
  onRestart,
}: {
  answers: Answers;
  code: string | null;
  lang: Lang;
  point: { x: number; y: number };
  onRestart: () => void;
}) {
  const t = (key: keyof typeof COPY) => COPY[key][lang];
  const { user } = useAuth();
  const { intents, setIntent } = useKasbIntent();
  const [copied, setCopied] = useState(false);

  const share = code ?? encodeAnswers(answers);

  const { data, isError } = useQuery<Payload>({
    queryKey: ["kasb-quiz", share],
    // The answers fully determine the answer, so this never goes stale and a
    // reader flipping between the map and their result pays for it once.
    staleTime: Infinity,
    gcTime: 60 * 60 * 1000,
    queryFn: async () => {
      const res = await fetch(`/api/kasb/quiz?j=${encodeURIComponent(share)}`);
      if (!res.ok) throw new Error("quiz");
      return (await res.json()) as Payload;
    },
  });

  const matches = data?.matches;
  const allSaved = Boolean(
    matches?.length &&
      matches.every((m) => intents[m.id] === "interested" || intents[m.id] === "goal"),
  );

  const saveAll = useCallback(() => {
    for (const m of matches ?? []) {
      if (!intents[m.id]) setIntent(m.id, "interested");
    }
  }, [matches, intents, setIntent]);

  const onShare = useCallback(async () => {
    const url = `${window.location.origin}/job/test?j=${share}`;
    const text = COPY.shareText[lang];
    // The native sheet is the whole point on a phone — it is one tap into
    // Telegram, which is where this link actually travels here. Desktop has no
    // sheet, so the clipboard is the fallback, with a confirmation that says
    // something happened.
    if (navigator.share) {
      try {
        await navigator.share({ title: "Imora", text, url });
        return;
      } catch {
        /* dismissed — fall through to the clipboard */
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      /* a browser that refuses both; the address bar already holds the link */
    }
  }, [share, lang]);

  const topField = data?.fields[0];
  const topFieldLabel = useMemo(() => {
    const field = FIELDS.find((f) => f.slug === topField?.slug);
    return field ? fieldCopy(field, lang).label : topField?.label;
  }, [topField, lang]);

  /**
   * The bridge to the rest of the product, shown only when it is true: a
   * reader whose English is already good does not need to be sold lessons, and
   * a result made entirely of local jobs has not earned the claim.
   */
  const englishPitch =
    englishOf(answers) !== "good" &&
    (matches?.filter((m) => m.kind !== "local").length ?? 0) >= 3;

  const openDoors = matches?.filter((m) => !m.degree).length ?? 0;

  return (
    <ReceiptLayout
      eyebrow={t("eyebrow")}
      eyebrowClass="text-primary"
      title={data?.flat ? t("flatTitle") : (topFieldLabel ?? t("fallbackTitle"))}
      note={data?.flat ? t("flatNote") : t("note")}
      stats={
        matches && !data?.flat ? (
          <>
            <Stat label={t("statField")} value={topFieldLabel ?? "—"} />
            <Stat label={t("statMatch")} value={`${matches[0]?.match ?? 0}%`} tone="good" />
            <Stat label={t("statOpen")} value={`${openDoors}/${matches.length}`} />
          </>
        ) : undefined
      }
      actions={
        matches ? (
          <>
            <button
              type="button"
              onClick={saveAll}
              disabled={allSaved}
              className={cn(ACTION, allSaved && "opacity-60")}
            >
              {allSaved ? <Check size={16} weight="bold" /> : <BookmarkSimple size={16} weight="duotone" />}
              {allSaved ? t("saved") : t("saveAll")}
            </button>
            <button type="button" onClick={onShare} className={GHOST}>
              <ShareNetwork size={16} weight="duotone" />
              {copied ? t("copied") : t("share")}
            </button>
          </>
        ) : (
          <button type="button" onClick={onRestart} className={GHOST}>
            {t("again")}
          </button>
        )
      }
    >
      {/* The dial they watched fill up, holding still. A result page that
          opened straight onto a list would throw away the only thing the
          reader actually made. */}
      <div className="flex items-center gap-4 rounded-xl border border-border/70 bg-background/60 p-4">
        {/* Wider than it looks: the drawing carries a gutter for the type
            names either side, so the case fills about 60% of this. */}
        <div className="w-36 shrink-0">
          <Compass point={point} lang={lang} lead={data?.code[0] ?? null} />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          {data && !data.flat && data.code.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted/70">
                {t("yourType")}
              </span>
              {data.code.slice(0, 2).map((type) => (
                <span
                  key={type}
                  className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary"
                >
                  {say(TYPE_SHORT[type], lang)}
                </span>
              ))}
            </p>
          )}
          {topField && !data?.flat && (
            <Link
              href={topField.href}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              <MapTrifold size={15} weight="duotone" />
              {t("openMap")}
            </Link>
          )}
          {/* The other half of the question, and until now a dead end.
              `/majors` has read `?j=` since it shipped and **nothing in the
              repo ever wrote it onto a `/majors` URL** — the ordered map, the
              fit arcs and the panel's fit bar were all built, tested, and
              reachable only by hand-editing an address bar.

              It goes to `/majors/test`, not to `/majors`, because the majors
              quiz reads the same twenty-four interest items this deck just
              asked: the code seeds that channel, so the reader answers only the
              subjects and the values rather than repeating themselves. */}
          {!data?.flat && (
            <Link
              href={`/majors/test?j=${encodeURIComponent(share)}`}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              <GraduationCap size={15} weight="duotone" />
              {t("majors")}
            </Link>
          )}
          {/* Not the note again — that is printed under the title two inches
              above, and a page that says the same sentence twice reads as one
              nobody laid out. */}
          <p className="text-xs leading-relaxed text-muted">
            {allSaved ? t("savedNote") : t("dialCaption")}
          </p>
        </div>
      </div>

      {isError && (
        <p className="rounded-xl bg-module-writing-surface px-4 py-3 text-sm text-module-writing">
          {t("failed")}
        </p>
      )}

      {!matches && !isError && (
        <p className="py-6 text-center text-sm text-muted">{t("loading")}</p>
      )}

      {matches && (
        <>
          <ul className="space-y-2">
            {matches.map((match) => (
              <MatchCard
                key={match.id}
                match={match}
                lang={lang}
                saved={Boolean(intents[match.id])}
                onSave={() => setIntent(match.id, intents[match.id] ? null : "interested")}
              />
            ))}
          </ul>

          {/* The same notice the hub carries, for the same reason: these cards
              print a salary, and until `PAY_SOURCED` flips that number is a
              relative level rather than a figure read off one listing. */}
          {!PAY_SOURCED && (
            <p className="flex items-center gap-2.5 rounded-lg bg-module-start-surface px-3 py-2 text-xs text-module-start">
              <span className="shrink-0 rounded-full border border-current px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                {t("sampleTag")}
              </span>
              <span>{t("sample")}</span>
            </p>
          )}

          {englishPitch && (
            <div className="rounded-xl border border-primary/20 bg-brand-surface p-4">
              <p className="text-sm font-semibold text-foreground">{t("englishTitle")}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{t("englishBody")}</p>
              <Link
                href="/tests"
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                {t("englishCta")}
                <ArrowRight size={13} weight="bold" />
              </Link>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <button
              type="button"
              onClick={onRestart}
              className="font-medium transition-colors hover:text-foreground"
            >
              {t("again")}
            </button>
            {!user && (
              <span className="flex items-center gap-1.5">
                {t("signIn")}
                <Link href="/login" className="font-semibold text-primary hover:underline">
                  {t("signInCta")}
                </Link>
              </span>
            )}
          </div>
        </>
      )}
    </ReceiptLayout>
  );
}

/**
 * One matched plate.
 *
 * The percentage is a ring rather than a number in a corner because six of
 * these are read as a ranking, and a ring is legible at a glance where six
 * two-digit numbers are not. The reason line sits under the name, not in a
 * tooltip: the sentence explaining *why* is the difference between this page
 * and a horoscope, and hiding it behind a hover would lose it on every phone.
 */
function MatchCard({
  match,
  lang,
  saved,
  onSave,
}: {
  match: Match;
  lang: Lang;
  saved: boolean;
  onSave: () => void;
}) {
  const kind = KIND_META[match.kind];
  const locked = !isKasbFieldFree(match.fieldSlug);
  const field = FIELDS.find((f) => f.slug === match.fieldSlug);
  const fieldLabel = field ? fieldCopy(field, lang).label : match.fieldLabel;

  return (
    <li className="flex items-start gap-3 rounded-xl border border-border/70 bg-background/60 p-3">
      <MatchRing value={match.match} />

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            href={match.href}
            className="text-sm font-semibold text-foreground hover:text-primary"
          >
            {say(match.name, lang)}
          </Link>
          {locked && <ProBadge />}
          {match.compromise && (
            <span className="rounded bg-module-start-surface px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-module-start">
              {match.compromise === "route" ? COPY.compromiseRoute[lang] : COPY.compromiseZone[lang]}
            </span>
          )}
        </div>

        <p className="text-xs leading-relaxed text-muted">{say(match.why, lang)}</p>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span
            className="rounded px-1.5 py-0.5 font-semibold"
            style={{ background: kind.surface, color: kind.color }}
          >
            {say(kind.label, lang)}
          </span>
          <span className="rounded bg-foreground/5 px-1.5 py-0.5 text-muted">{fieldLabel}</span>
          <span className="rounded bg-foreground/5 px-1.5 py-0.5 text-muted">
            {match.degree ? COPY.degreeChip[lang] : COPY.noDegreeChip[lang]}
          </span>
          <span className="text-muted">
            {formatUsd(match.payUsd)} · {countryName(match.payCountry, lang)}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onSave}
        aria-pressed={saved}
        aria-label={saved ? COPY.saved[lang] : COPY.saveAll[lang]}
        className={cn(
          "shrink-0 rounded-lg p-1.5 transition-colors",
          saved ? "text-primary" : "text-muted/50 hover:text-foreground",
        )}
      >
        <BookmarkSimple size={16} weight={saved ? "fill" : "regular"} />
      </button>
    </li>
  );
}

/** The match as a ring: readable as a rank without being read as a score. */
function MatchRing({ value }: { value: number }) {
  const r = 15;
  const circumference = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" aria-label={`${value}%`}>
      <svg viewBox="0 0 36 36" className="h-9 w-9 -rotate-90">
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke="color-mix(in oklab, var(--color-foreground) 10%, transparent)"
          strokeWidth="3"
        />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke="var(--color-primary)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${(value / 100) * circumference} ${circumference}`}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold tabular-nums text-foreground">
        {value}
      </span>
    </div>
  );
}
