/**
 * Exam tracks.
 *
 * A track is a goal a learner is working toward. Tracks are mutually
 * exclusive as a *view* — you are either drilling for the exam or building
 * English — so the sidebar swaps its nav wholesale when you switch.
 *
 * A track owns its nav outright. English shares no entry with IELTS —
 * not Podcast Room, not Vocabulary — because those surfaces are
 * built around a band score even where the content is not, and a learner who
 * chose English should never be handed one. Shared *content* is reached from
 * within a track's own rooms, not by borrowing the other track's nav rows.
 *
 * Progress and Admission are account-wide (XP and streak span every track, see
 * src/lib/session-xp.ts) but they are not automatically *shown* everywhere:
 * each track opts in with `sharedNav`. IELTS does — its learners are the ones
 * chasing a band and an offer letter. English does not: a leaderboard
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
  GlobeHemisphereWest,
  ChatsCircle,
  Megaphone,
  Path,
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
      { href: "/grammar", label: "Grammar", icon: Path, tint: "text-violet-500", match: (p) => p.startsWith("/grammar") },
      { href: "/courses", label: "Lessons", icon: GraduationCap, tint: "text-emerald-500", match: (p) => p.startsWith("/courses") },
      { href: "/vocabulary", label: "Vocabulary", icon: Cards, tint: "text-amber-500", match: (p) => p.startsWith("/vocabulary") },
      { href: "/podcast", label: "Podcast Room", icon: MicrophoneStage, tint: "text-cyan-500", match: (p) => p.startsWith("/podcast") },
      { href: "/ai", label: "AI Tutor", icon: ChatTeardropText, tint: "text-blue", badge: "soon" },
    ],
  },
];

/**
 * English is its own product, not IELTS with the exam bits hidden.
 * Nothing here points at an IELTS route: a learner on this track never lands
 * on a page that grades them out of 9. Routes stay under /general/*.
 *
 * Nav is this one room while the track is rebuilt. Other /general/* pages
 * still exist by URL; they are not destinations from the rail.
 */
const GENERAL_SECTIONS: NavSection[] = [
  {
    items: [
      { href: "/general/grammar", label: "The Road", icon: Path, tint: "text-primary", match: (p) => p.startsWith("/general/grammar") },
    ],
  },
];

/**
 * Product news — chrome, not a track destination.
 *
 * It is not in `sections` and not a `sharedNav` section like Progress and
 * Admission. Those are learning surfaces framed by an exam, which is why
 * English is right to refuse them; this is the team telling its readers what
 * changed in the app they are both standing in, so no track may opt out of it
 * and none of them owns it.
 *
 * That makes it a sibling of More and Profile rather than a nav item, and it
 * lives *inside* More at every width — `MoreMenu` builds its row from this
 * declaration. It cannot go in the scrolling nav: appended there it sat below
 * Universities, off the bottom of a 900px window, and an unread badge nobody
 * scrolls to is not a notification. It had its own pinned footer row for a
 * while, which fixed the visibility but spent a permanent slot in the rail's
 * last two rows on a surface most readers open a few times a year.
 *
 * So the badge moved to the More trigger — visible at every viewport height,
 * one click deeper. `MoreMenu` owns that count; nothing else may render it, or
 * the same unread state will be drawn twice and drift.
 *
 * Kept out of `mobileItems` too: the bottom bar is for surfaces a learner opens
 * daily. Phones reach News the same way, through More.
 */
export const NEWS_HREF = "/news";

export const NEWS_NAV: NavItem = {
  href: NEWS_HREF,
  label: "News",
  icon: Megaphone,
  tint: "text-rose-500",
  match: (p) => p.startsWith("/news"),
};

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
    label: "English",
    name: "English",
    tagline: "Everyday English — short, and actually usable.",
    icon: ChatsCircle,
    status: "live",
    home: "/general/grammar",
    sections: GENERAL_SECTIONS,
    sharedNav: false,
    mobileItems: [
      { href: "/general/grammar", label: "The Road", icon: Path, tint: "text-primary", match: (p) => p.startsWith("/general/grammar") },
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
