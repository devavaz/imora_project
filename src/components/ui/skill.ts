import {
  BookOpen,
  Headphones,
  Microphone,
  PencilLine,
  Cards,
} from "@phosphor-icons/react";

export type SkillKey =
  | "listening"
  | "reading"
  | "writing"
  | "speaking"
  | "vocab";

/**
 * The one place a skill's identity is defined.
 *
 * This map existed three times — `SKILLS` in the home client, `SKILL_BORDER`
 * and `TASK_PRESENTATION` in the today-route module — and the three had
 * already drifted apart on icon and tint. A skill is an identity, so it gets
 * exactly one definition and every surface reads it from here.
 *
 * A skill hue is an *identifier*, never decoration. It may appear as:
 *   - `glyph`  the icon colour
 *   - `rule`   a 2px left border on a tile
 *   - `bar`    the fill of a progress meter
 *
 * It may never become a card background. Tinted surfaces are what made four
 * skills read as four different products; the hue belongs on one edge or one
 * 15px glyph, and the surface stays white.
 */
export const SKILL: Record<
  SkillKey,
  {
    label: string;
    icon: React.ElementType;
    /** Icon colour. */
    glyph: string;
    /** 2px left rule on a tile. Pair with `TILE`, which supplies the other three sides. */
    rule: string;
    /** Meter fill. */
    bar: string;
  }
> = {
  listening: {
    label: "Listening",
    icon: Headphones,
    glyph: "text-violet-500",
    rule: "border-l-violet-500/70",
    bar: "bg-violet-500",
  },
  reading: {
    label: "Reading",
    icon: BookOpen,
    glyph: "text-blue-500",
    rule: "border-l-blue-500/70",
    bar: "bg-blue-500",
  },
  writing: {
    label: "Writing",
    icon: PencilLine,
    glyph: "text-coral",
    rule: "border-l-coral/70",
    bar: "bg-coral",
  },
  speaking: {
    label: "Speaking",
    icon: Microphone,
    glyph: "text-emerald-500",
    rule: "border-l-emerald-500/70",
    bar: "bg-emerald-500",
  },
  vocab: {
    label: "Vocabulary",
    icon: Cards,
    glyph: "text-amber-500",
    rule: "border-l-amber-500/70",
    bar: "bg-amber-500",
  },
};

/** The four graded IELTS skills, in the order the exam runs them. */
export const EXAM_SKILLS = [
  "listening",
  "reading",
  "writing",
  "speaking",
] as const satisfies readonly SkillKey[];

/**
 * A skill that carries a band score. Vocabulary is a study surface, not an
 * exam module, so anything keyed by band is keyed by this and not `SkillKey`.
 */
export type ExamSkillKey = (typeof EXAM_SKILLS)[number];
