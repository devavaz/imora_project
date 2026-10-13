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
  Article,
  ChatTeardropText,
  CalendarCheck,
  GraduationCap,
  Buildings,
  Bank,
  Handshake,
  ListChecks,
  Compass,
  Headphones,
  MicrophoneStage,
  ChartLineUp,
  Trophy,
  Megaphone,
  Path,
  Signpost,
  MapTrifold,
  Barbell,
  RocketLaunch,
  PencilSimpleLine,
  NotePencil,
  Brain,
  Briefcase,
  type Icon as PhIcon,
} from "@phosphor-icons/react";

type TrackId = "ielts" | "general";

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
 * Three rows use it: Drills, which has to grow a child per skill; Lessons,
 * which has to grow a child per subject; and Future, which had five. It is not
 * a general nesting mechanism. **Only the long tail groups** —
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
type Track = {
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
 * the same thing. They are not: Career answers *what work* (a field, a job,
 * what it pays, whether AI eats it) and Study Abroad answers *what you study
 * and where* — a different act on a different clock: a subject, a country, a
 * package, tuition, a language gate. A reader who has not chosen a field is
 * not shopping for a visa, and one already holding an offer is done with the
 * job map.
 *
 * Headers are affordable in a 280px panel in a way they are not in a 200px
 * rail — that width is the reason `NavGroup.panel` is `NavSection[]` at all.
 * Neither may be "Future": the row that opened the panel already says it, and
 * `NavFlyout` suppresses a lone panel header for the same reason. Nor is the
 * second one "Admission" — a section headed with the same word as its only row
 * is the duplication `NavSection.header` warns about, and "Study Abroad" names
 * what the section grows into.
 *
 * **Majors are filed under Study Abroad, not Career.** They were in Career
 * once, on the reasoning that both quizzes ask a reader who they are. But a
 * major is not a job: it is the thing you apply to, it is what a package is
 * bought to get into, and `Major.isced` is literally the join key onto the
 * university corpus that Universities lists — so Majors Map's own panel is
 * already answering "which universities teach this". Filed beside Job Map it
 * described a career decision it does not make; filed here it is the first
 * step of the section it feeds.
 *
 * Each section leads with its quiz, and the quiz is the row for the reader who
 * cannot use the map yet. Job Map is fifty-five fields and Majors Map is a
 * comparable grid, which is the right shape for somebody who already knows
 * their field and the wrong one for the majority who do not — for them the
 * grid *is* the question. The career quiz used to be a card above that grid,
 * which meant the answer was only ever found by someone who had already walked
 * into the question.
 *
 * `/job/test`'s match has to be checked before Job Map's, and Job Map's has to
 * exclude it: `/job/test` starts with `/job`, so a bare prefix test lights
 * both rows at once.
 *
 * Study Abroad carries all three of the admission hub's panes, not one row onto
 * a tab strip. The strip was the whole of that surface's navigation and it is
 * invisible from the rail, so a reader standing on the Job Map had no way to
 * see that a consultant call or a university browser existed — the section read
 * as one page. Rows are what a sidebar is for. That cost 1-on-1 Strategy its
 * `useState` and bought it `/admission/strategy`: a rail row cannot select
 * somebody else's local state, so every pane needed a URL. Universities was a
 * Coming Soon shell when these rows were written and carried a `soon` mark; it
 * ships a researched, cited, indexable list now, and the mark is gone with it.
 *
 * The hub's tab strip is **mobile-only** (`min-[901px]:hidden`) as of the same
 * reasoning taken one step further. These three rows *are* this section's
 * navigation wherever the rail exists, so the strip under the page title was
 * printing them a second time with the current page lit in both. Below 901px
 * there is no rail at all and the strip is the only door to Strategy and
 * Universities, since the bottom bar's one Future slot lands on the Job Map —
 * so the two are exactly complementary by breakpoint. See
 * `app/admission/admission-tabs.tsx`.
 *
 * **One NEW per section, on the row that opens it.** Five of the seven rows
 * carried the mark, which is the failure the Strategy row below was already
 * annotated against: a mark on every row in a section marks none of them, and
 * a panel that is mostly NEW is a panel with no way left to say it about the
 * next thing. The mark still rolls up onto the collapsed rail row through
 * `groupBadge`, so nothing new hides behind a closed panel.
 *
 * **No glyph appears twice in one panel.** Majors Quiz and Universities were
 * both `GraduationCap` — tolerable while a section separated them, and not
 * once they share one. Universities takes `Bank`, which is the columned
 * facade an institution is drawn as; the cap belongs to the row about a course
 * of study.
 */
const FUTURE_GROUP: NavGroup = {
  label: "Future",
  icon: RocketLaunch,
  panel: [
    {
      header: "Career",
      items: [
        {
          href: "/job/test",
          label: "Career Quiz",
          icon: Compass,
          badge: "new",
          match: (p) => p.startsWith("/job/test"),
        },
        /* No badge, and not an oversight — see the note on the section above.
           The row directly overhead already marks Career NEW. */
        {
          href: "/job",
          label: "Job Map",
          icon: Signpost,
          match: (p) => p.startsWith("/job") && !p.startsWith("/job/test"),
        },
      ],
    },
    {
      header: "Study Abroad",
      items: [
        {
          href: "/majors/test",
          label: "Majors Quiz",
          icon: GraduationCap,
          badge: "new",
          match: (p) => p.startsWith("/majors/test"),
        },
        {
          href: "/majors",
          label: "Majors Map",
          icon: MapTrifold,
          // The same trap the header describes for `/job`: `/majors/test`
          // starts with `/majors`, so a bare prefix would light both rows.
          match: (p) => p.startsWith("/majors") && !p.startsWith("/majors/test"),
        },
        /* Packages is the hub itself, so its match has to *subtract* its
           siblings: `/admission/strategy` and `/admission/universities` both
           start with `/admission`, and a bare prefix test would light all three
           rows at once — the same trap Job Map's match steps around above.
           Lesson routes (`/admission/packages/…`) belong to this row. */
        {
          href: "/admission",
          label: "Packages",
          icon: Buildings,
          match: (p) =>
            p.startsWith("/admission") &&
            !p.startsWith("/admission/strategy") &&
            !p.startsWith("/admission/universities") &&
            !p.startsWith("/admission/applications"),
        },
        {
          href: "/admission/strategy",
          label: "1-on-1 Strategy",
          icon: Handshake,
          match: (p) => p.startsWith("/admission/strategy"),
        },
        /* The `soon` mark is gone: the route is a researched list of cited
           universities now, not the Coming Soon shell it was when the row was
           written. A stale "soon" is worse than no badge — it tells a reader
           that the one finished thing in the section is the unfinished one. */
        {
          href: "/admission/universities",
          label: "Universities",
          icon: Bank,
          match: (p) => p.startsWith("/admission/universities"),
        },
        {
          href: "/admission/applications",
          label: "My Applications",
          icon: ListChecks,
          match: (p) => p.startsWith("/admission/applications"),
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
      /* Drills was the first group in this rail and the trial of the pattern
         rather than a rollout of it. Lessons is the second, taken on the same
         test — see its own note under Learn. Progress stays flat.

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
                    !p.startsWith("/drills/writing")),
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
            ],
          },
        ],
      },
      /* Mock Tests is a group on the user's call: Mini Tests had a flat row of
         its own under this one, and two rows for two lengths of the same act —
         sitting a marked paper — was a row more than the rail could spare. The
         panel holds both; the pages behind them are unchanged. */
      {
        label: "Mock Tests",
        icon: Exam,
        panel: [
          {
            header: "Mock Tests",
            items: [
              {
                href: "/tests",
                label: "Mock Tests",
                icon: Exam,
                match: (p) => p.startsWith("/tests"),
              },
              {
                href: "/mini-tests",
                label: "Mini Tests",
                icon: Article,
                match: (p) => p.startsWith("/mini-tests"),
              },
            ],
          },
        ],
      },
    ],
  },
  {
    header: "Learn",
    items: [
      {
        href: "/roadmap",
        label: "Challenge",
        icon: Path,
        match: (p) => p.startsWith("/roadmap"),
      },
      /* Lessons is the second group in this rail, taken for the same reason
         Drills was the first: it is a row that has to grow.

         The shelf behind it stopped being one subject a while ago — Mindset is
         four courses and 77 lessons of study habits, a university software
         class is being written beside it, and Career & Majors is the track
         this product's own positioning promises (Prepare / **Choose** / Get in
         / Work) and has never taught. One flat row pointing at a grid of ~19
         covers said "Lessons" and meant "IELTS", so everything that was not
         IELTS arrived unannounced in the same wall of books.

         The panel names the categories and nothing below them — the same rule
         as the Drills panel's refusal to list 27 question types: a nav menu can
         only print names, and the counts and cover art that make one course
         choosable over another belong to the shelf a row opens.

         There is no "All Lessons" row and no hub behind one. A page whose
         content was four cards linking to the same four rooms this panel
         already names is a stop on the way to the shelf, and the rows below
         are on screen from everywhere in the app rather than only from it.

         Career & Majors links to its own curriculum shelf. The first course
         now lives there, so the former `soon` badge is gone.

         Software is deliberately absent. It is an `internal` curriculum
         section — the public /api/curriculum reads a Neon document that does
         not contain it — so a rail row for it would 404 for every reader who
         is not an admin. It reaches an admin through the hub, which draws the
         categories it was actually served. */
      {
        label: "Lessons",
        icon: GraduationCap,
        panel: [
          {
            header: "Lessons",
            items: [
              {
                /* First in the panel on the user's call: it is the newest room and
                   the one a reader opening Lessons is most often after.

                   The Varaq Writing book: fifteen animated, narrated lessons
                   pulled unchanged from the sibling `varaq` repo
                   (scripts/varaq/pull.mjs). Its own room, not a shelf inside
                   IELTS Lessons, because it is a different kind of thing —
                   a lesson player, not a course of MDX pages. The row opens
                   an imora shelf that stands the book's two units up as two
                   covers (`/courses/writing-lessons`); the book itself stays
                   mounted at its own slug so its relative links keep working,
                   and the row stays lit inside it. */
                href: "/courses/writing-lessons",
                label: "Writing Lessons",
                icon: NotePencil,
                match: (p) =>
                  p.startsWith("/courses/writing-lessons") || p.startsWith("/courses/ielts-writing"),
              },
              {
                href: "/courses/ielts",
                label: "IELTS Lessons",
                icon: GraduationCap,
                /* Everything under /courses that is not another category's
                   shelf — including a lesson three segments deep, which is
                   where a reader actually spends the time, and the two URLs
                   that redirect here (`/courses`, `/courses/all`). */
                match: (p) =>
                  p.startsWith("/courses") &&
                  !p.startsWith("/courses/ielts-writing") &&
                  !p.startsWith("/courses/writing-lessons") &&
                  !p.startsWith("/courses/mindset") &&
                  !p.startsWith("/courses/career") &&
                  !p.startsWith("/courses/software"),
              },
              {
                href: "/courses/mindset",
                label: "Mindset",
                icon: Brain,
                match: (p) => p.startsWith("/courses/mindset"),
              },
              {
                href: "/courses/career",
                label: "Career & Majors",
                icon: Briefcase,
                match: (p) => p.startsWith("/courses/career"),
              },
            ],
          },
        ],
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
 * English was meant to be its own product, with routes under /general/*.
 * Its one live room, The Road, was retired for the Roadmap, so the rail's one
 * destination is the Roadmap until the track has a live room of its own. The
 * other /general/* pages still exist by URL; they are not destinations here.
 */
const GENERAL_SECTIONS: NavSection[] = [
  {
    items: [
      {
        href: "/roadmap",
        label: "Challenge",
        icon: Path,
        match: (p) => p.startsWith("/roadmap"),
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
         row that carries these seven surfaces at ≥901px does not exist here,
         and `/job` and `/admission` used to be reached through a bottom bar
         of their own that a track switch swapped in — a bar this rail no
         longer has any way to summon.

         One slot for all seven surfaces, and it lands on the Job Map rather
         than the quiz: a slot should open the landscape, not start the reader
         on a quiz they may already have taken, and the quiz is one card up
         from where they land. Majors and Admission are matched here too so the
         slot stays lit while a reader is inside either — `/majors` was left
         out when those rows joined the panel, which put a reader on the majors
         map with no bottom slot lit at all — and `/admission`'s own tab strip
         — which renders at this width and no wider — is what carries them on
         to Strategy and Universities.

         Six slots is the ceiling. Measured in Geist on a 430px bar with gap-1
         and px-2: a cell is 68.3px and holds 52.3px of 10px/700 text, and the
         longest of the six labels is "Profile" at 32.4px. A seventh slot cuts
         the cell to 54.3px — 38.3px of text — and starts truncating. */
      {
        href: "/job",
        label: "Future",
        icon: RocketLaunch,
        match: (p) =>
          p.startsWith("/job") ||
          p.startsWith("/majors") ||
          p.startsWith("/admission"),
      },
    ],
  },
  {
    /* Reached by URL and nothing else. It was already withdrawn from the
       switcher while the track is thin, and there is no switcher now — so what
       this entry buys is that the `/general/*` room pages still render their
       own rail and bottom bar for a reader who has one of those URLs. */
    id: "general",
    sections: GENERAL_SECTIONS,
    sharedNav: false,
    mobileItems: [
      {
        href: "/roadmap",
        label: "Challenge",
        icon: Path,
        match: (p) => p.startsWith("/roadmap"),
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
const SHARED_SECTIONS: NavSection[] = [
  {
    header: "Progress",
    items: [
      { href: "/progress", label: "My Progress", icon: ChartLineUp },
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
 * One prefix left, now that `/job` and `/admission` fall through to the main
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
