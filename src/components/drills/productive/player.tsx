"use client";

import {
  CUE_CARDS,
  EXTEND_IT,
  MINIMAL_PAIRS,
  RAPID_FIRE,
  SHADOWING,
  WORD_STRESS,
} from "@/data/drills/productive/content";
import { ROOM_TURNS } from "@/data/drills/productive/examiner-room";
import type { ProductiveKind } from "@/data/drills/productive/kinds";
import CueCardDrill from "./cue-card-drill";
import ExaminerRoom from "./examiner-room";
import ExtendDrill from "./extend-drill";
import RapidFireDrill from "./rapid-fire-drill";
import ShadowingDrill from "./shadowing-drill";
import { ProductiveBoard } from "./shell";
import StressDrill from "./stress-drill";

/**
 * One switch from a catalogue entry to its screen, with the mock content
 * wired in. Writing has no cases left here — every one of its old standalone
 * kinds (paraphrase, cohesion, examiner-eye, sprint) is folded into Task
 * 1/Task 2 now (`task-player.tsx`), and `WRITING_KINDS` is empty, so this
 * switch is Speaking-only until a writing kind exists that isn't part of a
 * type's own session.
 */
export default function ProductivePlayer({ kind, isPro = true }: { kind: ProductiveKind; isPro?: boolean }) {
  return (
    <ProductiveBoard kind={kind} bare={kind.slug === "examiner-room"}>
      {body(kind, isPro)}
    </ProductiveBoard>
  );
}

function body(kind: ProductiveKind, isPro: boolean) {
  switch (`${kind.skill}/${kind.slug}`) {
    case "speaking/examiner-room":
      return <ExaminerRoom kind={kind} turns={ROOM_TURNS} isPro={isPro} />;
    case "speaking/rapid-fire":
      return <RapidFireDrill kind={kind} questions={RAPID_FIRE} />;
    case "speaking/cue-card":
      return <CueCardDrill kind={kind} cards={CUE_CARDS} />;
    case "speaking/shadowing":
      return <ShadowingDrill kind={kind} sets={SHADOWING} />;
    case "speaking/extend-it":
      return <ExtendDrill kind={kind} items={EXTEND_IT} />;
    case "speaking/word-stress":
      return <StressDrill kind={kind} words={WORD_STRESS} pairs={MINIMAL_PAIRS} />;
    default:
      return null;
  }
}
