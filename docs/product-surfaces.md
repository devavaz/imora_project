# Day planner and product news

Two small surfaces with rules of their own: the day planner, and the changelog the app shows its learners.

> Split out of `CLAUDE.md`. `CLAUDE.md` links here.

## Day planner (the "Today" panel)

The **Today** button in the floating dock (`LauncherDock`, bottom-right on
every page, above Feedback — and the Today button on `/planner`) opens today
as a clock, newest hour at the top, in the same
full-height sheet as the job and major panels. Three things share the rail:

- **Plan tasks** at their `PlanTask.at` time (`HH:mm`, local). "Plan my week"
  sets it from the week's start time, laying each day's tasks end to end with
  a 5-minute break (`buildWeek`). A task with no time waits in "No time yet".
- **Finished practice** from `practice_sessions`, placed by `completed_at` less
  `time_spent_seconds` (`GET /api/planner/today`).
- **Quick add**: hover shows the time under the pointer; a tap there, or the
  "Add a task" bar, opens a form whose card is drawn live on the rail.

Layout is pure and tested in `src/lib/planner/day-timeline.ts`: a short card
is a pill **centred on its start time** (the reference's rule — a card whose
top edge touched the next hour line read as that hour), a long one a span of
its own length, and cards that overlap in time share the lane in columns.

Writes are one task at a time, never a PUT of the whole plan: `PATCH
/api/planner` with `at` retimes a drag, `POST /api/planner` appends a quick
add (`quick-add.ts` validates both sides). Dragging is pointer events, not
HTML5 drag-and-drop, which does not fire on touch.

The Excalidraw canvas and the Kanban board that used to sit beside the week
were removed; the `planner_canvas` collection is still in the account-delete
list because readers' old scenes are still stored.

## Product news

`/news` is the changelog the app shows its own learners, and `src/data/news.ts` is the publish button: add an entry at the top of `NEWS`, deploy, done. No Firestore collection and no admin screen — news is written by the team, not a user, so a TS file that ships with the build cannot render a half-written draft. `news.test.ts` fails on an out-of-order list, a duplicate id or an off-site link.

Ids are permanent: they anchor a post (`/news#vocabulary-games`) **and** they are the read-state key, so renaming one re-notifies everyone who had already read it. Dates are plain `YYYY-MM-DD` calendar days, parsed and formatted from the string (`src/lib/news.ts`) rather than through `new Date()` — an instant would put the same post on different days for a reader in Tashkent and one in London, and a locale-formatted date would break hydration.

Unread state is device-local (`localStorage: imora.news.seen`, a list of ids) and deliberately does not reconcile with the account: nothing here gates access, so re-reading a post on a second phone costs nothing and a server round trip would buy nothing. Two rules decide the count — a post is unread until its **id** is stored (not until a timestamp passes, which two same-day posts would race), and only posts from the last `UNREAD_WINDOW_DAYS` can be unread at all, so a first-time visitor is not met with the whole archive as a "9+" badge.

Each post also has a permalink at `/news/<id>` (public, in the sitemap, `generateStaticParams` over the whole list) — the address an announcement is shared at, since the feed marks everything read on sight. `detail` is the longer body shown only there; `screens` is a gallery of iPhone frames (`phone-mockup.tsx`). A screen with no `src` draws a skeleton of the app's own layout rather than a grey box — an announcement written ahead of the build is claiming the screen exists, so it should look like it does; dropping a capture in `/public` and naming it in `src/data/news.ts` is the whole swap.

The pure half of the logic (dates, the unread rule) is `src/lib/news-core.ts`, not `news.ts` — the permalink renders on the server, and a `"use client"` module's exports are references there, not callable functions. Same reason the category chip lives in `post-parts.tsx`: Phosphor icons render through a React context and cannot mount in a server component.

`MoreMenu` owns the badge and is the only route to News at every width — the rail's scrolling nav puts it below the fold on a 900px window, and its pinned footer has no slot to spare. Nothing else may render the count, or the same unread state gets drawn twice and drifts.
