import type { Metadata } from "next";

import Navbar from "@/components/Navbar";
import { ProPreviewLock } from "@/components/ProPreviewLock";
import DailyRoadmapPreview from "@/components/roadmap/daily-preview";
import { getRoadmapAudio, getRoadmapRoad, getRoadmapUnit } from "@/lib/content/roadmap";
import { canUseProFeature, getSessionIsPro } from "@/lib/pro/session";
import { isRoadmapStep, type RoadmapAudio, type RoadmapUnit } from "@/lib/roadmap/types";
import RoadmapBoard from "./roadmap-board";

export const metadata: Metadata = {
  title: "IELTS Challenge — Imora",
  description:
    "Five short steps a day for 10, 20 or 30 days: words, listening, reading, speaking and writing.",
};

/**
 * The Roadmap: the band road on the right, one unit's five steps on the left.
 *
 * Every live unit comes down with the page. There is one today and a unit is
 * ~10KB with its audio index, so a route segment per unit would buy a round
 * trip on every tap for bytes nobody would notice. When the road carries
 * enough units for that to change, make the unit a route segment.
 */
export default async function RoadmapPage({
  searchParams,
}: {
  searchParams: Promise<{ unit?: string; step?: string; day?: string; open?: string }>;
}) {
  // `?unit=&step=` is how a study-plan row opens one step directly, and
  // those steps still live on the unit road below. Every other visit sees the
  // daily road, which is not built yet — a placeholder anyone may look at.
  const { unit: askedUnit, step: askedStep, day: askedDay, open: askedOpen } = await searchParams;
  if (!askedUnit || !isRoadmapStep(askedStep)) {
    return (
      <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
        <Navbar />
        <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
          <h1 className="sr-only">IELTS Challenge</h1>
          <DailyRoadmapPreview
            canOpen={await canUseProFeature()}
            allDays={await getSessionIsPro()}
            initialDay={Number(askedDay) || undefined}
            initialOpen={askedOpen}
          />
        </main>
      </div>
    );
  }

  const road = getRoadmapRoad();
  if (!(await canUseProFeature())) {
    // The road alone, no units: the preview must not carry the lessons.
    return (
      <div className="min-h-screen bg-background text-foreground">
        <Navbar />
        <h1 className="sr-only">IELTS Challenge</h1>
        <ProPreviewLock
          title="The Challenge is Pro"
          description="One IELTS topic at a time, from Band 5.5 to 6.5: a word bank, pronunciation, listen and write, thinking in English and shadowing."
        >
          <main className="flex h-dvh w-full flex-col p-3">
            <RoadmapBoard road={road} units={{}} open={null} />
          </main>
        </ProPreviewLock>
      </div>
    );
  }
  const entries = await Promise.all(
    road.nodes
      .filter((n) => n.live)
      .map(async (n) => {
        const unit = await getRoadmapUnit(n.id);
        if (!unit) return null;
        const audio = await getRoadmapAudio(unit);
        return [n.id, { unit, audio }] as const;
      }),
  );
  const units: Record<string, { unit: RoadmapUnit; audio: RoadmapAudio | null }> = Object.fromEntries(
    entries.filter((e) => e !== null),
  );

  return (
    <div className="min-h-screen bg-background text-foreground min-[1120px]:h-dvh min-[1120px]:max-h-dvh min-[1120px]:overflow-hidden">
      <Navbar />
      <main className="flex h-full min-h-0 w-full flex-col px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+5.75rem)] min-[1120px]:p-3">
        <h1 className="sr-only">IELTS Challenge</h1>
        <RoadmapBoard
          road={road}
          units={units}
          open={
units[askedUnit] ? { unit: askedUnit, step: askedStep } : null
          }
        />
      </main>
    </div>
  );
}
