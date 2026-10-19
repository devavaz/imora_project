import type { Metadata } from "next";
import { Suspense } from "react";
import { TestsClient } from "./tests-client";
import TestsLoading from "./loading";
import { getTestsHubItems, getMockTestItems } from "./build-hub-items";
import { ogImages } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "IELTS Mock Tests — Cambridge Practice Papers",
  description:
    "Take full-length IELTS mock tests using authentic Cambridge practice papers. Covers Academic Listening, Reading, Writing, and Speaking under real exam conditions.",
  alternates: { canonical: `${SITE_URL}/tests` },
  openGraph: {
    images: ogImages,
    title: "IELTS Mock Tests — Cambridge Practice Papers | Imora",
    description:
      "Full-length IELTS mock tests with Cambridge materials. Simulate the real exam, track your band score, and identify weak areas.",
    url: `${SITE_URL}/tests`,
  },
};

// Static. It was force-dynamic so the build would not need a live Firestore
// connection; the hub now reads the generated catalog-index.json and nothing
// per-user (Pro and "done" state are applied client-side), so every visitor
// gets the same page and a visit costs no server render. The books change only
// with a deploy, which rebuilds this page.
//
// `TestsClient` reads its tab/page from `useSearchParams`, which on a static
// page renders on the client, so the Suspense fallback is the same skeleton
// `loading.tsx` shows rather than nothing.

export default async function TestsPage() {
  const [items, mockTests] = await Promise.all([
    getTestsHubItems(),
    getMockTestItems(),
  ]);

  return (
    <Suspense fallback={<TestsLoading />}>
      <TestsClient tests={items} mockTests={mockTests} />
    </Suspense>
  );
}
