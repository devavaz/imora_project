import {
  GraduationCap,
  Package,
  UserCheck,
} from "@phosphor-icons/react/dist/ssr";

import { SegmentedTabs } from "@/components/PageTabs";

/**
 * The Admission section's departures row — **on phones only**.
 *
 * It is a link row, not a tab control: each pane is its own route with its own
 * sidebar row (see `FUTURE_SECTIONS` in `lib/tracks.ts`), so there is no shared
 * state for it to switch. Strategy and Universities dropped it first, because
 * every one of those pages opened with a strip whose only lit cell was the page
 * already on screen — the rail restated above the fold.
 *
 * That argument was always true of `/admission` too and the row stayed anyway,
 * on the grounds that it is the *hub*. It is not: the rail's Study Abroad
 * section lists Packages, 1-on-1 Strategy and Universities directly under each
 * other, so at ≥901px this strip is those same three links printed a second
 * time, twenty pixels to the right, with the current page lit in both. So it is
 * `min-[901px]:hidden` now.
 *
 * **It cannot simply go, and the breakpoint is the whole reason.** Below 901px
 * there is no rail — the sidebar is desktop-only, and the mobile bottom bar's
 * six slots are spoken for, its one Future slot landing on `/job`. This row is
 * the only door from a phone to Strategy and Universities. Deleting it means
 * first giving those two some other way in.
 *
 * `min-[901px]` rather than a `lg:`/`xl:` guess: it is the rail's own
 * breakpoint, and the two have to be exactly complementary or the section is
 * either navigable twice or not at all.
 */
export function AdmissionTabs() {
  return (
    <SegmentedTabs
      className="min-[901px]:hidden"
      active="packages"
      items={[
        { key: "packages", label: "Package Courses", icon: Package, href: "/admission" },
        { key: "strategy", label: "1-on-1 Strategy", icon: UserCheck, href: "/admission/strategy" },
        /* No "Soon" mark. It carried one while `/admission/universities` was a
           Coming Soon shell; the route ships a researched, cited, indexable
           list now, and a badge saying otherwise sends a reader past the thing
           they came for. Indexing on that page already follows the corpus
           rather than a flag — this is the same fact, in the navigation. */
        {
          key: "universities",
          label: "Universities",
          icon: GraduationCap,
          href: "/admission/universities",
        },
      ]}
    />
  );
}
