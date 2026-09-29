import type { Metadata } from "next";
import { notFound } from "next/navigation";

import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { EssayWorkspace } from "@/components/admission/essay/EssayWorkspace";
import { COUNTRY_META } from "@/components/admission/country-meta";
import { getUniversitiesWithDeadlines } from "@/lib/content/universities";
import { todayIso, withNextDeadline } from "@/lib/admission/university-deadline";
import { ESSAY_ID_RE } from "@/lib/admission/essay";

export const metadata: Metadata = {
  title: "Motivation letter — Admission",
  description: "Write your motivation letter for one university, with a guide beside it and a mentor to read it.",
  /* A personal draft: nothing on it is the same for two readers. */
  robots: { index: false, follow: false },
};

export const revalidate = 3600;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `2027-03-01` → `1 Mar 2027`, by splitting — never through `new Date()`. */
function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  const month = MONTHS[Number(m) - 1];
  return month ? `${Number(d)} ${month} ${y}` : iso;
}

/**
 * One letter per application, keyed by the university row's id (`<uni>-ba|ma`).
 * The draft lives in the browser and the account, so this server half only
 * looks the university up to name it and to quote its deadline.
 */
export default async function EssayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ESSAY_ID_RE.test(id)) notFound();

  const { rows } = await getUniversitiesWithDeadlines();
  const row = rows.find((r) => r.id === id);
  if (!row) notFound();

  const uni = withNextDeadline(row, todayIso());
  const country = COUNTRY_META[uni.country]?.name ?? "";
  const level = uni.level === "bachelor" ? "Bachelor's" : "Master's";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" width="wide">
        <EssayWorkspace
          id={uni.id}
          university={uni.name}
          place={[uni.city, country, level].filter(Boolean).join(", ")}
          deadlineLabel={formatDate(uni.deadline)}
        />
      </PageShell>
    </div>
  );
}
