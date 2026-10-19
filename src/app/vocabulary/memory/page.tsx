import type { Metadata } from "next";

import { MemoryClient } from "./memory-client";
import { VocabGameGate } from "../game-gate";

import { SITE_URL } from "@/lib/seo";
/* Per request: the Pro gate below reads the session cookie. Nothing here was
   worth prerendering anyway — the room is a client sitting, and its metadata
   (which is what search sees) is static either way. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Memory — IELTS Vocabulary Practice",
  description:
    "Ten tiles, face down: five words and the five meanings they belong to. Holding a word in mind while you hunt for its meaning is what files it away.",
  alternates: { canonical: `${SITE_URL}/vocabulary/memory` },
};

export default async function MemoryPage() {
  // No shell here: the client renders its own — see collocations/page.tsx.
  return (
    <VocabGameGate game="memory" title="Memory">
      <MemoryClient />
    </VocabGameGate>
  );
}
