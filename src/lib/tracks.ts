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
 * Progress and Future (Admission, Job Map) are account-wide — XP and streak
 * span every track, see src/lib/session-xp.ts — but they are not automatically
 * *shown* everywhere: each track opts in with `sharedNav`. IELTS does — its learners are the ones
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
  Signpost,
  Barbell,
  PencilSimpleLine,
  Microphone,
  type Icon as PhIcon,
} from "@phosphor-icons/react";

export type TrackId = "ielts" | "general";

/** "live" = real content behind every nav item. "soon" = shell + overview only. */
export type TrackStatus = "live" | "soon";

/**
 * The one colour every nav glyph is drawn in — rail rows, flyout rows, the
 * More menu and its trigger.
 *
 * Each item used to carry its own `tint`, so the rail was a column of eleven
 * different hues competing with the active row for attention. Colour in the
 * sidebar now means exactly one thing: this is where you are. An inactive icon
 * is this grey; the active row's icon is `text-primary`, and it is the only
 * coloured thing in the rail.
 *
 * So a new nav item takes no colour of its own. If one ever needs to stand
 * out, that is a badge, not a hue.
 */
export const NAV_ICON = "text-muted";

export type NavItem = {
  href: string;
  label: string;
  icon: PhIcon;
  badge?: "new" | "soon";
  match?: (path: string, skill: string | null) => boolean;
};

/**
 * A rail row that is not a destination: it opens a flyout panel beside the
 * sidebar holding its children.
 *
 * This exists because the rail was paying for every new feature by deleting an
 * old row. News was appended to the nav and landed below the fold of a 900px
 * window; Universities lost its row outright; the Progress and Future headers
 * were merged when the rail measured ~890px against the ~750-800px a 13"
 * laptop gives. A group costs *one* row no matter how many children it holds,
 * so the next surface is a line in a panel rather than an argument about which
 * existing row dies for it.
 *
 * It is not a general nesting mechanism. **Only the long tail groups** —
 * anything a learner opens daily stays a flat row, because a flyout trades
 * rail height for a click and that is a bad trade for Today, the drills and
 * Mock Tests. `mobileItems` is the existing declaration of which surfaces
 * those are; keep the two in step.
 *
 * `panel` is `NavSection[]`, not `NavItem[]`, so one row can open a panel that
 * is itself grouped — the 280px panel has the width for headers and full
 * labels that the 180px rail does not (see the badge-truncation note in
 * Navbar.tsx). A group never renders a badge of its own: `groupBadge` derives
 * one from its children, so a NEW item cannot hide behind a closed panel.
 */
export type NavGroup = {
  label: string;
  icon: PhIcon;
  panel: NavSection[];
};

export type NavEntry = NavItem | NavGroup;

export type NavSection = {
  /**
   * Only rendered when the panel or rail has more than one section. A single
   * section headed "Drills", opening off a rail row that already says
   * "Drills" and is highlighted, is the same word printed twice 12px apart.
   */
  header?: string;
  items: NavEntry[];
};

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return "panel" in entry;
}

/** Every leaf under a group, flattened — for active state and badge rollup. */
export function groupItems(group: NavGroup): NavItem[] {
  return group.panel.flatMap((section) => section.items.filter((i): i is NavItem => !isNavGroup(i)));
}

/**
 * The badge a collapsed group shows on the reader's behalf. "new" wins over
 * "soon": a shipped feature is worth a look, an unbuilt one is not, and only
 * one mark fits beside a rail label.
 */
export function groupBadge(group: NavGroup): "new" | "soon" | undefined {
  const badges = groupItems(group).map((i) => i.badge);
  if (badges.includes("new")) return "new";
  if (badges.includes("soon")) return "soon";
  return undefined;
}

/** Whether the current path is inside a group, so its rail row reads active. */
export function isGroupActive(group: NavGroup, path: string, skill: string | null): boolean {
  return groupItems(group).some((i) => (i.match ? i.match(path, skill) : path === i.href));
}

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
  /** Append SHARED_SECTIONS (Progress, Future) below this track's nav. */
  sharedNav: boolean;
  /** Bottom bar on mobile. Profile is appended by BottomNav itself. */
  mobileItems: NavItem[];
};

const IELTS_SECTIONS: NavSection[] = [
  {
    items: [
      { href: "/home", label: "Today", icon: SunHorizon },
      { href: "/planner", label: "Study Plan", icon: CalendarCheck },
    ],
  },
  {
    header: "Practice",
    items: [
      /* Drills is the one group in this rail, and it is the trial of the
         pattern rather than a rollout of it. Learn, Progress and Future stay
         flat until this row proves the trade is worth taking.

         What earns Drills the group is that it is the only rail row that has
         to grow: a drill exists per skill, and Writing and Speaking are
         coming. Four flat rows would be four rows of rail — the fold problem
         this whole mechanism exists to end — so the panel is where the fourth
         one lands for free. Two of the four are shells today, badged `soon`,
         because a menu that hides what is coming makes the product look
         smaller than it is.

         Their hrefs are the URLs those features will actually own. Until a
         route exists, `/drills/[type]` matches neither catalogue and redirects
         to the drills hub, so a click degrades to the nearest useful page and
         shipping the real page later needs no change here.

         The panel deliberately does NOT list the 27 question types. That
         belongs to the hub, which can show counts and per-type progress
         beside each one; a nav menu can only show the names, and 27 names is
         a wall to scan past on the way to the one row you wanted. */
      {
        label: "Drills",
        icon: Barbell,
        panel: [
          {
            header: "Drills",
            items: [
              { href: "/drills/reading",   label: "Reading Drills",   icon: BookOpenText,     match: (p) => p.startsWith("/drills/reading") || (p.startsWith("/drills") && !p.startsWith("/drills/listening") && !p.startsWith("/drills/dictation") && !p.startsWith("/drills/writing") && !p.startsWith("/drills/speaking")) },
              { href: "/drills/listening", label: "Listening Drills", icon: Headphones,       match: (p) => p.startsWith("/drills/listening") || p.startsWith("/drills/dictation") || p.includes("skill=listening") },
              { href: "/drills/writing",   label: "Writing Drills",   icon: PencilSimpleLine, badge: "soon", match: (p) => p.startsWith("/drills/writing") },
              { href: "/drills/speaking",  label: "Speaking Drills",  icon: Microphone,       badge: "soon", match: (p) => p.startsWith("/drills/speaking") },
            ],
          },
        ],
      },
      { href: "/tests", label: "Mock Tests", icon: Exam, match: (p) => p.startsWith("/tests") },
    ],
  },
  {
    header: "Learn",
    items: [
      { href: "/grammar", label: "Grammar", icon: Path, match: (p) => p.startsWith("/grammar") },
      { href: "/courses", label: "Lessons", icon: GraduationCap, match: (p) => p.startsWith("/courses") },
      { href: "/vocabulary", label: "Vocabulary", icon: Cards, match: (p) => p.startsWith("/vocabulary") },
      { href: "/podcast", label: "Podcast Room", icon: MicrophoneStage, match: (p) => p.startsWith("/podcast") },
      { href: "/ai", label: "AI Tutor", icon: ChatTeardropText, badge: "soon" },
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
      { href: "/general/grammar", label: "The Road", icon: Path, match: (p) => p.startsWith("/general/grammar") },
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
      { href: "/home", label: "Today", icon: SunHorizon },
      { href: "/drills/reading", label: "Drills", icon: BookOpenText, match: (p) => p.startsWith("/drills") },
      { href: "/tests", label: "Tests", icon: Exam, match: (p) => p.startsWith("/tests") },
      { href: "/vocabulary", label: "Vocab", icon: Cards, match: (p) => p.startsWith("/vocabulary") },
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
      { href: "/general/grammar", label: "The Road", icon: Path, match: (p) => p.startsWith("/general/grammar") },
    ],
  },
];

/** Account-wide nav (Progress, Future), shown under tracks that opt in via `sharedNav`. */
export const SHARED_SECTIONS: NavSection[] = [
  {
    header: "Progress",
    items: [
      { href: "/progress/attempts", label: "My Progress", icon: ChartLineUp },
      { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
    ],
  },
  {
    /* One section, not two. Admission and Job Map answer the same question
       from opposite ends — where do I go, and what do I become — and the pay
       table already joins them at the seam (a job's country row links to that
       country's admission package). Two headers introducing three rows was
       header overhead, and it cost the fold: the rail measured ~890px against
       the ~750-800px a 13" laptop window gives, so the newest row and its NEW
       badge sat below the scroll — exactly how News was lost before it moved
       into More.

       Job Map is first because picking a field comes before picking a country,
       and the rail reads top-down as the order things happen.

       Universities is deliberately not a row. It is a Coming Soon shell —
       noindex, and `UniversitiesBrowser` is mounted by no route — so it was
       spending a permanent rail slot, and the fold, on a page with nothing
       behind it. It stays reachable from the tab row on /admission until it
       has content. A NavGroup is the eventual home for it — a line in a panel
       costs no rail height — but this rail is trialling exactly one group
       (Drills) before the pattern spreads.

       Career content carries no exam framing, so when English's rail is
       rebuilt it should get the Job Map row — `sharedNav` gates this whole
       block on chasing a band, which is right for Admission and wrong for
       Job Map. Splitting the two needs its own flag. */
    header: "Future",
    items: [
      { href: "/kasb", label: "Job Map", icon: Signpost, badge: "new", match: (p) => p.startsWith("/kasb") },
      { href: "/admission", label: "Admission", icon: Buildings, badge: "new", match: (p) => p.startsWith("/admission") },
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
