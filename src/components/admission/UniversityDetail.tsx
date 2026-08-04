"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ChevronDown, ExternalLink, Globe2, MapPin } from "lucide-react";

import { UnderlineTabs } from "@/components/PageTabs";
import { cn } from "@/lib/utils";
import {
  BandScale,
  BookmarkButton,
  CONTROL_BASE,
  FOCUS_RING,
  LogoTile,
  MetaChip,
  StatRow,
  useSavedUniversities,
} from "@/components/admission/universities-shared";
import {
  CITY_SIZE_LABEL,
  formatBand,
  UNI_TYPE_LABEL,
  type University,
} from "@/lib/admission/universities";

type DetailSection = "admissions" | "academics" | "costs" | "students";

const DETAIL_TABS: Array<{ key: DetailSection; label: string }> = [
  { key: "admissions", label: "Admissions" },
  { key: "academics", label: "Academics" },
  { key: "costs", label: "Costs" },
  { key: "students", label: "Students" },
];

function IeltsScoreCard({ uni }: { uni: University }) {
  const { ielts } = uni;
  const sections: Array<{ key: string; label: string; value?: number }> = [
    { key: "L", label: "Listening", value: ielts.listening },
    { key: "R", label: "Reading", value: ielts.reading },
    { key: "W", label: "Writing", value: ielts.writing },
    { key: "S", label: "Speaking", value: ielts.speaking },
  ];
  const hasBreakdown = sections.some((s) => s.value != null);

  return (
    <div className="space-y-7">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          IELTS requirement
        </h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          Minimum Academic bands for typical direct entry.
        </p>
      </div>

      <div>
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <span className="text-[13px] font-medium text-muted-foreground">
            Minimum overall
          </span>
          <span className="text-3xl font-semibold tabular-nums tracking-tight text-foreground">
            {formatBand(ielts.overall)}
          </span>
        </div>
        <BandScale required={ielts.overall} />
      </div>

      {hasBreakdown && (
        <div>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
            Section minima
          </p>
          <div className="grid grid-cols-4 gap-2">
            {sections.map((s) => (
              <div
                key={s.key}
                className="rounded-xl bg-secondary/70 px-2 py-3 text-center"
                title={s.label}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                  {s.key}
                </p>
                <p className="mt-1 text-[17px] font-semibold tabular-nums text-foreground">
                  {formatBand(s.value)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {ielts.note && (
        <p className="text-[13px] leading-relaxed text-muted-foreground">{ielts.note}</p>
      )}
    </div>
  );
}

function DetailPanel({ uni, section }: { uni: University; section: DetailSection }) {
  if (section === "admissions") {
    const rate = uni.admissions.acceptanceRate;
    return (
      <div className="divide-y divide-border/30">
        <StatRow label="Acceptance rate" value={rate != null ? `${rate}%` : "—"} bar={rate} />
        <StatRow label="English policy" value={uni.admissions.englishPolicy} />
        <StatRow label="Main intakes" value={uni.admissions.intakes.join(" · ")} />
        <StatRow label="Application notes" value={uni.admissions.applicationNotes} />
      </div>
    );
  }

  if (section === "academics") {
    return (
      <div className="divide-y divide-border/30">
        <StatRow label="Teaching language" value={uni.academics.teachingLanguage} />
        <StatRow label="Programme length" value={uni.academics.durationNote} />
        <div className="py-4 last:pb-0">
          <p className="text-[13px] text-muted-foreground">Popular programmes</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {uni.academics.popularPrograms.map((p) => (
              <MetaChip key={p}>{p}</MetaChip>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === "costs") {
    return (
      <div className="divide-y divide-border/30">
        <StatRow label="International tuition" value={uni.costs.tuitionIntl} />
        <StatRow label="Living costs" value={uni.costs.living} />
        <StatRow label="Notes" value={uni.costs.currencyNote} />
      </div>
    );
  }

  return (
    <div className="divide-y divide-border/30">
      <StatRow label="Total students" value={uni.students.total} />
      <StatRow
        label="International share"
        value={
          uni.students.internationalPct != null ? `${uni.students.internationalPct}%` : "—"
        }
        bar={uni.students.internationalPct}
      />
      <StatRow label="Notes" value={uni.students.internationalNote} />
    </div>
  );
}

export function UniversityDetail({ uni }: { uni: University }) {
  const [section, setSection] = useState<DetailSection>("admissions");
  const { saved, toggle } = useSavedUniversities();
  const isSaved = saved.includes(uni.id);

  return (
    <div className="animate-in fade-in-50 space-y-8 duration-200">
      <Link
        href="/admission/universities"
        className={cn(
          "group -ml-1 inline-flex items-center gap-1.5 rounded-full px-1 py-0.5",
          "text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground",
          FOCUS_RING,
        )}
      >
        <ArrowLeft className="h-4 w-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
        Browse universities
      </Link>

      {/* Hero */}
      <div className="flex items-start justify-between gap-5">
        <div className="flex min-w-0 items-start gap-5">
          <LogoTile uni={uni} size="lg" />
          <div className="min-w-0 space-y-3">
            <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-foreground sm:text-[32px]">
              {uni.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0" />
                {uni.city}, {uni.country}
              </span>
              {/* Hidden on mobile, where the two halves stack and the rule
                  would dangle at the end of the first line. */}
              <span aria-hidden className="hidden text-border sm:inline">
                |
              </span>
              <span>Also known as: {uni.shortName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <MetaChip>{UNI_TYPE_LABEL[uni.type]}</MetaChip>
              <MetaChip>{CITY_SIZE_LABEL[uni.citySize]}</MetaChip>
              {uni.ranking && (
                <span className="inline-flex items-center rounded-full bg-brand-surface px-3 py-1 text-[12px] font-semibold text-brand-primary">
                  {uni.ranking}
                </span>
              )}
            </div>
          </div>
        </div>

        <BookmarkButton
          saved={isSaved}
          onToggle={() => toggle(uni.id)}
          label={uni.name}
          className="h-10 w-10 rounded-xl bg-card ring-1 ring-black/[0.06]"
        />
      </div>

      {/* Scores + facts */}
      <div className="pane overflow-hidden">
        <div className="grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="flex flex-col border-b border-border/30 p-6 sm:p-8 md:border-b-0 md:border-r">
            <IeltsScoreCard uni={uni} />
            <div className="mt-auto pt-8">
              <a
                href={uni.website}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  CONTROL_BASE,
                  "h-11 bg-brand-primary px-5 text-[14px] font-semibold text-white hover:bg-brand-wine",
                )}
              >
                <Globe2 className="h-4 w-4" />
                Visit website
                <ExternalLink className="h-3.5 w-3.5 opacity-70" />
              </a>
            </div>
          </div>

          <div className="flex flex-col p-6 sm:p-8">
            <UnderlineTabs
              items={DETAIL_TABS}
              active={section}
              onSelect={(k) => setSection(k as DetailSection)}
              className="mb-6"
            />
            <DetailPanel uni={uni} section={section} />
          </div>
        </div>
      </div>

      {/* FAQ */}
      {uni.faqs.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Frequently asked questions
          </h2>
          <div className="space-y-2">
            {uni.faqs.map(({ q, a }, idx) => (
              <details key={q} open={idx === 0} className="pane group px-5 py-1">
                <summary
                  className={cn(
                    "flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg py-4",
                    "text-[14px] font-semibold text-foreground transition-colors hover:text-brand-primary",
                    "[&::-webkit-details-marker]:hidden",
                    FOCUS_RING,
                  )}
                >
                  {q}
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-transform group-open:rotate-180" />
                </summary>
                <p className="pb-4 pr-8 text-[14px] leading-relaxed text-muted-foreground">
                  {a}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
