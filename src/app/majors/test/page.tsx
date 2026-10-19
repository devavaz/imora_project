import type { Metadata } from "next";

import { MAJORS } from "@/data/majors/majors";
import { getUniversities } from "@/lib/content/universities";
import { availabilityByMajor } from "@/lib/majors/availability";
import { ogImages } from "@/lib/og";
import { MAX_ITEMS } from "@/lib/majors/quiz-deck";
import { MajorsQuizClient } from "./quiz-client";
import { SITE_URL } from "@/lib/seo";
import "./quiz.css";

const SITE = SITE_URL;
const TITLE = "Yoʻnalish testi";
const DESCRIPTION = `Koʻpi bilan ${MAX_ITEMS} ta savol. ${MAJORS.length} ta oliy taʼlim yoʻnalishidan senga eng yaqin oltitasi: nima oʻqiysiz, necha yil ketadi va kirish uchun qaysi fanlar kerak.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE}/majors/test` },
  openGraph: {
    images: ogImages,
    title: `${TITLE} | Imora`,
    description: DESCRIPTION,
    url: `${SITE}/majors/test`,
  },
};

/**
 * The majors quiz.
 *
 * Statically rendered, like `/job/test` and for the same reason: this is the
 * cheapest thing on the site to reach and there must be no account, no Pro gate
 * and no round trip between a visitor and their answer. The client reads its
 * `?y=` / `?j=` parameters from `window.location`, never `useSearchParams`,
 * which would opt the route out of static rendering.
 *
 * **The universities are joined here**, on the server, and handed down as a
 * summary. `getUniversities` is `server-only` and the corpus is the whole
 * `/admission/universities` library; the result screen is a client component
 * and has no business holding either. What crosses is one small record per
 * major — a count, the lowest published band, the cheapest tuition, the
 * countries — which is what a result card can actually print.
 *
 * It is an annotation and never a term in the ranking; `lib/majors/availability.ts`
 * carries the argument for why, and `quiz-match.test.ts` asserts it.
 */
export default function MajorsQuizPage() {
  const { rows, source } = getUniversities();
  const availability = availabilityByMajor(MAJORS, rows, source);

  return <MajorsQuizClient availability={availability} />;
}
