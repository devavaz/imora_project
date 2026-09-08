import { GraduationCap, Package, UserCheck } from "lucide-react";

import { SegmentedTabs } from "@/components/PageTabs";

/**
 * The Admission hub's departures row — and it renders on the hub alone.
 *
 * It is a **link row, not a tab control**: each pane is its own route with its
 * own sidebar row (see `FUTURE_SECTIONS` in `lib/tracks.ts`), so there is no
 * shared state for it to switch. Strategy and Universities used to carry it
 * too, which meant every one of those pages opened with a strip whose only
 * lit cell was the page already on screen — the rail restated above the fold.
 *
 * It survives on `/admission` because **below 901px there is no rail** — the
 * sidebar is desktop-only and the mobile bottom bar's four slots are spoken
 * for by the track's `mobileItems`, whose Admission row lands exactly here.
 * Delete this row and a phone loses every way to reach the other two.
 */
export function AdmissionTabs() {
  return (
    <SegmentedTabs
      active="packages"
      items={[
        { key: "packages", label: "Package Courses", icon: Package, href: "/admission" },
        { key: "strategy", label: "1-on-1 Strategy", icon: UserCheck, href: "/admission/strategy" },
        {
          key: "universities",
          label: "Universities",
          icon: GraduationCap,
          href: "/admission/universities",
          badge: (
            <span className="tag !text-[9px] uppercase text-amber-600">
              Soon
            </span>
          ),
        },
      ]}
    />
  );
}
