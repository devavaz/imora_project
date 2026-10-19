import type { Metadata } from "next";
import { notFound } from "next/navigation";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { COUNTRY_UZ, FIELDS, KIND_META, fieldEdges, fieldJobs, fieldJobsBare, fieldSources, findField, findJob, formatUsd, peakPay, say } from "@/data/kasb/it";
import { ogImages } from "@/lib/og";
import { jsonLdString } from "@/lib/json-ld";
import { OG_LOCALE } from "@/lib/seo";
import { pickJobSources } from "@/data/kasb/sources-core";
import { isKasbFieldFree } from "@/lib/pro/kasb";
import { stripJobBody } from "@/lib/kasb/body";
import { JobPage } from "./job-page";

import { SITE_URL } from "@/lib/seo";
const SITE = SITE_URL;

interface Props {
  params: Promise<{ field: string; job: string }>;
}

/** Every job is its own static page — this is the address search indexes. */
export function generateStaticParams() {
  // Ids only — `fieldJobsBare` so building 887 params does not open 51 dossiers.
  return FIELDS.flatMap((f) => fieldJobsBare(f.slug).map((j) => ({ field: f.slug, job: j.id })));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { field, job: jobId } = await params;
  const f = findField(field);
  const job = f ? await findJob(f.slug, jobId) : null;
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
  const url = `${SITE}/job/${f.slug}/${job.id}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { images: ogImages, title: `${name} | Imora`, description, url, type: "article", locale: OG_LOCALE.uz },
  };
}

/**
 * One job, on its own. Same panel as the map's right column, so the two never
 * drift; the difference is the header links back to the map instead of closing.
 */
export default async function JobRoute({ params }: Props) {
  const { field, job: jobId } = await params;
  const f = findField(field);
  const job = f ? await findJob(f.slug, jobId) : null;
  if (!f || !job) notFound();

  // The paid half never enters a locked field's HTML — see the note on the
  // map page, and `lib/kasb/body` for where the line is drawn.
  const open = isKasbFieldFree(f.slug);
  const jobs = await fieldJobs(f.slug);

  const url = `${SITE}/job/${f.slug}/${job.id}`;
  const name = say(job.name, "uz");
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE },
      { "@type": "ListItem", position: 2, name: "Kasb yoʻllari", item: `${SITE}/job` },
      { "@type": "ListItem", position: 3, name: f.title, item: `${SITE}/job/${f.slug}` },
      { "@type": "ListItem", position: 4, name, item: url },
    ],
  };
  // Pay is only marked up where it is printed: a locked field's page withholds
  // the paid half, and markup describing text the reader cannot see is the
  // hidden-content pattern search engines penalise.
  const occupationSchema = {
    "@context": "https://schema.org",
    "@type": "Occupation",
    name,
    url,
    inLanguage: "uz",
    ...(open
      ? {
          estimatedSalary: {
            "@type": "MonetaryAmountDistribution",
            name: "Eng yuqori oylik",
            currency: "USD",
            duration: "P1M",
            percentile90: peakPay(job.pay).usd,
          },
        }
      : {}),
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbSchema) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(occupationSchema) }} />
      <Navbar />
      <PageShell as="main" narrow>
        <JobPage
          field={f}
          job={open ? job : stripJobBody(job)}
          /* Always stripped, free field included: the only thing this page
             reads from the other jobs is `NextSteps`' link labels, so the
             free field was shipping twenty jobs' research on every one of its
             job pages — 400KB of HTML to print a row of names. */
          jobs={jobs.map(stripJobBody)}
          edges={fieldEdges(f.slug)}
          /* This job's own citations, never the field's: a job page had no
             use for the other twenty jobs' sources, and a locked one has no
             use for its own — they cite the half that was withheld. */
          sources={open ? pickJobSources(await fieldSources(f.slug), job.id) : []}
        />
      </PageShell>
    </div>
  );
}
