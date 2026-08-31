import type { Metadata } from "next";

import { MemoryClient } from "./memory-client";

export const metadata: Metadata = {
  title: "Memory — IELTS Vocabulary Practice",
  description:
    "Ten tiles, face down: five words and the five meanings they belong to. Holding a word in mind while you hunt for its meaning is what files it away.",
  alternates: { canonical: "https://imora.uz/vocabulary/memory" },
};

export default function MemoryPage() {
  // No shell here: the client renders its own — see collocations/page.tsx.
  return <MemoryClient />;
}
