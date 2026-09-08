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
 * Progress is account-wide — XP and streak span every track, see
 * src/lib/session-xp.ts — but it is not automatically *shown* everywhere: each
 * track opts in with `sharedNav`. IELTS does; English does not, because a
 * leaderboard is exactly the exam framing that track exists to avoid. It stays
 * reachable by URL either way.
 *
 * **There is no track switcher, and Future is a group.** Career Quiz, Job Map
 * and Admission have been all three things now, and the third is the one that
 * holds. As `sharedNav` rows they put a header and three flat rows in every
 * IELTS reader's rail and pushed it to ~890px against the ~750-800px a 13"
 * laptop window gives. As a track of their own they cost the rail nothing and
 * cost something worse: a mode. A reader drilling for a band and a reader
 * pricing a visa are the same person on the same afternoon, and a switcher
 * made them declare which one they were before the rail would show them the
 * other. `NavGroup` is the mechanism that was missing both times — one rail
 * row, a panel with as many children as the surface grows, no fold and no
 * mode. See `FUTURE_GROUP`.
 *
 * What survives of the track concept is the narrow thing it was always good
 * for: **which rail does this path get**. Two rails, resolved by prefix in
 * `trackFromPath`, with no control anywhere that switches between them —
 * English is reached by URL, and everything else is one sidebar.
 *
 * So a `Track` carries no label, name, tagline, icon or status any more. Those
 * fields existed for the switcher's row and its menu; with the control gone
 * they described nothing that renders, and a field nothing reads is a field
 * that goes stale without anyone finding out.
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
  Handshake,
  Compass,
  Headphones,
  MicrophoneStage,
  ChartLineUp,
  Trophy,
  Megaphone,
  Path,
  Signpost,
  Barbell,
  RocketLaunch,
  PencilSimpleLine,
  Microphone,
  type Icon as PhIcon,
} from "@phosphor-icons/react";

export type TrackId = "ielts" | "general";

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

/**
 * The same job as `NAV_ICON`, on the rail's own dark ground.
 *
 * Two constants rather than one repointed token, because the two grounds are
 * both still live: the rail and its panels are Obsidian, and the mobile top
 * bar — which has no rail under 901px — is still white. A single icon colour
 * cannot serve both, and repointing `NAV_ICON` would have quietly put
 * `--rail-dim` on that white bar at 1.9:1.
 */
export const RAIL_ICON = "text-[var(--rail-dim)]";

/**
 * The surface every panel the rail opens is drawn on — `MoreMenu`'s menu and
 * every `NavFlyout` group panel.
 *
 * Shared because the two open off rows 200px apart in the same column, and
 * they were drawn to different specs: 252px against 264px wide, a hairline at
 * 70% opacity against a full one, a soft long shadow against `shadow-2xl`, and
 * one of them translucent with a backdrop blur. Nothing distinguishes the two
 * kinds of panel to a reader, so nothing should distinguish them on screen.
 *
 * `--rail-panel` is the rail's own colour, and the separation is carried by
 * `--rail-panel-edge` plus the shadow rather than by lifting the fill. Lifting
 * it was the first attempt and it does not survive the lighter ground: a panel
 * a step brighter than the ground leaves its own 10px section headers at
 * 4.17:1 — measured on the ink blue this replaced, and the ceiling only gets
 * lower as the ground gets lighter.
 * A border can be as light as it likes; a surface has everything on it to
 * carry.
 */
export const NAV_PANEL =
  "w-[264px] rounded-2xl border border-[var(--rail-panel-edge)] " +
  "bg-[var(--rail-panel)] p-1.5 " +
  "shadow-[0_16px_48px_-12px_rgba(8,14,26,0.55)]";

/**
 * The same panel on a light ground — the mobile top bar's More menu, which
 * hangs off white chrome at a width where the rail does not exist. Keeping it
 * light is a decision, not an oversight: a dark popover under a white bar is
 * new furniture rather than a continuation of anything.
 */
export const NAV_PANEL_LIGHT =
  "w-[264px] rounded-2xl border border-border bg-white p-1.5 " +
  "shadow-[0_16px_48px_-12px_rgba(15,23,42,0.22)]";

/**
 * Where that surface starts: 8px clear of the rail's outer edge, so the panel
 * sits *beside* the sidebar rather than on top of the row that opened it.
 *
 * The flyout used to be `--rail - 8px` — overlapping the rail — to spare the
 * pointer a dead gap on its way across. That is a real problem and it is
 * solved by `NAV_PANEL_BRIDGE` instead: an invisible 8px strip that belongs to
 * the panel for hover purposes without being drawn. Buying pointer travel with
 * an inconsistent resting position charges the reader for a problem only the
 * cursor has.
 */
export const NAV_PANEL_LEFT = "left-[calc(var(--rail)_+_8px)]";

/**
 * The hover bridge: the panel's positioned wrapper starts flush with the rail
 * and pads the panel 8px to the right, so the strip between the two is inside
 * the wrapper's hover region while the visible panel still rests on
 * `NAV_PANEL_LEFT`. Only a flyout needs it — `MoreMenu` opens on click.
 */
export const NAV_PANEL_BRIDGE = "fixed left-[var(--rail)] pl-2";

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
 * Two rows use it: Drills, which has to grow a child per skill, and Future,
 * which had five. It is not a general nesting mechanism. **Only the long tail
 * groups** —
 * anything a learner opens daily stays a flat row, because a flyout trades
 * rail height for a click and that is a bad trade for Today, the drills and
 * Mock Tests. `mobileItems` is the existing declaration of which surfaces
 * those are; keep the two in step.
 *
 * `panel` is `NavSection[]`, not `NavItem[]`, so one row can open a panel that
 * is itself grouped — the 280px panel has the width for headers and full
 * labels that the rail does not (see the badge-truncation note in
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

/** Every leaf in a list of sections, groups opened out — one flattening for
 *  active state, badge rollup and anything else that has to see the leaves. */
export function sectionItems(sections: NavSection[]): NavItem[] {
  return sections.flatMap((section) =>
    section.items.flatMap((entry) =>
      isNavGroup(entry) ? groupItems(entry) : [entry],
    ),
  );
}

/** Every leaf under a group, flattened — for active state and badge rollup. */
export function groupItems(group: NavGroup): NavItem[] {
  return group.panel.flatMap((section) =>
    section.items.filter((i): i is NavItem => !isNavGroup(i)),
  );
}

/** "new" over "soon" — a shipped feature is worth a look, an unbuilt one is
 *  not, and only one mark fits on a rail row or a switcher pill. */
function rollUp(items: NavItem[]): "new" | "soon" | undefined {
  const badges = items.map((i) => i.badge);
  if (badges.includes("new")) return "new";
  if (badges.includes("soon")) return "soon";
  return undefined;
}

/**
 * The badge a collapsed group shows on the reader's behalf. "new" wins over
 * "soon": a shipped feature is worth a look, an unbuilt one is not, and only
 * one mark fits beside a rail label.
 */
export function groupBadge(group: NavGroup): "new" | "soon" | undefined {
  return rollUp(groupItems(group));
}

/** Whether the current path is inside a group, so its rail row reads active. */
export function isGroupActive(
  group: NavGroup,
  path: string,
  skill: string | null,
): boolean {
  return groupItems(group).some((i) =>
    i.match ? i.match(path, skill) : path === i.href,
  );
}

/**
 * A rail, addressed by the paths that get it. Nothing more — see the note at
 * the top of this file for the label/name/tagline/icon/status fields that went
 * with the switcher.
 */
export type Track = {
  id: TrackId;
  sections: NavSection[];
  /** Append SHARED_SECTIONS (Progress) below this track's nav. */
  sharedNav: boolean;
  /** Bottom bar on mobile. Profile is appended by BottomNav itself. */
  mobileItems: NavItem[];
};

/**
 * Future — where do I go, and what do I become.
 *
 * **One rail row opening a panel, not a track and not five flat rows.** The
 * flat version pushed the rail past the fold; the track version put the whole
 * of it behind a mode a reader had to leave IELTS to enter, which is how the
 * newest surfaces in the product ended up somewhere nobody drilling for a band
 * would look. A group costs one row and holds as many children as this grows
 * to — the trade `NavGroup` exists to make, and the second row in the rail to
 * take it after Drills.
 *
 * The row is worth the click that a flat row would not be. Choosing a country
 * is not a daily act — `mobileItems` is this file's own declaration of which
 * surfaces are, and the Drills / Mock Tests / Today rows stay flat for exactly
 * that reason. Picking a field is something a learner does a handful of times,
 * and then lives inside the pages it leads to.
 *
 * **Two sections in the panel, because the group asks two questions.** The
 * children shipped in one unheaded block, which read as equivalent doors onto
 * the same thing. They are not: the quiz and the map answer *what work* (a
 * field, a job, what it pays, whether AI eats it) and they feed each other —
 * the quiz's whole output is a shortlist of plates on the map. Admission
 * answers *where you go and how you get in*, a different act on a different
 * clock: countries, packages, tuition, a language gate. A reader who has not
 * chosen a field is not shopping for a visa, and one already holding an offer
 * is done with the map.
 *
 * Headers are affordable in a 280px panel in a way they are not in a 200px
 * rail — that width is the reason `NavGroup.panel` is `NavSection[]` at all.
 * Neither may be "Future": the row that opened the panel already says it, and
 * `NavFlyout` suppresses a lone panel header for the same reason. Nor is the
 * second one "Admission" — a section headed with the same word as its only row
 * is the duplication `NavSection.header` warns about, and "Study Abroad" names
 * what the section grows into.
 *
 * Career Quiz sits above Job Map because it is the row for the reader who
 * cannot use the other one yet. The map is fifty-five fields, which is the
 * right shape for somebody who already knows their field and the wrong one for
 * the majority who do not — for them the grid *is* the question. It used to be
 * a card above that grid, which meant the answer was only ever found by someone
 * who had already walked into the question.
 *
 * `/kasb/test`'s match has to be checked before Job Map's, and Job Map's has to
 * exclude it: `/kasb/test` starts with `/kasb`, so a bare prefix test lights
 * both rows at once.
 *
 * Study Abroad carries all three of the admission hub's panes, not one row onto
 * a tab strip. The strip was the whole of that surface's navigation and it is
 * invisible from the rail, so a reader standing on the Job Map had no way to
 * see that a consultant call or a university browser existed — the section read
 * as one page. Rows are what a sidebar is for. That cost 1-on-1 Strategy its
 * `useState` and bought it `/admission/strategy`: a rail row cannot select
 * somebody else's local state, so every pane needed a URL. Universities keeps
 * its `soon` mark rather than being held back — it is a Coming Soon shell
 * (noindex, `UniversitiesBrowser` mounted by no route), and hiding what is
 * coming makes the section look smaller than it is.
 *
 * The hub's own tab strip stays where it is all the same: **the rail is desktop
 * only** (min-[901px]), so on a phone that strip is one of the two doors to
 * Strategy and Universities — the other being the bottom bar's Future slot,
 * which lands on the Job Map. It stays on `/admission` *only*, though; Strategy
 * and Universities each carried a copy, which opened both pages with a strip
 * whose one lit cell named the page already on screen.
 */
const FUTURE_GROUP: NavGroup = {
  label: "Future",
  icon: RocketLaunch,
  panel: [
    {
      header: "Career",
      items: [
        {
          href: "/kasb/test",
          label: "Career Quiz",
          icon: Compass,
          badge: "new",
          match: (p) => p.startsWith("/kasb/test"),
        },
        {
          href: "/kasb",
          label: "Job Map",
          icon: Signpost,
          badge: "new",
          match: (p) => p.startsWith("/kasb") && !p.startsWith("/kasb/test"),
        },
      ],
    },
    {
      header: "Study Abroad",
      items: [
        /* Packages is the hub itself, so its match has to *subtract* its
           siblings: `/admission/strategy` and `/admission/universities` both
           start with `/admission`, and a bare prefix test would light all three
           rows at once — the same trap Job Map's match steps around above.
           Lesson routes (`/admission/packages/…`) belong to this row. */
        {
          href: "/admission",
          label: "Packages",
          icon: Buildings,
          badge: "new",
          match: (p) =>
            p.startsWith("/admission") &&
            !p.startsWith("/admission/strategy") &&
            !p.startsWith("/admission/universities"),
        },
        /* No badge, and not an oversight. The row directly above it already
           marks the section NEW, and a mark on every row in a section marks
           none of them. */
        {
          href: "/admission/strategy",
          label: "1-on-1 Strategy",
          icon: Handshake,
          match: (p) => p.startsWith("/admission/strategy"),
        },
        {
          href: "/admission/universities",
          label: "Universities",
          icon: GraduationCap,
          badge: "soon",
          match: (p) => p.startsWith("/admission/universities"),
        },
      ],
    },
  ],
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
         pattern rather than a rollout of it. Learn and Progress stay flat
         until this row proves the trade is worth taking.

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
              {
                href: "/drills/reading",
                label: "Reading Drills",
                icon: BookOpenText,
                match: (p) =>
                  p.startsWith("/drills/reading") ||
                  (p.startsWith("/drills") &&
                    !p.startsWith("/drills/listening") &&
                    !p.startsWith("/drills/dictation") &&
                    !p.startsWith("/drills/writing") &&
                    !p.startsWith("/drills/speaking")),
              },
              {
                href: "/drills/listening",
                label: "Listening Drills",
                icon: Headphones,
                match: (p) =>
                  p.startsWith("/drills/listening") ||
                  p.startsWith("/drills/dictation") ||
                  p.includes("skill=listening"),
              },
              {
                href: "/drills/writing",
                label: "Writing Drills",
                icon: PencilSimpleLine,
                badge: "soon",
                match: (p) => p.startsWith("/drills/writing"),
              },
              {
                href: "/drills/speaking",
                label: "Speaking Drills",
                icon: Microphone,
                badge: "soon",
                match: (p) => p.startsWith("/drills/speaking"),
              },
            ],
          },
        ],
      },
      {
        href: "/tests",
        label: "Mock Tests",
        icon: Exam,
        match: (p) => p.startsWith("/tests"),
      },
    ],
  },
  {
    header: "Learn",
    items: [
      {
        href: "/grammar",
        label: "Grammar",
        icon: Path,
        match: (p) => p.startsWith("/grammar"),
      },
      {
        href: "/courses",
        label: "Lessons",
        icon: GraduationCap,
        match: (p) => p.startsWith("/courses"),
      },
      {
        href: "/vocabulary",
        label: "Vocabulary",
        icon: Cards,
        match: (p) => p.startsWith("/vocabulary"),
      },
      {
        href: "/podcast",
        label: "Podcast Room",
        icon: MicrophoneStage,
        match: (p) => p.startsWith("/podcast"),
      },
      { href: "/ai", label: "AI Tutor", icon: ChatTeardropText, badge: "soon" },
    ],
  },
  /* Its own section, and deliberately unheaded. A header here could only say
     "Future" above a row that says "Future" — the duplication `header`'s own
     note forbids — and any other word would name the row something the panel
     does not. The section is what buys the row its air: `Navbar` opens a
     headerless section that is not the first one on the same `pt-3` a header
     would have taken, so the row reads as its own block rather than as a
     sixth thing to learn under Learn. */
  { items: [FUTURE_GROUP] },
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
      {
        href: "/general/grammar",
        label: "The Road",
        icon: Path,
        match: (p) => p.startsWith("/general/grammar"),
      },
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
    sections: IELTS_SECTIONS,
    sharedNav: true,
    mobileItems: [
      { href: "/home", label: "Today", icon: SunHorizon },
      {
        href: "/drills/reading",
        label: "Drills",
        icon: BookOpenText,
        match: (p) => p.startsWith("/drills"),
      },
      {
        href: "/tests",
        label: "Tests",
        icon: Exam,
        match: (p) => p.startsWith("/tests"),
      },
      {
        href: "/vocabulary",
        label: "Vocab",
        icon: Cards,
        match: (p) => p.startsWith("/vocabulary"),
      },
      /* Future's only door on a phone. The rail is desktop-only, so the group
         row that carries these five surfaces at ≥901px does not exist here,
         and `/kasb` and `/admission` used to be reached through a bottom bar
         of their own that a track switch swapped in — a bar this rail no
         longer has any way to summon.

         One slot for five surfaces, and it lands on the Job Map rather than
         the quiz: a slot should open the landscape, not start the reader on a
         quiz they may already have taken, and the quiz is one card up from
         where they land. Admission is matched here too so the slot stays lit
         while a reader is inside it, and `/admission`'s own tab strip is what
         carries them on to Strategy and Universities.

         Six slots is the ceiling. Measured in Geist on a 430px bar with gap-1
         and px-2: a cell is 68.3px and holds 52.3px of 10px/700 text, and the
         longest of the six labels is "Profile" at 32.4px. A seventh slot cuts
         the cell to 54.3px — 38.3px of text — and starts truncating. */
      {
        href: "/kasb",
        label: "Future",
        icon: RocketLaunch,
        match: (p) => p.startsWith("/kasb") || p.startsWith("/admission"),
      },
    ],
  },
  {
    /* Reached by URL and nothing else. It was already withdrawn from the
       switcher while the track is thin, and there is no switcher now — so what
       this entry buys is that `/general/grammar` still renders its own rail
       and its own bottom bar for a reader who has that URL. */
    id: "general",
    sections: GENERAL_SECTIONS,
    sharedNav: false,
    mobileItems: [
      {
        href: "/general/grammar",
        label: "The Road",
        icon: Path,
        match: (p) => p.startsWith("/general/grammar"),
      },
    ],
  },
];

/**
 * Account-wide nav, shown under tracks that opt in via `sharedNav`.
 *
 * One section now. Future used to be the second; it is a group in the IELTS
 * rail — see `FUTURE_GROUP`. What is left is genuinely account-wide *and*
 * exam-framed: a band history and a leaderboard.
 */
export const SHARED_SECTIONS: NavSection[] = [
  {
    header: "Progress",
    items: [
      { href: "/progress/attempts", label: "My Progress", icon: ChartLineUp },
      { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
    ],
  },
];

/** The sidebar for a track, shared sections included only if it opts in. */
export function navSectionsFor(track: Track): NavSection[] {
  return track.sharedNav
    ? [...track.sections, ...SHARED_SECTIONS]
    : track.sections;
}

const TRACK_PREFIX: Array<[TrackId, string]> = [["general", "/general"]];

/**
 * Which track a path belongs to. Genuinely shared paths (/progress,
 * /leaderboard, /profile) fall through to IELTS, which is right while it is
 * the only track that shows them.
 *
 * One prefix left, now that `/kasb` and `/admission` fall through to the main
 * rail like every other path. Longest-prefix matching is not needed and would
 * hide a collision rather than fix it: no track's prefix is inside another's.
 * Keep it that way — /general is the English namespace.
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
