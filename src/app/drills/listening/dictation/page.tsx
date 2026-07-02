import Link from "next/link";
import { ArrowLeft, CheckCircle2, Mic } from "lucide-react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import Navbar from "@/components/Navbar";

export const metadata = {
  title: "Dictation Practice | Listening | Get9",
  description: "IELTS Listening Dictation — fill in missing words by section.",
};

interface SectionMeta {
  section: number;
  topicCount: number;
}

function loadSections(): SectionMeta[] {
  const dir = join(process.cwd(), "src/data/dictation");
  let files: string[];
  try {
    files = readdirSync(dir)
      .filter((f) => f.startsWith("section") && f.endsWith(".json"))
      .sort();
  } catch {
    return [];
  }
  return files.map((f) => {
    const data = JSON.parse(readFileSync(join(dir, f), "utf-8"));
    return {
      section: data.section as number,
      topicCount: (data.topics as unknown[]).length,
    };
  });
}

export default function DictationIndexPage() {
  const sections = loadSections();

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <div className="flex-1 p-6 md:p-8 overflow-y-auto max-w-3xl mx-auto w-full space-y-6">
        <div>
          <Link
            href="/drills/listening"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-4"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Listening Drills
          </Link>
          <div className="flex items-center gap-2 text-brand-primary mb-1">
            <Mic className="h-4 w-4" />
            <span className="text-xsmall uppercase tracking-widest font-semibold text-brand-primary/90">
              Dictation · IELTS Listening
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Sections
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
            Listen to the audio and fill in the missing words. Each section has 20 topics with 10 sentences each.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {sections.map(({ section, topicCount }) => (
            <Link
              key={section}
              href={`/drills/listening/dictation/${section}`}
              className="group block"
            >
              <div className="border border-border/60 rounded-xl p-4 bg-card hover:border-brand-primary/30 hover:shadow-sm transition-all duration-150 flex items-start gap-3">
                <div className="h-9 w-9 rounded-lg bg-brand-surface border border-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0 text-sm font-bold font-mono group-hover:border-brand-primary/30 transition-colors">
                  {section}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground group-hover:text-brand-primary transition-colors leading-snug">
                    Section {section}
                  </p>
                  <p className="text-xs text-muted-foreground/70 mt-0.5">
                    {topicCount} topics · Topics {(section - 1) * topicCount + 1}–{section * topicCount}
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
