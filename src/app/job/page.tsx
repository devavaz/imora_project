import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { PageShell } from "@/components/PageShell";
import { KasbHub } from "./hub";
import { ogImages } from "@/lib/og";

import { SITE_URL } from "@/lib/seo";
const SITE = SITE_URL;
const DESCRIPTION =
  "Oʻzbekistonda topilmaydigan yoki qabul davlatida ochiq kasblar: qancha toʻlanadi, nima kerak va qayerda ishlash mumkin. Har bir soha — kirish ishidan rahbarlikkacha bitta xarita.";

/**
 * The door onto the maps: one card per field.
 *
 * A field switch used to live on the map itself, as a tab row over the board.
 * That row spent a line of a viewport-tall page on a choice made once per
 * visit, and it grew with every field — so the choice moved up here, where a
 * card can say what a field actually is before the reader commits to opening
 * its landscape. The map page is now only a map.
 *
 * Cards over a list because the answer to "which field" is not a name — it is
 * how many doors are open, how many pay in dollars, and how many are reachable
 * without a diploma. That is three numbers, and a row of text hides them.
 */
export const metadata: Metadata = {
  title: "Kasb yoʻllari",
  description: DESCRIPTION,
  alternates: { canonical: `${SITE}/job` },
  openGraph: {
    images: ogImages,
    title: "Kasb yoʻllari | Imora",
    description: DESCRIPTION,
    url: `${SITE}/job`,
  },
};

/**
 * The door onto the maps.
 *
 * A server component only so the page keeps its metadata — the whole readable
 * half is `KasbHub`, which is a client component because the language switch
 * beside the title has to change the fifty cards under it. Metadata stays
 * Uzbek whichever language a reader picks: it is what search indexes and what
 * the canonical URL promises, and a per-visitor preference cannot move it.
 */
export default function KasbPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />
      <PageShell as="main">
        <KasbHub />
      </PageShell>
    </div>
  );
}
