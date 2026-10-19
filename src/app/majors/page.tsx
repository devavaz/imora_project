import { Suspense } from "react";

import Navbar from "@/components/Navbar";
import { MAJORS } from "@/data/majors/majors";
import { getUniversities } from "@/lib/content/universities";
import { universitiesByMajor } from "@/lib/majors/universities";
import { ogImages } from "@/lib/og";
import { MajorsCatalogue } from "./catalogue";

import { SITE_URL } from "@/lib/seo";
const SITE = SITE_URL;
const TITLE = "Yoʻnalishlar xaritasi";
const DESCRIPTION = `${MAJORS.length} ta oliy taʼlim yoʻnalishi bitta sahifada: nima oʻqiysiz, necha yil ketadi, qaysi ishlarga olib boradi va nimani yopadi.`;

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE}/majors` },
  openGraph: { images: ogImages, title: `${TITLE} | Imora`, description: DESCRIPTION, url: `${SITE}/majors` },
};

/**
 * Every major, one page. Static — the reader's quiz result arrives as the `?j=`
 * param the client reads, so this builds once.
 *
 * The corpus is read here and handed down rather than imported by the
 * catalogue, which is a client component: the same rule `/job`'s pages keep.
 * It costs little today and it is the only shape that still works once the
 * researched half is merged in on the server.
 *
 * The universities are joined here for the same reason and in the same place.
 * `getUniversities` is `server-only`, the panel that prints the answer is a
 * client component, and the corpus is the whole `/admission/universities`
 * library — so the page resolves the join to every plate and hands
 * down only what it resolved. With nothing researched against a code yet that
 * is `{}`, and the panel says so; see `lib/majors/universities.ts`.
 *
 * **The career map's shell**, not the reading column every hub page shares.
 * This is the third map in the product and it should sit in the same frame as
 * the other two: full width, one viewport tall, a pinned toolbar over a card
 * the content scrolls inside, and no page scroll on desktop. Ten sections of
 * plates fill that frame — which is why it works here and did not on the
 * ten-plate cluster boards this replaced.
 */
export default function MajorsPage() {
  const { rows, source } = getUniversities();
  const universities = universitiesByMajor(MAJORS, rows, source);

  return (
    /* `--promo-bar-h` because the sale bar is a sibling above `#app-main`: a
       plain `h-dvh` here runs the frame off the bottom of the screen by exactly
       the bar's height. The variable is unset when no bar is showing. */
    <div className="min-h-screen bg-background text-foreground min-[1120px]:min-h-0 min-[1120px]:h-[calc(100dvh-var(--promo-bar-h,0px))] min-[1120px]:max-h-[calc(100dvh-var(--promo-bar-h,0px))] min-[1120px]:overflow-hidden">
      <Navbar />
      <main className="flex h-full min-h-0 w-full flex-col gap-2.5 px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:px-5 min-[1120px]:py-4">
        {/* `useSearchParams` in the catalogue reads `?j=` — the Suspense
            boundary is what keeps the rest of the page statically rendered. */}
        <Suspense fallback={null}>
          <MajorsCatalogue majors={MAJORS} universities={universities} />
        </Suspense>
      </main>
    </div>
  );
}
