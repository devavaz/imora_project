"use client";

import { useMemo } from "react";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import { usePro } from "@/hooks/usePro";
import { AdmissionTabs } from "./admission-tabs";
import { DestinationCard } from "./destination-card";

/**
 * **The packages, and nothing else.** 1-on-1 Strategy used to be a second pane
 * held in `useState` here; it is `/admission/strategy` now, because a surface
 * with a sidebar row has to have a URL for that row to point at — and a pane
 * behind local state cannot be linked to, shared, or landed on.
 *
 * ## Posters, and the comparison kept inside them
 *
 * This was a list, and the list existed because the card grid before it was
 * *twenty-nine pictures of the same object* — every card the same tile in a
 * different flag colour, so the only way to compare destinations was to give
 * up on the picture and print columns.
 *
 * `DestinationCard` is the third answer rather than a return to the first: the
 * picture is now the country itself (a drawn landmark, `destination-art.tsx`),
 * and the three numbers a list was good at survive inside the card as a strip
 * with the same three labels in the same three places. A grid loses nothing it
 * had except adjacency — the columns simply sit further apart.
 *
 * ## Primer first, in the grid
 *
 * "Tanlashdan oldin" had a band of its own above the list, on the argument
 * that it is not a destination. It is the first card instead: a reader looking
 * for where to start should find that in the thing they are reading rather
 * than in a separate object above it. It has no country, so it gets the
 * compass scene and its own three labels (`Bepul / Darslar / Format`), which
 * is legible without being comparable — and that is true of it.
 *
 * ## No band question, and no verdict
 *
 * The page asked for the reader's IELTS band in a header chip and answered it
 * on every card — "Siz tayyorsiz", or how far short they were. Both are gone,
 * along with the fee line under each card. What is left is the poster and its
 * name.
 *
 * That is a deliberate trade and worth naming, because the verdict was the one
 * thing here no competitor could copy: it was the reader's own score measured
 * against each destination's door. The judgement is that thirty posters with
 * nothing under them is a better front door than thirty posters with two lines
 * of small print under each, and that the band question belongs where a reader
 * is choosing rather than where they are browsing. `useAdmissionIntake` still
 * stores the field and `lib/admission/band-fit.ts` still computes the answer —
 * nothing was deleted that a package page could not pick up.
 *
 * ## The title says what the page is, not what the section is
 *
 * It read "Admission" over a description of packages, scholarships *and*
 * consultation planning, two thirds of which are other routes. The **route**
 * stays `/admission` — it is the section root, and `/admission/strategy` and
 * `/admission/universities` are not packages. The metadata title in
 * `layout.tsx` stays "Admission Center" for search, where "admission" is the
 * query a reader actually types.
 *
 * `AdmissionTabs` renders below 901px only — the rail carries these links at
 * every wider size. See that file; it cannot go entirely.
 */
export default function AdmissionPage() {
  const { hasAdmission } = usePro();

  /* Primer first, then the destinations in catalogue order. Split on "has a
     country" rather than on a slug: the primer is *defined* as the package
     that is not about a single destination (see `AdmissionPackage.country`),
     so a second one would sort itself without anybody editing a list here. */
  const rows = useMemo(
    () => [
      ...ADMISSION_PACKAGES.filter((pkg) => !pkg.country),
      ...ADMISSION_PACKAGES.filter((pkg) => pkg.country),
    ],
    [],
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" width="wide">
        <PageHeader
          title="Admission packages"
          description="A country-by-country course for applying abroad — what each destination costs, the IELTS band it asks for, and when applications close."
        />

        <AdmissionTabs />

        <div className="grid grid-cols-2 gap-x-4 gap-y-7 pt-1 sm:gap-x-5 sm:gap-y-8 md:grid-cols-4 lg:grid-cols-5">
          {rows.map((pkg, i) => (
            <DestinationCard
              key={pkg.slug}
              pkg={pkg}
              locked={!hasAdmission}
              /* The first row only. The grid is five across at its widest, so
                 five is what can be above the fold; everything after it stays
                 lazy, which is what keeps thirty plates from decoding at once
                 on the phone least able to afford it. */
              eager={i < 5}
            />
          ))}
        </div>
      </PageShell>
    </div>
  );
}
