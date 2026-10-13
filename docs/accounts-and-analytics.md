# Accounts, Pro, XP and analytics

The product funnel, AI grading limits, invites, freemium gates, auth, session recording and lesson XP.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## Analytics — the product funnel

`src/lib/analytics/` answers one question: of the people who sign up, how many
reach the paywall and how many pay. Before it, the app shipped GA pageviews and
**not one custom event**, so none of that was knowable.

Three files. `events.ts` is the whole vocabulary (pure, no imports — read by
both halves and by tests) plus `sanitizeProps`, which strips essay text,
transcripts, prompts and emails on the way out; `client.ts` is the browser
half; `server.ts` is a `fetch` to PostHog's `/i/v0/e/` with no SDK, because
these routes run on functions that can be frozen the moment a response
returns and a batching client's queue would go with the instance.

**A declared event is not a sent event, and `wired.test.ts` is what says so.**
Three names sat in the union and were fired from nowhere — `exam_started`,
`drill_completed` and `onboarding_completed` — which is the failure this
taxonomy invites, because writing the name feels like most of the work. The
result was not a missing dashboard but a *plausible* one: the funnel rendered,
the surviving steps had numbers, and the two activation steps in the middle
read as zero, indistinguishable from a product nobody was using. The test
parses the union out of the source text (a type is erased at runtime) and fails
on any name the rest of `src` never mentions. Where each now fires:

- `drill_completed` — `POST /api/drills/submit`, server-side beside the score,
  for the reason `exam_submitted` is: the key never reached the client, so the
  event cannot be fabricated. It is the activation step that matters, because
  `exam_submitted` needs a full 40-question paper and most readers never sit one.
- `exam_started` — `useExamStarted` (`src/components/exam/exam-started.ts`) in
  all three exam shells, once per mount. Client-side on purpose: starting is
  not a claim worth forging and there is no request to hang it on, so the pair
  is an *upper* bound on abandonment, which is the safe direction to be wrong in.
- `onboarding_completed` — both exits of `OnboardingModal`, separated by
  `exit: "finish" | "skip"`. Skip writes a profile and lands the reader in the
  app exactly as Finish does, so counting only Finish would print a drop-off
  that is not one.

Four rules, each of which has a way of being quietly broken:

- **Autocapture and `capture_pageview` are OFF.** A named taxonomy is what
  makes a funnel readable, and it is also what keeps volume inside PostHog's
  free 1M events/month — autocapture on a study app fires a DOM event per
  answered question. Pageviews are sent by `PostHogProvider` on `pathname`
  change instead; posthog-js hangs its own on history events the App Router
  does not reliably emit.
- **Money and reward events are captured server-side.** A `payment_confirmed`
  the browser sends is one anybody can send.
- **`identify()` uses the same uid the server sends as `distinct_id`** — the
  Firebase/Telegram uid. Without that agreement a payment lands on a different
  person from the checkout that produced it.
- **The SDK is lazy, the queue is not.** posthog-js is imported on the first
  idle callback; events fired before it lands are held and flushed in order.
  `track()` is safe to call anywhere, signed in or out, configured or not.

Session replay is **off** unless `NEXT_PUBLIC_POSTHOG_RECORD=1` (it is the
expensive quota: 5k recordings against 1M events), and inputs and text are
masked either way — a reader's Task 2 essay must never appear in a replay.
Blank `NEXT_PUBLIC_POSTHOG_KEY` disables everything, both halves, silently.

`PostHogProvider` sits **inside `AuthProvider`** in the root layout, and reads
the query string through `window.location.search` rather than
`useSearchParams()` — that hook would opt every route beneath it out of static
rendering.

**`onProActivated` in `src/lib/payments.ts` is the one place a Pro activation
settles up**: teacher-referral conversion, the inviter's reward days, and the
`payment_confirmed` event. Four paths reach it — the LemonSqueezy webhook,
`activateSubscription` (Telegram `/pro`), and get9admin's two console routes
via `POST /api/admin/pro-activated` (shared bearer secret, same one
`/api/admin/invalidate-content` takes). **Manual UzCard transfers activated
from get9admin are the majority of real payments**, so that hop is not
optional: without it the funnel shows almost no conversions and every invite
reward goes unpaid. A comped or lifetime grant carries `source: "admin"`,
which is what keeps it out of revenue *and* out of the invite economy.

## AI grading is Pro-only

`gradeTierLimit(false)` is **0**. Free accounts get no AI writing or speaking
grades at all; Pro gets **50 writing and 50 speaking per month**
(`GRADE_PRO_MONTHLY`). Pro used to be 6 per module per day — up to ~180 a
month each, a cap that bounded nothing a real candidate does while leaving the
Gemini bill open-ended. Months turn over at midnight on the 1st, **Tashkent**
time (fixed UTC+5), not UTC. The gate covers cached
grades too: a cached band costs nothing and is not counted, but a free account
still gets the paywall rather than somebody else's grade for a pasted essay.
`GRADE_MOCK` is ignored when `VERCEL_ENV=production`.

Free was 50 per module per *month*, which no real candidate ever exhausted — a
student writes 8–15 essays a month — so the paywall never arrived and the
Gemini spend bought no conversion. The monthly machinery is kept rather than
deleted: `GRADE_FREE_MONTHLY` re-opens an allowance without a deploy (a promo,
a campaign) and the existing `writingMonth`/`speakingMonth` counters stay
readable. In production it also needs `GRADE_FREE_UNTIL` (the promo's last
day) and switches itself off after that date: `.env.local` carries
`GRADE_FREE_MONTHLY=100` for local testing, and without the date guard an env
file imported from the wrong source would hand every free account 100 grades a
month without anyone noticing.

`reserveGradeQuota` distinguishes the two zeros. A free account is an **upsell**
and the response carries `proOnly: true`, which `useGrade`, the writing exam
and `GradePanel` read to render `ProPaywall` instead of an amber "couldn't
grade this" card that reads as a bug and teaches the reader to retry. A *Pro*
account at zero is a misconfigured `GRADE_PRO_MONTHLY` — an outage, not an offer.
The HTTP status stays 429 and `code` stays `GRADE_LIMIT` on purpose: clients
route that pair to the Pro screen, and changing either would break the upsell
on every build already shipped.

## Shared results (`/s/<token>`)

A learner who finishes a scored paper can publish it as a card: `/s/<token>`,
with an `opengraph-image` so a chat app draws the band rather than a bare
link. It is the distribution half of the invite economy — the card's call to
action carries the sharer's own `?invite=` code, so a result posted in a group
chat is worth `INVITE_TRIAL_DAYS` to whoever taps it and `INVITE_REWARD_DAYS`
to the sharer if they buy.

**Nothing on the card comes from the browser.** The request names a session
(`module:source:activityType`, the key `/api/exams/submit` minted) and nothing
else; every figure is read back out of `profiles/{uid}/aggregates/recent`, the
materialised view `writePracticeSession` writes inside the transaction that
scored the paper. A key for a paper this account never sat matches nothing and
mints nothing. This is `grade-band-receipt.ts`'s argument in a second place: a
band is not dangerous, a band that *travelled through the browser* is — and a
card is social proof, which is worth nothing the moment a `curl` can mint one.

Five things that are decisions rather than details:

- **The name is opt-in, and resolved on the server.** A name in the request
  body would publish a card under somebody else's. The share sheet shows the
  link and the toggle before anything leaves, because a one-press "Share" that
  posts a named card straight into the OS sheet is a privacy decision made for
  somebody. Flipping the toggle *re-mints* — the old URL is revoked — so a link
  already sent can never silently acquire a name.
- **The invite code is frozen into the card.** Resolving it on read would put
  a second document read on a page whose whole job is to open fast for a
  stranger, and would let the call to action change under a reader who already
  has the link.
- **A restricted sitting leads with the fraction.** The score report prints an
  em dash where a band would go, correctly — one passage cannot produce a band.
  A *card* that does is a broken image in a group chat, so `shareCardCopy`
  promotes `34/40` to the hero instead.
- **`noindex`.** These pages carry a first name and a score at a public URL.
  That is fine as a link somebody chose to send and not fine as a search
  result their classmates can find. Link-preview crawlers ignore robots rules,
  so the card still draws.
- **A dead link is still a landing page.** A revoked token renders a plain
  "no longer shared" state with the same button, not the app's generic 404 —
  the visitor came from a friend's message, and spending that arrival on a
  page with quick-links to Drills is spending it on nothing. (Every
  `force-dynamic` page here answers 200 from `notFound()` anyway — `/job` and
  `/vocabulary` both do — because the status commits before the streamed
  render reaches the throw. Only statically generated routes really 404.)

**Signing the card off:** `/pricing/share-preview` draws every variant as the
real PNG — it calls `shareCardElement` through its own image route, so the page
cannot drift from what ships, and the variants are a fixed list rather than
query parameters (a `?name=&band=` version would be a public tool for drawing
any claim you like onto Imora letterhead, which is the thing this whole design
prevents). It lives under `/pricing` so `isPublicPath` lets it through without
a session, like the other `*-preview` pages, and is meant to be deleted once
the design is settled.

The funnel is three events, and the gaps between them are the question a
share feature exists to answer: `result_shared` (server-side, on mint),
`result_share_viewed` and `result_share_cta` (both client-side, because the
subject is a *stranger* — what the funnel needs is the anonymous
`distinct_id` posthog-js already holds, so signing up two taps later stitches
to the same person; a server event keyed on the card's owner would count the
sharer every time somebody opened their link). The card's own `views` counter
is written server-side and deliberately does not come from analytics: it is
shown back to the sharer, and an ad blocker must not make their card look
unread.

## Student invites

`src/lib/invites/` — a second, separate referral system beside the teacher one
in `src/lib/referrals/`. A teacher code buys the student a **discount** and
pays the teacher **cash**; an invite code buys both sides **Pro time** and pays
nobody. Different collections, so one account can carry both without either
knowing the other exists.

The deal (`config.ts`, pure): the friend gets **7 days of Pro on arrival**, the
inviter gets **30 days when that friend buys**. Asymmetric on purpose —
rewarding both at signup is what every referral farm exploits, and a Telegram
account costs nothing here, so a signup-for-signup trade would print free Pro.
A purchase cannot be faked by the person collecting. `INVITE_TRIAL_CAP` (20)
bounds the Gemini bill one link can run up.

- **Codes are random, not derived from the uid** (`codes.ts`): a derived code
  cannot be rotated and leaks the id it came from. The alphabet drops `0 O 1 I
  L`, because a code is read aloud in a voice note and typed back by someone
  who has never seen it written. `normalizeInviteCode` **unwraps a pasted share
  link first** — stripping non-alphabet characters up front turns
  `https://imora.uz/?invite=ABC234` into `HTTPSI`, a valid-looking code
  belonging to nobody.
- **`invites/{invitedUid}` is keyed by the invited account**, like
  `referrals/{studentUid}`, so "already invited by someone else" is a document
  check inside the claim transaction rather than a query racing itself.
- **Pro time is granted by `src/lib/pro/grant-days.ts`, never by
  `activateSubscription`** — that would stamp `proPlan` with a catalog id and
  the account would read as a paying customer in the revenue tools. `grantProDays`
  extends from `max(now, existing expiry)` (so rewarding someone who already
  bought 6 months adds to it), only claims the `proPlan` slot when nothing
  active is in it (overwriting a paid plan id would make the account read as a
  grant in the revenue tools), and leaves lifetime accounts
  alone entirely — writing them an expiry would take Pro *away*.
  `grant-days.test.ts` pins all four.
- `INVITE_TRIAL_PLAN` / `INVITE_REWARD_PLAN` must never be a catalog plan id,
  `""` or `"lifetime"`: the revenue tools and `gradeTierOf` read `proPlan` to
  tell a grant from a purchase. `config.test.ts` asserts it. (Since 2026-09-30
  the Admission Center is every Pro account's, so it no longer depends on the
  label.)
- `InviteCapture` (root layout, inside `AuthProvider`) parks `?invite=` in
  **sessionStorage** and redeems it after sign-in — the link lands on a
  signed-out visitor almost every time. sessionStorage, not localStorage: an
  unredeemed code should not follow someone for weeks and fire on a visit they
  have forgotten the reason for.

Surfaces: `/invite` (share screen), a card on `/profile`, and a row in
`MoreMenu`. Routes are `GET /api/invites/me` and `POST /api/invites/claim`.

## Freemium / Pro access

Access rules live in `src/lib/pro/access.ts` (pure, no I/O). Server-side enforcement is in `src/lib/pro/server.ts`.

- **Free**: 1 full test pack per catalog category (Cambridge / ZIM / Real-Exam / Gold / 101), 1 drill per question-type, 1 vocab card, 1 course per skill.
- **Writing drills: one free topic, the drill reels' rule.** The Speaking room (formerly the Examiner room at `/examiner-room`) is now the daily Challenge's Speaking step, so it is Pro with the rest of the Challenge; the old URL redirects there. Each writing question type's first topic is free, and so is the first marked sample of each type (`src/lib/pro/writing.ts`). Locked topics appear in the reel with a Pro badge (`AccessBadge`) and open pricing when picked. The type page decides Pro on the server and passes `freeWritingContent(content)` to a free reader, so a locked topic arrives with its title but without its chart or questions.
- **Pro only, no free sample**: the Roadmap and the universities list. `canUseProFeature()` (`src/lib/pro/session.ts`) decides on the server; a free reader gets `ProPreviewLock` — a blurred, inert preview under the paywall. The preview is cut down on purpose (no roadmap units, six university rows) because whatever it renders reaches the browser. Development always allows, as the test-pack gate does. `/admission/universities` is the exception to "decides on the server": the page is static (ISR, hourly) and carries only the six preview rows; `UniversitiesGate` fetches the full list from `GET /api/admission/universities`, which runs `canUseProFeature()` and answers a free reader 403 with no rows. The list ships without citations (`toListRow`); the dialog fetches one row's with `?id=`.
- **Pro**: full library. `isProActive(profile)` checks `isPro === true` and `proExpiresAt` (missing expiry = lifetime). Plans are in `src/lib/plans.ts`: `PLANS` is what is on sale — 1 month (59 000), 3 months (149 000), 6 months (249 000) and 1 year (`12month`, 449 000, 365 days) — and every length is the same product, the Admission Center and consultant call included. `LEGACY_PLANS` (empty today) is where a length goes when it comes off sale: `isPlanId` is sale-only and gates `create-order`, while `isKnownPlanId` / `planInfo` also resolve legacy ids, so the webhook still activates an order created before the change and profiles keep a readable label. Card checkout needs one LemonSqueezy variant per plan — `LS_VARIANT_1MONTH`, `LS_VARIANT_3MONTH`, `LS_VARIANT_6MONTH`, `LS_VARIANT_12MONTH` — with no cross-plan fallback, so an unset `LS_VARIANT_12MONTH` fails the 1-year checkout with a 503 instead of charging another plan's price. The webhook checks the variant stored on the order, not a variant→plan map. The "from" figures on the profile, paywall, partners page and pricing metadata come from `LOWEST_PLAN_AMOUNT` / `LOWEST_MONTHLY_AMOUNT`, never typed.
- Pro is enforced **server-side** on exam pages, audio API, and `/api/exams/submit`. Client-side `ProPaywall` and `ProExamGate` components are secondary UI only.
- `node scripts/admin/set-admin.mjs <email-or-uid>` grants the `admin` custom claim for full access + admin panel.

## Asset delivery

`src/data/cambridge/assets.ts` → `resolveCambridgeAsset(path)` resolves all Cambridge media:
- **Audio (`.mp3`)**: always routed through `/api/cambridge-audio` (session-gated, Pro-gated). Chrome/Edge get a presigned R2 redirect; Safari/iOS get a proxied stream with Range support. Never ship MP3s under `public/` in production — `.vercelignore` excludes them.
- **Images**: served from Cloudflare R2 public domain (`NEXT_PUBLIC_R2_PUBLIC_URL`) when set; falls back to `/public` in dev.

Admin image overrides (per-slot URL replacements) live in Firestore (`cambridge_assets`) and are applied at query time via `src/data/cambridge/asset-slots.ts`.

## Authentication

Firebase Auth on the client (`src/lib/firebase/client.ts`). `AuthContext` (`src/context/AuthContext.tsx`) listens to `onIdTokenChanged`, POSTs the ID token to `/api/auth/session` to set an HttpOnly `__session` cookie, and stamps `localStorage` to avoid re-hitting Firestore on every token refresh. Server components use `getUser()` from `src/lib/auth-server.ts` — pass `{ checkRevoked: true }` only on sensitive routes (payments, admin) to avoid double-latency on routine reads.

Telegram login is supported alongside Firebase. Telegram messages are sent via bot (`src/lib/telegram-server.ts`, reads `TELEGRAM_BOT_TOKEN`). Daily reminders are dispatched by the `/api/telegram/daily` cron endpoint (GET or POST) secured with `Authorization: Bearer <CRON_SECRET>` — run it **hourly** (each user is gated to their local `telegramReminderHour`, default 08:00; idempotent per local day via `telegramLastSentDate`). We schedule it from **cron-job.org** (there are no `vercel.json` crons). `/api/telegram/reminders` is the *user-facing* link/settings endpoint (session-auth), **not** the cron.

### Telegram Mini App sign-in and the Bearer session

The Mini App (a separate project, `imora-tg`) forwards `/api/*` to this
deployment, so it calls the same routes the website does. What it cannot do is
use the cookie: Telegram Web and Desktop show a Mini App inside a cross-site
iframe, where `__session` (`SameSite=Lax`) is neither stored nor sent. So it
carries the session itself.

- **`POST /api/auth/telegram/miniapp`** takes `{ initData }` — the string
  Telegram signs with the bot token when it opens the app — and answers
  `{ token, expiresAt, user: { uid, name, photoUrl } }`. `token` is a Firebase
  session cookie *value* with the same five-day life as the cookie;
  `expiresAt` is ms epoch. No cookie is set. 400 for a missing or oversized
  body, 401 for a bad signature or an `auth_date` older than 24 hours, 500
  otherwise (including `TELEGRAM_BOT_TOKEN` unset — it fails closed).
- **Validation is `src/lib/telegram/init-data.ts`**, pure and unit-tested:
  HMAC-SHA256 over the sorted `key=value` pairs, keyed on
  `HMAC("WebAppData", bot_token)`, compared in constant time.
- **The session is cut on the server** (`src/lib/telegram/miniapp-session.ts`):
  custom token → Google's `accounts:signInWithCustomToken` with the web API key
  → `createSessionCookie`. If that key ever gets an HTTP-referrer restriction
  in Google Cloud, this server-side call is refused and every Mini App sign-in
  becomes a 500 whose log line names `API_KEY_HTTP_REFERRER_BLOCKED`.
- **`getUser()` accepts `Authorization: Bearer <token>`** when there is no
  valid `__session` cookie, verified by the same `verifySessionCookie`. Every
  route that authenticates through `getUser()` therefore works for the Mini
  App unchanged. A browser never attaches that header on its own, so the
  header path adds no CSRF exposure.
- **Which account.** `telegram:<id>` — the uid the 6-digit code and one-tap
  flows mint — unless this Telegram user has *confirmed* a link to another
  account, in which case that one. This is what lets a student who signed up
  on the web with Google or email open the same account in the Mini App. The
  linked account is looked up in Firebase Auth on every sign-in: deleted or
  disabled falls back to `telegram:<id>`. Its display name and photo are left
  alone, and the response's `user` describes the account actually signed in.
- **What "confirmed" means — both sides prove their half.** The profile's
  "Link Telegram" button mints a `telegramLinks/<token>` and opens
  `t.me/<bot>?start=link_<token>`. The bot no longer binds on that tap. It
  replies with a message naming the account (display name and a masked email,
  `a•••@gmail.com`) and two buttons; **Confirm** (`link_ok:<token>`), pressed
  by the same Telegram user the prompt was shown to, in their private chat
  (`src/lib/telegram/link-token.ts`), binds the chat for reminders and marks
  the row `pendingAt` — it proves who owns the Telegram, not who owns the
  account, because a leaked link URL puts a stranger on that button. The
  profile card then shows who confirmed, and the owner's **Approve**
  (`POST /api/telegram/reminders/confirm`, a signed-in session,
  `approvePendingLink`) is the only writer of `confirmedAt` on
  `telegramChats/<chatId>`. `findConfirmedUidByChat` — the only lookup
  sign-in uses — returns a uid only for a row with that stamp whose profile
  still names the chat. A bare tap proved that somebody minted a link and
  somebody tapped it, not that they were one person; a bot Confirm alone
  proved one half — before the web Approve existed, whoever opened a leaked
  link first and pressed Confirm walked away with a Mini App session for the
  whole account.
- **Rows without the stamp are never trusted for sign-in** — bindings made
  before the Confirm step, and anything another project writes into
  `telegramChats`. They keep working for reminders, `/today` and `/stop`
  through `findUidByChat`, which is unchanged. A student linked before this
  change opens `telegram:<id>` in the Mini App until they unlink and link
  again.
- **What ends it.** "Unlink Telegram" on the profile (deletes the row and
  clears the profile's chat id; either write alone is enough), deleting the
  account, and any later bind of the same chat (the row is replaced whole, so
  an unconfirmed re-bind drops the stamp). Both unlink paths also revoke the
  uid's Firebase sessions, and the Bearer path in `auth-server.ts` checks
  revocation on every request, so the Mini App session already in a stranger's
  hands dies with the link instead of living out its days. `/stop` only
  pauses reminders and does not unlink.
- **`/unlink` in the bot** detaches the chat from inside Telegram, with no
  sign-in: owning the private chat is the authority to take it off an account
  (`unlinkChat` in `src/lib/telegram/link.ts`). That matters for the one
  person the web's Unlink cannot help — someone who confirmed a link to an
  account that is not theirs. It deletes the row and clears the Telegram
  fields on every profile still naming that chat, and only those; an account
  that has since linked another Telegram is untouched. Ignored in groups,
  idempotent. The command menu is not set in code (no `setMyCommands`), so
  `/unlink` has to be added in BotFather to appear in it.
- **Two rate limits.** A loose per-address one before validation (in-process),
  and the one that matters after it: 10/min per Telegram id, shared across
  instances. The second does not depend on the caller's IP, which the Mini
  App's rewrite may hide.

## Session recording

After any exam or drill submission, call `recordPracticeSession()` from `src/lib/activity/record.ts` (client-side). This hits `POST /api/sessions`, which writes `practice_sessions` (plus `profiles/{uid}/aggregates/*`) through the Neon document store, awards XP, and updates streaks. Full reading/listening exams use `POST /api/exams/submit` instead (server-scored, higher XP rate). Always pass `module`, `correct`, `total`, and `source`.

XP policy is in `src/lib/session-xp.ts`: server-scored exams earn 5 XP/correct
(max 200, so the cap binds at a perfect 40/40 paper), client-reported drills earn
3 XP/correct (max 40) to limit farming, and writing/speaking are paid from the
band rather than a client correct-count. A repeat attempt at the same paper or
drill pays `RETAKE_XP_FACTOR` (25%) — `/api/exams/submit` hands the answer key
back in its own response, so a replay would otherwise out-earn new work.

**The band a writing or speaking session is paid from is not the client's to
assert.** Those two modules ignore `correct_count` entirely and pay from
`band_estimate`, and `/api/sessions` passed that body field straight through —
so `{ module: "writing", band_estimate: 9 }` earned a band-9 award with no
essay behind it, and neither brake caught it because both keys are the caller's
own strings (the 3-minute dedupe is `submit_id`, the retake reduction is
`source` + `activity_type`). The grade routes now leave a receipt
(`src/lib/grade-band-receipt.ts`) and `/api/sessions` clamps the payout to it.
Three things about that are load-bearing: it is a **ceiling, not a
substitution** (a writing band is the client's average of two separate grades,
which the server cannot reconstruct and does not need to — an average is never
above its parts); it is **consumed by submit id, not on read**, so a retried
session write keeps its band and a different one does not; and it clamps
`xp_band`, **not** the recorded `band_estimate`, so a learner whose receipt
expired still sees their band in the attempts feed and simply earns the
participation award. Every grade path issues one, cache hits included — a cache
hit means this reader really did have that answer graded. Levels
are computed from XP in `src/lib/levels.ts`, which is an authored 15-entry
threshold table, **not** a formula: `100 × (level-1)²` is one shape everywhere,
and the product wants a cheap level 2 and an expensive level 15 at once.

## Lesson XP

Practice sessions are one XP path; **finishing a lesson is the other**, and it has exactly one implementation: `awardLessonCompletion()` in `src/lib/lessons/award.ts`. All four lesson surfaces go through it — `/courses`, `/admission/packages/*`, `/grammar` and `/general/grammar` (The Road) — and each pays `XP_PER_LESSON` (25, declared once in `src/lib/curriculum-core.ts`), plus the day's streak, the `dailyActivity` row (lesson count, study seconds, one problem solved) and ranked XP under the leaderboard's own daily cap.

Idempotency is the completion map `profiles/{uid}.courseProgress`, not a client flag: **one key, one payout, forever**. Keys are built in `src/lib/lessons/keys.ts` — course keys keep their bare `<skill>/<course>/<lesson>` shape; the others are namespaced (`admission/…`, `curriculum/…`, `grammar/…`). Write them as a **dotted path** (`courseProgress.<key>`): `set(..., {merge:true})` on this store *replaces* a top-level object instead of deep-merging it (`lib/db/patch.ts`), so the nested form wipes the whole map and re-arms the XP guard for every lesson already paid for. `src/lib/lessons/award.test.ts` locks that down.
