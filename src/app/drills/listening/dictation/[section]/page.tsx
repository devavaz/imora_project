import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Mic } from "lucide-react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Navbar from "@/components/Navbar";

interface Props {
  params: Promise<{ section: string }>;
}

function loadSection(sectionId: number) {
  try {
    const raw = readFileSync(
      join(process.cwd(), `src/data/dictation/section${sectionId}.json`),
      "utf-8"
    );
    return JSON.parse(raw) as {
      section: number;
      topics: { id: number; title: string; sentences: unknown[] }[];
    };
  } catch {
    return null;
  }
}

export async function generateStaticParams() {
  // Support sections 1–9 (expand as files are added)
  const params = [];
  for (let s = 1; s <= 9; s++) {
    const data = loadSection(s);
    if (data) params.push({ section: String(s) });
  }
  return params;
}

export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  return { title: `Section ${section} | Dictation | Get9` };
}

export default async function DictationSectionPage({ params }: Props) {
  const { section } = await params;
  const sectionId = Number(section);
  const data = loadSection(sectionId);
  if (!data) notFound();

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <div className="flex-1 p-6 md:p-8 overflow-y-auto max-w-3xl mx-auto w-full space-y-6">
        <div>
          <Link
            href="/drills/listening/dictation"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-4"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Sections
          </Link>
          <div className="flex items-center gap-2 text-brand-primary mb-1">
            <Mic className="h-4 w-4" />
            <span className="text-xsmall uppercase tracking-widest font-semibold text-brand-primary/90">
              Dictation · Section {sectionId}
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Topics
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
            Listen to each topic&apos;s audio and fill in the missing words.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {data.topics.map((topic) => (
            <Link
              key={topic.id}
              href={`/drills/listening/dictation/${sectionId}/${topic.id}`}
              className="group block"
            >
              <div className="border border-border/60 rounded-xl p-4 bg-card hover:border-brand-primary/30 hover:shadow-sm transition-all duration-150 flex items-start gap-3">
                <div className="h-8 w-8 rounded-lg bg-brand-surface border border-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0 text-xs font-bold font-mono group-hover:border-brand-primary/30 transition-colors">
                  {topic.id}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground group-hover:text-brand-primary transition-colors leading-snug truncate">
                    {topic.title}
                  </p>
                  <p className="text-xs text-muted-foreground/70 mt-0.5">
                    {(topic.sentences as unknown[]).length} sentences
                  </p>
                </div>
                <CheckCircle2 className="h-4 w-4 text-muted-foreground/25 shrink-0 mt-0.5" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
