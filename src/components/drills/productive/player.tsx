"use client";

import type { ProductiveKind } from "@/data/drills/productive/kinds";
import type { ProductiveContent } from "@/data/drills/productive/speaking-content";
import CueCardDrill from "./cue-card-drill";
import ExaminerRoom from "./examiner-room";
import ExtendDrill from "./extend-drill";
import RapidFireDrill from "./rapid-fire-drill";
import ShadowingDrill from "./shadowing-drill";
import { ProductiveBoard } from "./shell";
import StressDrill from "./stress-drill";

/**
 * One switch from a catalogue entry to its screen. The content arrives as a
 * prop from the server page (`productiveContent()`), never by import: this
 * is a `"use client"` module, and the Speaking corpus it used to import —
 * model answers included — is Pro content that would otherwise ship in its
 * chunk. Writing has no cases left here — every one of its old standalone
 * kinds (paraphrase, cohesion, examiner-eye, sprint) is folded into Task
 * 1/Task 2 now (`task-player.tsx`), and `WRITING_KINDS` is empty, so this
 * switch is Speaking-only until a writing kind exists that isn't part of a
 * type's own session.
 */
export default function ProductivePlayer({
  kind,
  content,
  isPro = true,
}: {
  kind: ProductiveKind;
  content: ProductiveContent | null;
  isPro?: boolean;
}) {
  return (
    <ProductiveBoard kind={kind} bare={kind.slug === "examiner-room"}>
      {content && body(kind, content, isPro)}
    </ProductiveBoard>
  );
}

function body(kind: ProductiveKind, content: ProductiveContent, isPro: boolean) {
  switch (content.kind) {
    case "examiner-room":
      return <ExaminerRoom kind={kind} turns={content.turns} examinerClips={content.examinerClips} isPro={isPro} />;
    case "rapid-fire":
      return <RapidFireDrill kind={kind} questions={content.questions} />;
    case "cue-card":
      return <CueCardDrill kind={kind} cards={content.cards} />;
    case "shadowing":
      return <ShadowingDrill kind={kind} sets={content.sets} />;
    case "extend-it":
      return <ExtendDrill kind={kind} items={content.items} />;
    case "word-stress":
      return <StressDrill kind={kind} words={content.words} pairs={content.pairs} />;
    default:
      return null;
  }
}
