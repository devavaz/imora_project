import { DrillRunner } from "@/app/drills/[type]/drill-runner";
import type { Drill } from "@/data/drills/types";
import episodes from "@/data/tts/episodes.json";

/**
 * Synthesized (ElevenLabs) listening-drill harness — original IELTS scripts
 * rendered with distinct British voices, owned outright. Audio streams from
 * public R2. This is the shippable, exam-format British-listening source.
 */
export const metadata = { title: "Synthesized Listening Drills (TTS)" };

export default function TtsPage() {
  const drills = (episodes as unknown as Array<{ drill: Drill | null }>)
    .map((e) => e.drill)
    // Require a well-formed question group — a drill missing `group.range`
    // would crash DrillRunner's per-drill scoring during prerender.
    .filter((d): d is Drill => Boolean(d?.group?.range));

  return <DrillRunner drills={drills} type="note_completion" label="Synthesized (British)" />;
}
