import type { Metadata } from "next";
import { Suspense } from "react";

import Navbar from "@/components/Navbar";
import { PageHeader, PageShell } from "@/components/PageShell";
import { listMiniReadingTests } from "@/lib/content/mini-tests";
import { ogImages } from "@/lib/og";
import { MiniTestsList } from "./mini-tests-list";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "IELTS Reading Mini Tests — One Passage, 20 Minutes",
  description:
    "Hundreds of single-passage IELTS Reading practice tests with instant marking. One passage, 20 minutes, every question type.",
  alternates: { canonical: `${SITE_URL}/mini-tests` },
  openGraph: {
    images: ogImages,
    title: "IELTS Reading Mini Tests | Imora",
    description: "Single-passage IELTS Reading tests with a 20-minute timer and instant marking.",
    url: `${SITE_URL}/mini-tests`,
  },
};

/** Static: the list is the generated index, and done-state is applied client-side. */
export default function MiniTestsPage() {
  const tests = listMiniReadingTests();
  return (
    <div className="min-h-screen bg-background text-foreground flex-col transition-colors duration-300">
      <Navbar />
      <PageShell>
        <PageHeader
          title="Mini Tests"
          description="One reading passage, 20 minutes, marked the moment you finish — a full Reading section in a third of the time."
        />
        {/* The list reads `?page` with `useSearchParams`, which a static page
            renders on the client — hence the boundary. */}
        <Suspense fallback={null}>
          <MiniTestsList tests={tests} />
        </Suspense>
      </PageShell>
    </div>
  );
}
