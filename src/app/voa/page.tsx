import { DrillRunner } from "@/app/drills/[type]/drill-runner";
import type { Drill } from "@/data/drills/types";
import episodes from "@/data/voa/science-technology/episodes.json";
import { ProExamGate } from "@/components/ProExamGate";

/**
 * VOA listening-drill test harness.
 *
 * Standalone page to try the public-domain VOA Learning English drills end to
 * end: audio streams from the public R2 bucket, questions are graded by the
 * same engine as Cambridge drills, and the whisper transcript is revealed on
 * submit. Content credit: Voice of America (public domain).
 */
export const metadata = {
  title: "VOA Listening Drills",
  robots: { index: false, follow: false },
};

export default function VoaTestPage() {
  const drills = (episodes as unknown as Array<{ drill: Drill | null }>)
    .map((e) => e.drill)
    .filter((d): d is Drill => Boolean(d));

  return (
    <ProExamGate
      isFreeContent={false}
      title="Unlock this listening set"
      description="VOA drills are included with Imora Pro."
      freeHint="Pro: full listening library"
    >
      <DrillRunner
        drills={drills}
        type="note_completion"
        label="VOA Science & Technology"
      />
    </ProExamGate>
  );
}
