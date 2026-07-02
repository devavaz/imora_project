import Link from "next/link";
import { ArrowLeft, CheckCircle2, Mic } from "lucide-react";
import section1Data from "@/data/dictation/section1.json";
import Navbar from "@/components/Navbar";

export const metadata = {
  title: "Dictation Drills – Section 1 | Get9",
  description: "IELTS Listening Dictation practice — Section 1, Topics 1–20",
};

export default function DictationPage() {
  const { topics } = section1Data;

  return (
    <div className="min-h-screen bg-background text-foreground flex transition-colors duration-300">
      <Navbar />
      <div className="flex-1 p-6 md:p-8 overflow-y-auto max-w-3xl mx-auto w-full space-y-6">
        {/* Header */}
      <div>
        <Link
          href="/drills?skill=listening"
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-4"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Drills
        </Link>
        <div className="flex items-center gap-2 text-brand-primary mb-1">
          <Mic className="h-4 w-4" />
          <span className="text-xsmall uppercase tracking-widest font-semibold text-brand-primary/90">
            Dictation · Section 1
          </span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Topics 1–20
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">
          Listen to the audio, then fill in the missing word(s) for each sentence.
          Each topic shares the same audio file — seek to the correct position.
        </p>
      </div>

      {/* Topic grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {topics.map((topic) => (
          <Link
            key={topic.id}
            href={`/drills/dictation/${topic.id}`}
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
                  {topic.sentences.length} sentences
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
