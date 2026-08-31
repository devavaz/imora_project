import {
  Books,
  PenNib,
  Cards,
  Microphone,
  Headphones,
  NotePencil,
} from "@phosphor-icons/react/dist/ssr";
// Type-only: the SSR entry ships no `Icon` type, and a type import is erased,
// so this pulls no client runtime into these server components.
import type { Icon as PhIcon } from "@phosphor-icons/react";

/**
 * The General English rooms — the single source the sidebar's destinations,
 * the overview grid and each room page all read from.
 *
 * Deliberately nothing from the IELTS surfaces here: General is its own track
 * (see src/lib/tracks.ts), and a learner who picked it should never be handed
 * a page that grades them out of 9.
 *
 * A room is `live` once it has real content; until then its page renders the
 * shell in room-page.tsx and the sidebar row carries a "soon" badge. Flip the
 * flag, drop the badge in tracks.ts and give the folder a real page.tsx in the
 * same commit — the three drift apart the moment they are done separately.
 */

export type Room = {
  slug: string;
  title: string;
  /** Sidebar wording, when it has to be shorter than the title. */
  navLabel: string;
  icon: PhIcon;
  tint: string;
  /** One line, on the overview card. */
  blurb: string;
  /** What lands when the room ships. Three is the format; keep it. */
  coming: string[];
  live?: boolean;
};

export const ROOMS: Room[] = [
  {
    slug: "lessons",
    title: "Lessons",
    navLabel: "Lessons",
    icon: Books,
    tint: "text-emerald-500",
    blurb: "A path through everyday English, level by level.",
    coming: [
      "Short lessons built around one thing you can actually use that day.",
      "Levels that start at zero and stop when English has stopped being the hard part.",
      "Practice attached to the lesson, so it is not a second chore you skip.",
    ],
  },
  {
    slug: "grammar",
    title: "The Road",
    navLabel: "The Road",
    icon: PenNib,
    tint: "text-violet-500",
    blurb: "The structures that actually cause errors — not a reference nobody reads.",
    coming: [
      "One structure per session, taught from the sentences learners really get wrong.",
      "Explanations in plain language, with the rule after the example rather than before it.",
      "Drills that stop as soon as you have it, instead of running to a fixed count.",
    ],
    live: true,
  },
  {
    slug: "words",
    title: "Words",
    navLabel: "Words",
    icon: Cards,
    tint: "text-amber-500",
    blurb: "Vocabulary worth knowing, spaced so it stays known.",
    coming: [
      "Everyday words and collocations, chosen by how often they turn up in real speech.",
      "Spaced repetition that fits in the few minutes you have, not a nightly block.",
      "Every card carries the sentence it lives in, because a word alone does not stick.",
    ],
  },
  {
    slug: "speaking",
    title: "Speaking Club",
    navLabel: "Speaking Club",
    icon: Microphone,
    tint: "text-rose-500",
    blurb: "Talk before you feel ready — that is the whole method.",
    coming: [
      "Prompts you answer out loud and keep, so you can hear a month of progress.",
      "Feedback aimed at fluency and clarity rather than at an examiner's checklist.",
      "A topic each week, so there is a reason to come back on a day you would not.",
    ],
  },
  {
    slug: "listening",
    title: "Listening Lab",
    navLabel: "Listening Lab",
    icon: Headphones,
    tint: "text-cyan-500",
    blurb: "Real speech, at the speed people really use.",
    coming: [
      "Short clips of unscripted speech, with a transcript you can lean on and then drop.",
      "Replay by the sentence, for the three seconds you missed rather than the whole clip.",
      "Accents past the one the textbook picked.",
    ],
  },
  {
    slug: "writing",
    title: "Writing Corner",
    navLabel: "Writing Corner",
    icon: NotePencil,
    tint: "text-blue",
    blurb: "Write the things people actually write.",
    coming: [
      "Tasks drawn from real writing: a message, an email, a post, a complaint.",
      "Feedback on whether it reads naturally, not on how many linking words it contains.",
      "A steady nudge toward shorter, which is where most of the improvement is.",
    ],
  },
];

export function getRoom(slug: string): Room | undefined {
  return ROOMS.find((r) => r.slug === slug);
}
