import type { Metadata } from "next";

import { TrueFalseClient } from "./true-false-client";
import { VocabGameGate } from "../game-gate";

import { SITE_URL } from "@/lib/seo";
/* Per request: the Pro gate below reads the session cookie. Nothing here was
   worth prerendering anyway — the room is a client sitting, and its metadata
   (which is what search sees) is static either way. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "True or False — IELTS Vocabulary Practice",
  description:
    "A word and a meaning: is that what it means? Half are wrong on purpose. The fastest way to run a lot of words past your eye.",
  alternates: { canonical: `${SITE_URL}/vocabulary/true-false` },
};

export default async function TrueFalsePage() {
  // No shell here: the client renders its own — see collocations/page.tsx.
  return (
    <VocabGameGate game="true-false" title="True or False">
      <TrueFalseClient />
    </VocabGameGate>
  );
}
