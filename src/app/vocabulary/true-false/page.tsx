import type { Metadata } from "next";

import { TrueFalseClient } from "./true-false-client";

export const metadata: Metadata = {
  title: "True or False — IELTS Vocabulary Practice",
  description:
    "A word and a meaning: is that what it means? Half are wrong on purpose. The fastest way to run a lot of words past your eye.",
  alternates: { canonical: "https://imora.uz/vocabulary/true-false" },
};

export default function TrueFalsePage() {
  // No shell here: the client renders its own — see collocations/page.tsx.
  return <TrueFalseClient />;
}
