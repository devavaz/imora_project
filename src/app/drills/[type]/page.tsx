import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Target } from "lucide-react";

import Navbar from "@/components/Navbar";
import {
  DRILL_TYPES,
  LISTENING_DRILL_TYPES,
  getDailyDrillsByType,
  getDrillsByType,
  getListeningDrillsByType,
} from "@/data/drills/queries";
import { isDrillDifficulty } from "@/data/drills/types";

import { DrillRunner } from "./drill-runner";

interface DrillTypePageProps {
  params: Promise<{ type: string }>;
  searchParams: Promise<{ source?: string; level?: string; skill?: string }>;
}

export async function generateMetadata({ params, searchParams }: DrillTypePageProps): Promise<Metadata> {
  const [{ type: slug }, { skill }] = await Promise.all([params, searchParams]);
  const isListening = skill === "listening";
  const registry = isListening ? LISTENING_DRILL_TYPES : DRILL_TYPES;
  const matched = registry.find((t) => t.slug === slug);
  if (!matched) return { title: "Drills | Get9" };

  const skillLabel = isListening ? "Listening" : "Reading";
  const title = `IELTS ${skillLabel}: ${matched.label} Drills`;
  const description = `Practise IELTS ${skillLabel} ${matched.label} questions with adaptive drills. Improve accuracy and speed for the real exam.`;
  const url = `https://get9.uz/drills/${slug}${isListening ? "?skill=listening" : ""}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title: `${title} | Get9`, description, url },
  };
}

export default async function DrillTypePage({
  params,
  searchParams,
}: DrillTypePageProps) {
  // Next 16: params and searchParams are Promises.
  const [{ type: slug }, { source, level, skill }] = await Promise.all([
    params,
    searchParams,
  ]);

  const isListening = skill === "listening";
  const registry = isListening ? LISTENING_DRILL_TYPES : DRILL_TYPES;
  const matched = registry.find((t) => t.slug === slug);
  if (!matched) {
    redirect("/drills");
  }

  const isDaily = !isListening && source === "daily";
  // Default is all levels (a graded easy → medium → hard run). Only narrow to a
  // single level when one is explicitly requested.
  const activeLevel = isDrillDifficulty(level) ? level : undefined;

  const drills = isListening
    ? await getListeningDrillsByType(matched.type, 6)
    : isDaily
    ? await getDailyDrillsByType(matched.type, {
        limit: 6,
        difficulty: activeLevel,
      })
    : await getDrillsByType(matched.type, 6);

  if (drills.length === 0) {
    return (
      <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
        <Navbar />
        <div className="flex-1 p-6 md:p-8 overflow-y-auto max-w-3xl mx-auto w-full space-y-6">
          <Link
            href={isListening ? "/drills/listening" : "/drills/reading"}
            className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand-primary transition-colors"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to drills
          </Link>

          <div className="py-16 text-center space-y-3 max-w-md mx-auto">
            <div className="mx-auto h-10 w-10 rounded-xl bg-brand-surface border border-brand-primary/15 text-brand-primary flex items-center justify-center">
              <Target className="h-5 w-5" />
            </div>
            <h2 className="text-base font-semibold text-foreground">
              No drills available yet for this question type
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {isDaily ? (
                activeLevel ? (
                  <>
                    No <strong className="text-foreground">{activeLevel}</strong>{" "}
                    Daily drills exist yet for{" "}
                    <strong className="text-foreground">{matched.label}</strong>.
                    Try a different level, or remove the filter.
                  </>
                ) : (
                  <>
                    No Daily drills have been authored for{" "}
                    <strong className="text-foreground">{matched.label}</strong>{" "}
                    yet. Try a different type, or generate more via the Gemini
                    workflow.
                  </>
                )
              ) : (
                <>
                  We haven&apos;t imported any Cambridge passages with{" "}
                  <strong className="text-foreground">{matched.label}</strong>{" "}
                  questions yet. Try a different type, or seed more Cambridge
                  tests.
                </>
              )}
            </p>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              {isDaily && activeLevel && (
                <Link
                  href={`/drills/${matched.slug}?source=daily&level=all`}
                  className="text-xs font-semibold text-brand-primary hover:underline"
                >
                  Show all levels
                </Link>
              )}
              <Link
                href={isListening ? "/drills/listening" : "/drills/reading"}
                className="text-xs font-semibold text-brand-primary hover:underline"
              >
                Browse other drill types
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const skillLabel = isListening ? "Listening" : "Reading";
  const url = `https://get9.uz/drills/${slug}${isListening ? "?skill=listening" : ""}`;
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://get9.uz" },
      { "@type": "ListItem", position: 2, name: "Drills", item: "https://get9.uz/drills" },
      { "@type": "ListItem", position: 3, name: `${skillLabel}: ${matched.label}`, item: url },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <DrillRunner drills={drills} type={matched.type} label={matched.label} />
    </>
  );
}
