import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, GraduationCap } from "lucide-react";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";

export const metadata: Metadata = {
  title: "Universities — Coming Soon",
  description:
    "Browse universities by IELTS band — entry requirements, acceptance rates, tuition and intakes for international applicants.",
  alternates: { canonical: "https://imora.uz/admission/universities" },
  robots: { index: false, follow: false },
};

export default function UniversitiesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main" width="wide">
        {/* The only way back. This route lost its sidebar row — it is a shell,
            and the rail slot was pushing Job Map below the fold — so it is
            entered from the /admission tab row and has to offer the return
            trip itself. */}
        <Link
          href="/admission"
          className="flex w-fit items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Admission
        </Link>
        <PageHeader
          title="Universities"
          description="Browse universities by IELTS requirements, acceptance rates, and international admission guides."
        />
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 py-20 text-center shadow-sm">
          <div className="flex size-14 items-center justify-center rounded-2xl border border-amber-500/20 bg-amber-500/10 text-amber-500 shadow-inner">
            <GraduationCap size={28} />
          </div>
          <span className="mt-4 rounded-full bg-amber-500/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Coming Soon
          </span>
          <h2 className="mt-3 text-xl font-bold tracking-tight text-foreground">
            University Database Under Construction
          </h2>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
            We are curating a detailed database of global universities, IELTS band cut-offs, acceptance rates, and international scholarship requirements.
          </p>
        </div>
      </PageShell>
    </div>
  );
}

