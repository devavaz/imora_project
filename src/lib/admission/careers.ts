import "server-only";

import { say } from "@/data/bilingual";
import { fieldJobsBare } from "@/data/kasb/it";
import { BANDS, type FieldSlug } from "@/data/kasb/layout";
import { feedJob } from "@/data/majors/feeds";
import { majorsForIsced } from "@/data/majors/isced";
import type { CareerIndex, CareerJob } from "@/lib/admission/applications";
import type { UniRow } from "@/lib/admission/university-row";

/**
 * "What can this degree lead to, and what does it pay *there*?" — built once
 * on the server for the applications board.
 *
 * The chain already exists in three corpora and this only walks it:
 * a programme's ISCED code → the majors on `/majors` that carry it → the
 * `/job` plates those majors `feed` → each plate's monthly pay row, which is
 * keyed by the same admission countries the universities sit in.
 *
 * **Only the map's first-year row counts.** A field's plates run from "0–1
 * yrs" to "8+ yrs", and a programme's best-paid plate is nearly always a
 * senior one — the first version printed $11,000 a month next to a Finnish
 * bachelor's, which is a head of engineering's salary, not a graduate's. The
 * board promises *starting* pay, so a programme whose feeds hold no first-year
 * plate shows no figure rather than a later one.
 *
 * The pay rows are the career map's own, so they are exactly as sourced as
 * the map is: `PAY_SOURCED` is false today, and the board prints the same
 * estimate notice `/job` does. Nothing here adds a figure of its own.
 *
 * Only the countries that appear in `rows` are kept on each job — the board
 * never asks about any other, and the full 34-country row on every job would
 * triple what the page ships for no reader.
 */
export function buildCareerIndex(rows: readonly UniRow[]): CareerIndex {
  const countries = [...new Set(rows.map((r) => r.country))];
  const codes = new Set(rows.flatMap((r) => r.programs.flatMap((p) => (p.isced ? [p.isced] : []))));

  /* Job lookup by id, one field at a time and only for fields a feed names. */
  const jobCache = new Map<string, ReturnType<typeof fieldJobsBare>>();
  const findJob = (id: string) => {
    const feed = feedJob(id);
    if (!feed) return null;
    const slug = feed.field as FieldSlug;
    if (!jobCache.has(slug)) {
      try {
        jobCache.set(slug, fieldJobsBare(slug));
      } catch {
        jobCache.set(slug, []);
      }
    }
    const job = jobCache.get(slug)!.find((j) => j.id === id);
    return job ? { job, field: feed.field } : null;
  };

  /* The bottom row of the map's experience axis. Compared by row directly:
     `bandOf` falls back to this row for an off-grid plate, and a senior job
     drawn a few pixels off its row must not read as a first-year one. */
  const firstYearY = BANDS.reduce((a, b) => (b.y > a.y ? b : a)).y;

  const index: CareerIndex = {};
  for (const code of codes) {
    const majors = majorsForIsced(code);
    if (majors.length === 0) continue;

    const jobs = new Map<string, CareerJob>();
    for (const major of majors) {
      for (const id of major.feeds) {
        if (jobs.has(id)) continue;
        const found = findJob(id);
        if (!found || found.job.y !== firstYearY) continue;
        const pay: CareerJob["pay"] = {};
        for (const c of countries) {
          const usd = (found.job.pay as Record<string, number | undefined>)[c];
          if (typeof usd === "number") pay[c] = usd;
        }
        jobs.set(id, {
          id,
          name: say(found.job.name, "en"),
          href: `/job/${found.field}/${id}`,
          pay,
        });
      }
    }

    index[code] = {
      majors: majors.map((m) => ({ id: m.id, name: say(m.name, "en") })),
      jobs: [...jobs.values()],
    };
  }
  return index;
}
