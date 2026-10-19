import type { Metadata } from "next";

import { CollocationsClient } from "./collocations-client";
import { VocabGameGate } from "../game-gate";

import { SITE_URL } from "@/lib/seo";
/* Per request: the Pro gate below reads the session cookie. Nothing here was
   worth prerendering anyway — the room is a client sitting, and its metadata
   (which is what search sees) is static either way. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Collocations — IELTS Vocabulary Practice",
  description:
    "Substantial evidence, not substantial proof. Practise the word partnerships that move a band score.",
  alternates: { canonical: `${SITE_URL}/vocabulary/collocations` },
};

export default async function CollocationsPage() {
  // No shell here: the client renders its own — the full-bleed frame while a
  // round is running, the ordinary sidebar page when it has nothing to deal.
  return (
    <VocabGameGate game="collocations" title="Collocations">
      <CollocationsClient />
    </VocabGameGate>
  );
}
