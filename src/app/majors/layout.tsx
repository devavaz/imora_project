import type { Metadata } from "next";

import { MAJORS } from "@/data/majors/majors";
import { SITE_URL } from "@/lib/seo";
import "./majors.css";

// Counted, never typed. The corpus went from 61 to 85 and two hand-written
// descriptions kept saying "oltmish bir" — the same drift the deck-count
// interpolation on `/job/test` exists to prevent.
export const metadata: Metadata = {
  title: "Yoʻnalishlar xaritasi",
  description: `${MAJORS.length} ta oliy taʼlim yoʻnalishi bitta xaritada: nima oʻqiysiz, necha yil, qaysi ishlarga olib boradi va nimani yopadi.`,
  alternates: { canonical: `${SITE_URL}/majors` },
};

export default function MajorsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
