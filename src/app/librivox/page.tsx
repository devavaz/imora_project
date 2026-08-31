import { DrillRunner } from "@/app/drills/[type]/drill-runner";
import type { Drill } from "@/data/drills/types";
import episodes from "@/data/librivox/episodes.json";
import { ProExamGate } from "@/components/ProExamGate";

/**
 * LibriVox listening-drill test harness — British-accent, public-domain
 * audiobook excerpts (credit: reader, LibriVox). Audio streams from public R2.
 * Note: LibriVox is classic literature, so it's an accent/listening source, not
 * an IELTS-topical one.
 */
export const metadata = {
  title: "LibriVox Listening Drills",
  robots: { index: false, follow: false },
};

export default function LibriVoxPage() {
  const drills = (episodes as unknown as Array<{ drill: Drill | null }>)
    .map((e) => e.drill)
    .filter((d): d is Drill => Boolean(d));

  return (
    <ProExamGate
      isFreeContent={false}
      title="Unlock this listening set"
      description="LibriVox drills are included with Imora Pro."
      freeHint="Pro: full listening library"
    >
      <DrillRunner drills={drills} type="note_completion" label="LibriVox (British)" />
    </ProExamGate>
  );
}
