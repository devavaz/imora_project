/**
 * The line between a job's teaser and its paid body.
 *
 * A career-map page is two things at once: the answer a search engine indexed
 * ("what does a frontend developer actually do, and what does it pay in
 * Germany") and a piece of researched writing worth paying for. Splitting the
 * job here is what lets it be both — the teaser is server-rendered into the
 * static page for everyone, and the body never enters the HTML of a field the
 * account cannot open.
 *
 * **The cut is at the second question, not the first.** `day` stays public
 * because a page that answers nothing ranks for nothing and deserves to; the
 * six questions after it — the ones written from a cited dossier, which is the
 * thing that took the research — are the product.
 *
 * Pure, and shared by the server pages that strip and the API route that
 * serves: a body key that appears in one list and not the other is a section
 * that either leaks or never arrives.
 */
import type { Job } from "@/data/kasb/layout";

/** The questions Pro buys. Everything else is the teaser. */
export const GATED_JOB_KEYS = [
  "aiRisk",
  "need",
  "study",
  "fromUz",
  "findWork",
  "englishNote",
  "firms",
] as const;

export type GatedJobKey = (typeof GATED_JOB_KEYS)[number];

/** One job's paid half — what `GET /api/kasb/job` returns. */
export type JobBody = Pick<Job, GatedJobKey>;

/**
 * A job with its body removed. The gated keys stay *optional* rather than
 * absent from the type, so the panel renders one shape whether the body was
 * shipped with the page (a free field) or arrived later (a Pro fetch).
 */
export type TeaserJob = Omit<Job, GatedJobKey> & Partial<JobBody>;

/** Everything the panel prints above the paywall. */
export function stripJobBody(job: Job): TeaserJob {
  const teaser = { ...job } as Record<string, unknown>;
  for (const key of GATED_JOB_KEYS) delete teaser[key];
  return teaser as TeaserJob;
}

/** Everything below it. */
export function jobBody(job: Job): JobBody {
  const body = {} as Record<string, unknown>;
  for (const key of GATED_JOB_KEYS) {
    if (job[key] !== undefined) body[key] = job[key];
  }
  return body as JobBody;
}

/**
 * The body already on this job, or `null` if it was stripped.
 *
 * A type guard in function form, and the reason the panel needs no cast: the
 * four keys that are required on a real `Job` are exactly the four checked
 * here, so a job that has them has all of them, and the three genuinely
 * optional sections (`aiRisk`, `study`, `findWork` — absent until the research
 * pipeline reaches a job) travel along without being mistaken for a gate.
 */
export function readJobBody(job: TeaserJob): JobBody | null {
  if (!job.need || !job.fromUz || !job.englishNote || !job.firms) return null;
  return {
    aiRisk: job.aiRisk,
    need: job.need,
    study: job.study,
    findWork: job.findWork,
    fromUz: job.fromUz,
    englishNote: job.englishNote,
    firms: job.firms,
  };
}

/** Whether this job arrived stripped — i.e. its body has to be fetched. */
export function isStripped(job: TeaserJob): boolean {
  return readJobBody(job) === null;
}
