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
 * This map existed three times — `SKILLS` in the home client, and a
 * `SKILL_BORDER` / `TASK_PRESENTATION` pair in the today-route module — and the
 * three had already drifted apart on icon and tint. A skill is an identity, so
 * it gets exactly one definition and every surface reads it from here.
 *
 * A skill hue is an *identifier*, never decoration. It may appear as:
 *   - `glyph`  the icon colour
 *   - `bar`    the fill of a progress meter
 *
 * It may never become a card background, and it is no longer a tile border
 * either: a `rule` token used to sit here and paint a 2px tinted left edge, but
 * a stack of those tiles turned the card's left margin into a column of
 * stripes. Tinted surfaces are what made four skills read as four different
 * products; the hue belongs on the glyph, and the surface stays white.
 */
export const SKILL: Record<
  SkillKey,
  {
    label: string;
    icon: React.ElementType;
    /** Icon colour. */
    glyph: string;
    /** Meter fill. */
    bar: string;
  }
> = {
  listening: {
    label: "Listening",
    icon: Headphones,
    glyph: "text-violet-500",
    bar: "bg-violet-500",
  },
  reading: {
    label: "Reading",
    icon: BookOpen,
    glyph: "text-blue-500",
    bar: "bg-blue-500",
  },
  writing: {
    label: "Writing",
    icon: PencilLine,
    glyph: "text-coral",
    bar: "bg-coral",
  },
  speaking: {
    label: "Speaking",
    icon: Microphone,
    glyph: "text-emerald-500",
    bar: "bg-emerald-500",
  },
  vocab: {
    label: "Vocabulary",
    icon: Cards,
    glyph: "text-amber-500",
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
