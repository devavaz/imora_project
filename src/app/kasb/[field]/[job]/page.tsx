import type { Metadata } from "next";
import { notFound } from "next/navigation";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { COUNTRY_UZ, FIELDS, KIND_META, fieldEdges, fieldJobs, fieldSources, findField, findJob, formatUsd, peakPay, say } from "@/data/kasb/it";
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
  // Metadata is written once, on the server, for search — so it is Uzbek, the
  // language the page is indexed in, whatever a reader later picks on the hub.
  // Every field here is `Bilingual`, and reading one without `say` prints
  // "[object Object]" into the description search shows.
  const name = say(job.name, "uz");
  const title = `${name} — kim bu, qancha oladi, qanday boʻlish mumkin`;
  const description =
    `${name}: eng yuqori ${formatUsd(peak.usd)} / oy (${COUNTRY_UZ[peak.country]}). ${say(KIND_META[job.kind].label, "uz")}. Birinchi maoshgacha ${say(job.time, "uz")}.`.slice(
      0,
      200,
    );
  const url = `${SITE}/kasb/${f.slug}/${job.id}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { images: ogImages, title: `${name} | Imora`, description, url, type: "article" },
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
        <JobPage
          field={f}
          job={job}
          jobs={fieldJobs(f.slug)}
          edges={fieldEdges(f.slug)}
          sources={fieldSources(f.slug)}
        />
      </PageShell>
    </div>
  );
}
