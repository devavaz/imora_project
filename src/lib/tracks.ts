/**
 * Exam tracks.
 *
 * A track is a goal a learner is working toward. Tracks are mutually
 * exclusive as a *view* — you are either drilling for the exam or building
 * general English — so the sidebar swaps its nav wholesale when you switch.
 *
 * They are not mutually exclusive as *content*: Podcast Room, Articles and
 * Vocabulary serve both, and appear in both. Duplicating a few entries beats
 * making an IELTS student switch tracks to reach a podcast.
 *
 * What does NOT live in a track: Progress and Admission. XP, streak and levels
 * are account-wide (see src/lib/session-xp.ts), and admission mentoring serves
 * every track at once — a DTM student applying to a local university and an
 * IELTS student applying abroad both need it. Those stay pinned below the
 * track nav in SHARED_SECTIONS so switching exams never hides them.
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
 * General English reuses the surfaces that were never exam-specific in the
 * first place. Items with no content yet are badged and point at the hub.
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
      { href: "/podcast", label: "Podcast Room", icon: MicrophoneStage, tint: "text-cyan-500", match: (p) => p.startsWith("/podcast") },
      { href: "/articles", label: "Articles", icon: Newspaper, tint: "text-red-500", match: (p) => p.startsWith("/articles") },
      { href: "/vocabulary", label: "Vocabulary", icon: Cards, tint: "text-amber-500", match: (p) => p.startsWith("/vocabulary") },
    ],
  },
  {
    header: "Practice",
    items: [
      { href: "/general", label: "Grammar", icon: PenNib, tint: "text-violet-500", badge: "soon", match: () => false },
      { href: "/general", label: "Speaking", icon: Microphone, tint: "text-rose-500", badge: "soon", match: () => false },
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
    mobileItems: [
      { href: "/general", label: "Overview", icon: Compass, tint: "text-primary" },
      { href: "/podcast", label: "Podcast", icon: MicrophoneStage, tint: "text-cyan-500", match: (p) => p.startsWith("/podcast") },
      { href: "/vocabulary", label: "Vocab", icon: Cards, tint: "text-amber-500", match: (p) => p.startsWith("/vocabulary") },
    ],
  },
];

/** Nav that survives a track switch. See the file header for why. */
export const SHARED_SECTIONS: NavSection[] = [
  {
    header: "Progress",
    items: [
      { href: "/progress/attempts", label: "My Progress", icon: ChartLineUp, tint: "text-violet-500" },
      { href: "/leaderboard", label: "Leaderboard", icon: Trophy, tint: "text-amber-500" },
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
