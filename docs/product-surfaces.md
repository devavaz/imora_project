# Planner canvas and product news

Two small surfaces with rules of their own: the Excalidraw scratchpad beside the structured plan, and the changelog the app shows its learners.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## Planner canvas (Excalidraw)

`/planner` has a **Canvas** tab — an embedded Excalidraw scratchpad for outlines
and notes. It is deliberately *beside* the structured plan, not a replacement:
`study_plans` is read by `src/lib/home-data.ts` and `src/lib/telegram/daily.ts`,
and a bag of shapes cannot feed the dashboard or the daily reminder. Scenes live
in their own `planner_canvas` collection so that hot doc stays small.

- `src/components/planner/PlannerCanvas.tsx` — dynamic (`ssr: false`) boundary.
  Excalidraw touches `window` at module scope, and its ~1.8MB chunk must stay
  out of the planner's initial payload (verify: the chunk id must not appear in
  `.next/server/app/planner/**` after a build).
- `src/components/planner/canvas-editor.tsx` — the editor, autosave, `UIOptions`.
- `npm run excalidraw:assets` — re-run after any `@excalidraw/excalidraw` bump.
  Font filenames are content-hashed, so a stale `public/excalidraw` 404s and the
  editor silently falls back to Excalidraw's CDN, which our CSP then blocks.

**`EXCALIDRAW_ASSET_PATH` must be origin-absolute.** Excalidraw normalises a
root-relative value with `new URL(path.replace(/^\/+/, ""), location.href)`, so
`/excalidraw/` resolves to `/planner/excalidraw/` and every font 404s.

Image insertion is off (`tools: { image: false }`) — Excalidraw inlines images as
base64 into the scene, which would blow past the row size cap. Turning it on
means routing uploads to R2 first. The library trigger is hidden in
`globals.css` because it fetches shape packs from `libraries.excalidraw.com`.

## Product news

`/news` is the changelog the app shows its own learners, and `src/data/news.ts` is the publish button: add an entry at the top of `NEWS`, deploy, done. No Firestore collection and no admin screen — news is written by the team, not a user, so a TS file that ships with the build cannot render a half-written draft. `news.test.ts` fails on an out-of-order list, a duplicate id or an off-site link.

Ids are permanent: they anchor a post (`/news#vocabulary-games`) **and** they are the read-state key, so renaming one re-notifies everyone who had already read it. Dates are plain `YYYY-MM-DD` calendar days, parsed and formatted from the string (`src/lib/news.ts`) rather than through `new Date()` — an instant would put the same post on different days for a reader in Tashkent and one in London, and a locale-formatted date would break hydration.

Unread state is device-local (`localStorage: imora.news.seen`, a list of ids) and deliberately does not reconcile with the account: nothing here gates access, so re-reading a post on a second phone costs nothing and a server round trip would buy nothing. Two rules decide the count — a post is unread until its **id** is stored (not until a timestamp passes, which two same-day posts would race), and only posts from the last `UNREAD_WINDOW_DAYS` can be unread at all, so a first-time visitor is not met with the whole archive as a "9+" badge.

Each post also has a permalink at `/news/<id>` (public, in the sitemap, `generateStaticParams` over the whole list) — the address an announcement is shared at, since the feed marks everything read on sight. `detail` is the longer body shown only there; `screens` is a gallery of iPhone frames (`phone-mockup.tsx`). A screen with no `src` draws a skeleton of the app's own layout rather than a grey box — an announcement written ahead of the build is claiming the screen exists, so it should look like it does; dropping a capture in `/public` and naming it in `src/data/news.ts` is the whole swap.

The pure half of the logic (dates, the unread rule) is `src/lib/news-core.ts`, not `news.ts` — the permalink renders on the server, and a `"use client"` module's exports are references there, not callable functions. Same reason the category chip lives in `post-parts.tsx`: Phosphor icons render through a React context and cannot mount in a server component.

`MoreMenu` owns the badge and is the only route to News at every width — the rail's scrolling nav puts it below the fold on a 900px window, and its pinned footer has no slot to spare. Nothing else may render the count, or the same unread state gets drawn twice and drifts.
