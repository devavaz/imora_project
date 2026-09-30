"use client";

import { useEffect, useState } from "react";

import { UnderlineTabs } from "@/components/PageTabs";
import {
  hasUnlockData,
  marksToBand,
  nextUnlock,
  universitiesHref,
  unlocksAt,
  type UnlockLevel,
} from "@/lib/admission/band-unlocks";
import { FigureRow, ReportBlock, ReportLink, ReportNote } from "./ScoreReport";

const LEVEL_KEY = "imora.unlock-level";

const LEVEL_TABS = [
  { key: "bachelor", label: "Bachelor's" },
  { key: "master", label: "Master's" },
];

function readLevel(): UnlockLevel {
  try {
    return window.localStorage.getItem(LEVEL_KEY) === "master" ? "master" : "bachelor";
  } catch {
    return "bachelor";
  }
}

const fmt = (b: number) => b.toFixed(1);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * "Where this band takes you" — what the band opens, and what the next half
 * band would add, counted from the universities corpus
 * (`lib/admission/band-unlocks.ts`).
 *
 * Built only from parts the report and the app already have: `ReportBlock`
 * for the section, `UnderlineTabs` for the degree switch, the band box's own
 * `FigureRow` tiles, `ReportNote` for the sentences and `ReportLink` for the
 * button — so it reads as one more section of the same report.
 */
export function BandUnlocks({
  band,
  skill,
  score,
  total,
}: {
  band: number;
  skill: "reading" | "listening";
  score: number;
  total: number;
}) {
  // Server and first client render agree on "bachelor"; the saved choice is
  // read after mount so a static page cannot tear hydration.
  const [level, setLevelState] = useState<UnlockLevel>("bachelor");
  /* eslint-disable react-hooks/set-state-in-effect -- localStorage is only readable after mount. */
  useEffect(() => setLevelState(readLevel()), []);
  /* eslint-enable react-hooks/set-state-in-effect */
  const setLevel = (key: string) => {
    const next: UnlockLevel = key === "master" ? "master" : "bachelor";
    setLevelState(next);
    try {
      window.localStorage.setItem(LEVEL_KEY, next);
    } catch {
      /* private mode: the choice lasts this report only */
    }
  };

  // No researched universities yet: the card has nothing true to say.
  if (!hasUnlockData("bachelor") && !hasUnlockData("master")) return null;

  const now = unlocksAt(band, level);
  const next = nextUnlock(band, level);
  const marks = next ? marksToBand(skill, score, total, next.band) : null;
  const skillName = skill === "reading" ? "Reading" : "Listening";

  const where = now.universities > 0 ? `Across ${plural(now.countries, "country", "countries")}.` : null;
  const nextLine = next && (
    <ReportNote lead={where ?? `Reach ${fmt(next.band)}`}>
      {where && `Reach ${fmt(next.band)} `}
      {now.universities > 0
        ? `and ${plural(next.addedUniversities, "more university", "more universities")} open`
        : `and your first ${plural(next.addedUniversities, "university", "universities")} open`}
      {next.addedScholarships > 0 && `, ${next.addedScholarships} with a full scholarship`}.
      {marks != null && ` That's ${plural(marks, "more correct answer")} on this paper.`}
    </ReportNote>
  );
  const basis = (
    <ReportNote>Based on your {skillName} band. Universities check your overall band.</ReportNote>
  );

  return (
    <ReportBlock heading="Where this band takes you">
      <UnderlineTabs items={LEVEL_TABS} active={level} onSelect={setLevel} className="mb-3" />

      {now.universities > 0 ? (
        <FigureRow
          columns="grid-cols-2"
          cells={[
            { label: "Universities", value: now.universities },
            { label: "Full scholarships", value: now.fullScholarships },
          ]}
          notes={
            <>
              {nextLine ?? (where && <ReportNote lead={where} />)}
              {basis}
            </>
          }
        />
      ) : (
        <div className="space-y-1">
          <ReportNote lead={`No university on our list accepts ${fmt(now.band)} yet.`} />
          {nextLine}
          {basis}
        </div>
      )}

      {now.universities > 0 && (
        <ReportLink href={universitiesHref(band, level)}>
          See the {plural(now.universities, "university", "universities")}
        </ReportLink>
      )}
    </ReportBlock>
  );
}
