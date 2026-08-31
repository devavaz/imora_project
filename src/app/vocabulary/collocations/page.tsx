import type { Metadata } from "next";

import { CollocationsClient } from "./collocations-client";

export const metadata: Metadata = {
  title: "Collocations — IELTS Vocabulary Practice",
  description:
    "Substantial evidence, not substantial proof. Practise the word partnerships that move a band score.",
  alternates: { canonical: "https://imora.uz/vocabulary/collocations" },
};

export default function CollocationsPage() {
  // No shell here: the client renders its own — the full-bleed frame while a
  // round is running, the ordinary sidebar page when it has nothing to deal.
  return <CollocationsClient />;
}
