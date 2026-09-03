import type { Metadata } from "next";
import { notFound } from "next/navigation";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { COUNTRY_UZ, FIELDS, KIND_META, fieldJobs, findField, findJob, formatUsd, peakPay } from "@/data/kasb/it";
import { ogImages } from "@/lib/og";
import { JobPage } from "./job-page";

const SITE = "https://imora.uz";

interface Props {
  params: Promise<{ field: string; job: string }>;
}

/** Every job is its own static page — this is the address search indexes. */
export function generateStaticParams() {
  return FIELDS.flatMap((f) => fieldJobs(f.slug).map((j) => ({ field: f.slug, job: j.id })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { field, job: jobId } = await params;
  const f = findField(field);
  const job = f ? findJob(f.slug, jobId) : null;
  if (!f || !job) return { title: "Kasb yoʻllari" };

  const peak = peakPay(job.pay);
  const title = `${job.name} — kim bu, qancha oladi, qanday boʻlish mumkin`;
  const description =
    `${job.name}: eng yuqori ${formatUsd(peak.usd)} / oy (${COUNTRY_UZ[peak.country]}). ${KIND_META[job.kind].label}. Birinchi maoshgacha ${job.time}.`.slice(
      0,
      200,
    );
  const url = `${SITE}/kasb/${f.slug}/${job.id}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { images: ogImages, title: `${job.name} | Imora`, description, url, type: "article" },
  };
}

/**
 * One job, on its own. Same panel as the map's right column, so the two never
 * drift; the difference is the header links back to the map instead of closing.
 */
export default async function JobRoute({ params }: Props) {
  const { field, job: jobId } = await params;
  const f = findField(field);
  const job = f ? findJob(f.slug, jobId) : null;
  if (!f || !job) notFound();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" narrow>
        <JobPage field={f} job={job} />
      </PageShell>
    </div>
  );
}
