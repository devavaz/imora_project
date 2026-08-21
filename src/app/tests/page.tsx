import type { Metadata } from "next";
import { Suspense } from "react";
import { TestsClient } from "./tests-client";
import { getTestsHubItems, getMockTestItems } from "./build-hub-items";
import { ogImages } from "@/lib/og";

export const metadata: Metadata = {
  title: "IELTS Mock Tests — Cambridge Practice Papers",
  description:
    "Take full-length IELTS mock tests using authentic Cambridge practice papers. Covers Academic Listening, Reading, Writing, and Speaking under real exam conditions.",
  alternates: { canonical: "https://imora.uz/tests" },
  openGraph: {
    images: ogImages,
    title: "IELTS Mock Tests — Cambridge Practice Papers | Imora",
    description:
      "Full-length IELTS mock tests with Cambridge materials. Simulate the real exam, track your band score, and identify weak areas.",
    url: "https://imora.uz/tests",
  },
};

// Dynamic render so the build doesn't need a live Firestore connection.
// Hub items are dual-layer cached (process + Next Data Cache) for ~1h.
export const dynamic = "force-dynamic";

export default async function TestsPage() {
  const [items, mockTests] = await Promise.all([
    getTestsHubItems(),
    getMockTestItems(),
  ]);

  return (
    <Suspense fallback={null}>
      <TestsClient tests={items} mockTests={mockTests} />
    </Suspense>
  );
}
