import type { Metadata } from "next";

import { SpeedClient } from "./speed-client";
import { VocabGameGate } from "../game-gate";

import { SITE_URL } from "@/lib/seo";
/* Per request: the Pro gate below reads the session cookie. Nothing here was
   worth prerendering anyway — the room is a client sitting, and its metadata
   (which is what search sees) is static either way. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Speed Round — IELTS Vocabulary Practice",
  description:
    "Sixty seconds, one definition at a time. Train the instant recall that keeps a word usable under exam pressure.",
  alternates: { canonical: `${SITE_URL}/vocabulary/speed` },
};

export default async function SpeedPage() {
  // No shell here: the client renders its own — see collocations/page.tsx.
  return (
    <VocabGameGate game="speed" title="Speed Round">
      <SpeedClient />
    </VocabGameGate>
  );
}
