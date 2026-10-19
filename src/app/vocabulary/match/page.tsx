import type { Metadata } from "next";

import { MatchClient } from "./match-client";

import { SITE_URL } from "@/lib/seo";
export const metadata: Metadata = {
  title: "Match — IELTS Vocabulary Practice",
  description:
    "Pair words with their meanings against the clock, using the vocabulary you have already learned.",
  alternates: { canonical: `${SITE_URL}/vocabulary/match` },
};

export default function MatchPage() {
  // No shell here: the client renders its own — the full-bleed frame while a
  // round is running, the ordinary sidebar page when it has nothing to deal.
  return <MatchClient />;
}
