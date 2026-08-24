/**
 * Exam tracks.
 *
 * A track is a goal a learner is working toward. Tracks are mutually
 * exclusive as a *view* — you are either drilling for the exam or building
 * general English — so the sidebar swaps its nav wholesale when you switch.
 *
 * A track owns its nav outright. General English shares no entry with IELTS —
 * not Podcast Room, not Articles, not Vocabulary — because those surfaces are
 * built around a band score even where the content is not, and a learner who
 * chose General should never be handed one. Shared *content* is reached from
 * within a track's own rooms, not by borrowing the other track's nav rows.
 *
 * Progress and Admission are account-wide (XP and streak span every track, see
 * src/lib/session-xp.ts) but they are not automatically *shown* everywhere:
 * each track opts in with `sharedNav`. IELTS does — its learners are the ones
 * chasing a band and an offer letter. General English does not: a leaderboard
 * and a university pipeline are exactly the exam-track framing that track
 * exists to avoid. Both surfaces stay reachable by URL either way.
 *
 * IELTS keeps the original unprefixed routes (/home, /tests, /drills…). Do not
 * move it under /ielts — every inbound link and sitemap entry points at the
 * flat paths, and the redirect churn buys nothing.
 */

import {
  SunHorizon,
  BookOpenText,
  Cards,
  Exam,
  ChatTeardropText,
  CalendarCheck,
  GraduationCap,
  Buildings,
  Headphones,
  MicrophoneStage,
  ChartLineUp,
  Trophy,
  Newspaper,
  GlobeHemisphereWest,
  ChatsCircle,
  Compass,
  PenNib,
  Microphone,
  Books,
  NotePencil,
  type Icon as PhIcon,
} from "@phosphor-icons/react";

export type TrackId = "ielts" | "general";

/** "live" = real content behind every nav item. "soon" = shell + overview only. */
export type TrackStatus = "live" | "soon";

export type NavItem = {
  href: string;
  label: string;
  icon: PhIcon;
  tint: string;
  badge?: "new" | "soon";
  match?: (path: string, skill: string | null) => boolean;
};

export type NavSection = {
  header?: string;
  items: NavItem[];
};

export type Track = {
  id: TrackId;
  /** Switcher pill. Kept short — the sidebar is 180px and fits three. */
  label: string;
  /** Full name, for overview pages and meta. */
  name: string;
  tagline: string;
  /** Shown in the exam selector, beside the label. */
  icon: PhIcon;
  status: TrackStatus;
  home: string;
  sections: NavSection[];
  /** Append SHARED_SECTIONS (Progress, Admission) below this track's nav. */
  sharedNav: boolean;
  /** Bottom bar on mobile. Profile is appended by BottomNav itself. */
  mobileItems: NavItem[];
};

const IELTS_SECTIONS: NavSection[] = [
  {
    items: [
      { href: "/home", label: "Today", icon: SunHorizon, tint: "text-amber-500" },
      { href: "/planner", label: "Study Plan", icon: CalendarCheck, tint: "text-violet-500" },
    ],
  },
  {
    header: "Practice",
    items: [
      { href: "/drills/reading",   label: "Reading Drills",   icon: BookOpenText, tint: "text-primary", match: (p) => p.startsWith("/drills/reading") || (p.startsWith("/drills") && !p.startsWith("/drills/listening") && !p.startsWith("/drills/dictation")) },
      { href: "/drills/listening", label: "Listening Drills", icon: Headphones,   tint: "text-cyan-500", match: (p) => p.startsWith("/drills/listening") || p.startsWith("/drills/dictation") || p.includes("skill=listening") },
      { href: "/tests", label: "Mock Tests", icon: Exam, tint: "text-blue", match: (p) => p.startsWith("/tests") },
    ],
  },
  {
    header: "Learn",
    items: [
      { href: "/courses", label: "Lessons", icon: GraduationCap, tint: "text-emerald-500", match: (p) => p.startsWith("/courses") },
      { href: "/vocabulary", label: "Vocabulary", icon: Cards, tint: "text-amber-500", match: (p) => p.startsWith("/vocabulary") },
      { href: "/podcast", label: "Podcast Room", icon: MicrophoneStage, tint: "text-cyan-500", match: (p) => p.startsWith("/podcast") },
      { href: "/articles", label: "Articles", icon: Newspaper, tint: "text-red-500", match: (p) => p.startsWith("/articles") },
      { href: "/ai", label: "AI Tutor", icon: ChatTeardropText, tint: "text-blue", badge: "soon" },
    ],
  },
];

/**
 * General English is its own product, not IELTS with the exam bits hidden.
 * Nothing here points at an IELTS route: a learner on this track never lands
 * on a page that grades them out of 9. Every room lives under /general/*.
 *
 * The rooms ship as shells first (badged "soon", real routes so the nav is
 * never a dead click) and fill in one at a time. Drop the badge in the same
 * commit that gives a room real content — a badge that outlives the shell is
 * how a track starts looking abandoned.
 */
const GENERAL_SECTIONS: NavSection[] = [
  {
    items: [
      { href: "/general", label: "Overview", icon: Compass, tint: "text-primary" },
    ],
  },
  {
    header: "Learn",
    items: [
      { href: "/general/lessons", label: "Lessons", icon: Books, tint: "text-emerald-500", badge: "soon", match: (p) => p.startsWith("/general/lessons") },
      { href: "/general/grammar", label: "Grammar", icon: PenNib, tint: "text-violet-500", match: (p) => p.startsWith("/general/grammar") },
      { href: "/general/words", label: "Words", icon: Cards, tint: "text-amber-500", badge: "soon", match: (p) => p.startsWith("/general/words") },
    ],
  },
  {
    header: "Practice",
    items: [
      { href: "/general/speaking", label: "Speaking Club", icon: Microphone, tint: "text-rose-500", badge: "soon", match: (p) => p.startsWith("/general/speaking") },
      { href: "/general/listening", label: "Listening Lab", icon: Headphones, tint: "text-cyan-500", badge: "soon", match: (p) => p.startsWith("/general/listening") },
      { href: "/general/writing", label: "Writing Corner", icon: NotePencil, tint: "text-blue", badge: "soon", match: (p) => p.startsWith("/general/writing") },
    ],
  },
];

export const TRACKS: Track[] = [
  {
    id: "ielts",
    label: "IELTS",
    name: "IELTS Academic",
    tagline: "Band 1–9 across Reading, Listening, Writing and Speaking.",
    icon: GlobeHemisphereWest,
    status: "live",
    home: "/home",
    sections: IELTS_SECTIONS,
    sharedNav: true,
    mobileItems: [
      { href: "/home", label: "Today", icon: SunHorizon, tint: "text-amber-500" },
      { href: "/drills/reading", label: "Drills", icon: BookOpenText, tint: "text-primary", match: (p) => p.startsWith("/drills") },
      { href: "/tests", label: "Tests", icon: Exam, tint: "text-blue", match: (p) => p.startsWith("/tests") },
      { href: "/vocabulary", label: "Vocab", icon: Cards, tint: "text-amber-500", match: (p) => p.startsWith("/vocabulary") },
    ],
  },
  {
    id: "general",
    label: "General English",
    name: "General English",
    tagline: "Everyday English — listening, reading and words you actually use.",
    icon: ChatsCircle,
    status: "live",
    home: "/general",
    sections: GENERAL_SECTIONS,
    sharedNav: false,
    mobileItems: [
      { href: "/general", label: "Overview", icon: Compass, tint: "text-primary" },
      { href: "/general/lessons", label: "Lessons", icon: Books, tint: "text-emerald-500", match: (p) => p.startsWith("/general/lessons") },
      { href: "/general/words", label: "Words", icon: Cards, tint: "text-amber-500", match: (p) => p.startsWith("/general/words") },
      { href: "/general/speaking", label: "Speaking", icon: Microphone, tint: "text-rose-500", match: (p) => p.startsWith("/general/speaking") },
    ],
  },
];

/** Account-wide nav, shown under the tracks that opt in via `sharedNav`. */
export const SHARED_SECTIONS: NavSection[] = [
  {
    header: "Progress",
    items: [
      { href: "/progress/attempts", label: "My Progress", icon: ChartLineUp, tint: "text-violet-500" },
      { href: "/leaderboard", label: "Leaderboard", icon: Trophy, tint: "text-amber-500", badge: "soon" },
    ],
  },
  {
    header: "Admission",
    items: [
      { href: "/admission", label: "Admission", icon: Buildings, tint: "text-rose-500", badge: "new", match: (p) => p === "/admission" },
      { href: "/admission/universities", label: "Universities", icon: GraduationCap, tint: "text-amber-500", match: (p) => p.startsWith("/admission/universities") },
    ],
  },
];

/** The sidebar for a track, shared sections included only if it opts in. */
export function navSectionsFor(track: Track): NavSection[] {
  return track.sharedNav ? [...track.sections, ...SHARED_SECTIONS] : track.sections;
}

const TRACK_PREFIX: Array<[TrackId, string]> = [["general", "/general"]];

/**
 * Which track a path belongs to. Shared paths (/admission, /progress) fall
 * through to IELTS — harmless while it is the only live track. Once a second
 * track ships, persist the last explicit choice and prefer it here.
 */
export function trackFromPath(pathname: string): TrackId {
  for (const [id, prefix] of TRACK_PREFIX) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return id;
  }
  return "ielts";
}

export function getTrack(id: TrackId): Track {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}
