# Runtime, database and reliability

Where functions run, the five failure modes only real traffic produces, caching, rate limiting, and the product store.

> Split out of `CLAUDE.md`; the text is unchanged. `CLAUDE.md` links here.

## Functions run where the database runs

`vercel.json` pins `regions: ["fra1"]`, and Neon is in `eu-central-1`. **The two
must name the same city.** They were split — Neon in Frankfurt, functions on
Vercel's `iad1` default in Washington — and the cost of that is not one round
trip, it is one *per query*: `writePracticeSession` (`src/lib/session-write.ts`)
was a single transaction holding nine sequential `SELECT … FOR UPDATE` reads and
nine writes — ~19 round trips for a drill submit. Across the Atlantic that is
about two seconds of pure network per submission; in-region it is milliseconds.
It is now five (BEGIN, the profile's create-and-lock, one locking read of every
other row via `Tx.getAll`, one packed write, COMMIT), pinned by
`src/lib/session-write.statements.test.ts`, but the rule stands: every
statement in a transaction is one sequential trip.

Frankfurt rather than somewhere nearer the readers, who are in Uzbekistan,
because the two legs are not the same kind of cost. Browser → function is paid
**once** per request (~70–110ms from Tashkent, which is where Central Asian
transit lands: westward via Kazakhstan/Russia, or the Trans-Caspian route).
Function → database is paid once per statement — **~20×** on a submit before it was packed, still several times now. Co-locating is worth roughly
fifty times more than shaving the user-facing leg, and Frankfurt is the closest
well-connected region Neon offers. Mumbai is nearer on a map and further on the
wire — there is no significant fiber corridor north out of India, so the traffic
routes via Europe or the Gulf anyway.

The lever for the user-facing leg is **fewer round trips**, not a nearer region.
Two seconds of transaction chatter costs every reader on every network, and no
region change can return it.

## Surviving real traffic

Five failure modes that development cannot produce, because they all need
concurrency, a cold Neon compute, or a mobile network. Each was live.

**A `Pool` with no `error` listener takes the whole instance down.** `Pool` is
an EventEmitter, and an EventEmitter that emits `error` with nothing listening
**rethrows** — so one connection Neon drops while it sat idle (autosuspend, a
compute restart, a scale event) becomes an uncaught exception that kills every
other request in flight on that instance. `src/lib/db/client.ts` listens. This
is the single highest-value line in that file and it looks like boilerplate,
which is how it went missing.

**Every wait is bounded, because the unbounded version fails invisibly.**
`connectionTimeoutMillis` unset is *infinite*: with all `DB_POOL_MAX` (3) slots
busy, requests queue silently until the platform kills the invocation, and the
reader gets a blank 504 the app never saw. `statement_timeout` and
`idle_in_transaction_session_timeout` go on with `SET LOCAL` **in the same round
trip as `BEGIN`** — a transaction holding `FOR UPDATE` row locks on a dead
socket blocks every other submit by that learner until something reaps it.

**The pool stays small on purpose.** Connections are per *instance* and the
platform decides how many instances there are: 3 × 200 warm instances is 600
sockets against a Neon compute granting ~112. Raising `DB_POOL_MAX` to "handle
load" is how a busy hour becomes `too_many_connections` for everyone at once.
Small pool, fail-fast acquisition, retry.

**Retry is bounded by what is provably idempotent, and the line is `COMMIT`.**
`withTransaction` retries the whole transaction on a serialization failure,
deadlock or dropped connection — but *only* when the attempt died before
`COMMIT` went on the wire. Past that the outcome is genuinely unknown (the
server may well have committed), so it is wrapped in `NonRetryableDbError` and
surfaced. On the untransacted HTTP path only **reads** retry: that path compiles
`FieldValue.increment` into `jsonb_set(… current + $n …)`, so a blind retry pays
a learner's XP twice. `src/lib/db/client.test.ts` pins all of it.

**Server reliability does not reach the reader.** `recordPracticeSession` is
fire-and-forget by contract, so before `postJsonWithRetry`
(`src/lib/net/retry-post.ts`) one rejected `fetch` on a Tashkent mobile
connection silently discarded a finished session, its XP and — if it was the
day's only practice — the streak. Retries are **opt-in per call site**, gated on
the write being keyed by a stable `submit_id`: `/api/sessions` and
`/api/exams/submit` both are, and both dedupe inside the transaction that
writes. A caller that cannot prove idempotence gets one attempt. 4xx is never
retried, **429 included** — that window is minutes wide, so a retry a second
later cannot succeed and only spends the reader's remaining budget.

**An error nobody can count is an error nobody fixes.** The two halves are
`onRequestError` in `src/instrumentation.ts` (uncaught throws — a server
component, `generateMetadata`, middleware) and `apiError` (everything a route
catches and turns into a 500, which is most of them). Both existed; both logged
a shape only a human reading the stream could use. They now emit **one line of
JSON each, in the same shape**, carrying a `fingerprint` — ids and digits masked
— so one fault recurring across different rows groups into a single countable
thing an alert can fire on, plus the `cause`, which is where `withTransaction`
parks the original driver error.

**That shape is built in one place, `src/lib/log/error-line.ts`, because
"matching" as an intention did not survive.** `apiError` was written with its
own inline object and shipped with no `fingerprint` at all — so the majority
half, 55 call sites across 42 of the 64 routes, was ungroupable while the two
smaller halves were fine, and nothing failed: both sides logged valid JSON, and
the only symptom was a dashboard that saw a fraction of the errors. All three
emitters (`onRequestError`, `unhandledRejection`, `apiError`) call `errorLine`
now, and `error-line.test.ts` pins the fields each must carry.

**Nothing drains these lines yet, and that is the remaining half.** They go to
the platform's runtime log, which has a retention window and no alerting, so
the `fingerprint` is a group key nothing is currently grouping by. Wiring a log
drain (or an error tracker) is an account decision, not a code change — the
shape is already what one wants.

`register()` covers what no request hook can see. It logs `unhandledRejection`
rather than letting Node kill an instance and every request in flight with it,
and it prints one degraded-config line at boot: a missing `UPSTASH_*` pair
leaves rate limits on a per-instance `Map`, which is indistinguishable from
working until there are several instances and every stated limit has quietly
been multiplied by their number.

Both of those live in `src/instrumentation-node.ts`, which `register()` reaches
by `await import()` behind its `NEXT_RUNTIME` check rather than writing them in
`instrumentation.ts` itself. Next compiles that file for every runtime it
builds, and `proxy.ts` puts the Edge runtime in that set — and the Edge compiler
reads what a bundle *contains*, not what a runtime branch lets it reach. A
`process.on` sitting in the file warned on every single compile while nothing on
Edge could ever have run it, which is the kind of permanent warning that teaches
a person to stop reading the ones beside it. The dynamic import is the boundary
the compiler respects.

## Real-user latency, not laptop latency

`navigationTimingProps` (`src/lib/analytics/events.ts`, pure) puts `ttfb_ms`,
`tcp_ms`, `tls_ms`, `dns_ms` and `nav_type` on the **first** `$pageview` of a
document — first only, because there is one navigation entry per document and a
soft navigation would re-send the same numbers, weighting a reader who visits
eight pages eight times against one who visits one. PostHog adds
`$geoip_country_code` server-side, so a per-country breakdown needs nothing
further from the browser.

It exists because the region question cannot be answered from a developer's
machine and looks answerable anyway. Measured from one: Frankfurt 277ms, Tokyo
70ms, Mumbai 166ms — a coherent-looking table that was pure fiction, because the
machine was in Seoul and its route to Frankfurt left via Los Angeles. `ttfb_ms`
from real readers is the only input that should ever move `regions`.

Read them together: slow `ttfb_ms` with slow `tcp_ms` beside it is distance,
slow with a fast one is our own server time. `response_ms` is bandwidth and is
the one to ignore when comparing regions.

## Content cache

`src/lib/content-cache.ts` — dual-layer TTL cache wrapping content reads (local JSON + Neon/Firestore fallbacks):
1. **In-process Map** — zero-cost hits within a warm instance.
2. **Next.js Data Cache** (`unstable_cache`) — shared across Vercel instances, survives cold starts.

Default TTL: 5 min. Cambridge catalog: 1h prod. Drill bodies (`getDrillById`, keys `drills:item:<docId>`) and the drill id index (`drills:id-index`): 30 min — an id the index does not know costs one uncached primary-key probe, so a made-up id neither scans nor grows the cache. In `next dev` the Data Cache layer is skipped and the in-process TTL defaults to **2 minutes** (was 2s) so hot reloads don't burn Spark. After a re-seed, use `invalidateContentCache()` or wait for natural TTL expiry. Daily drill hub badges read `drills_meta/daily` — refresh with `npm run drills:rebuild-counts` after bulk drill seeds.

**Watch quota while developing.** Cambridge content comes off disk (and is file-traced into serverless via `outputFileTracingIncludes`). Product data goes to Neon (`DATABASE_URL`). The Firestore Admin path is only the Cambridge catalog fallback when local books are missing. For live content authoring use a short TTL; for UI work the 2-minute default is enough:

```bash
CONTENT_CACHE_LIVE=1 npm run dev              # ~2s TTL while editing content
CONTENT_CACHE_DEV_TTL_MS=600000 npm run dev   # hold content for 10 min
```

`CONTENT_CACHE_BYPASS=1` does the opposite — no cache at all, for seeding.

## Rate limiting

`src/lib/rate-limit.ts` — sliding-window limiter with two backends, and which
one a limit gets is **opt-in per call site**.

The default is an in-process `Map`: counts per function instance, so the real
ceiling is the stated limit times however many are warm. That is correct for
every limit whose actual wall is somewhere else — a durable per-user counter in
the store, or an operation cheap enough that a multiplied ceiling is still a
ceiling.

`shared: true` sends the scope to Upstash Redis instead, one counter across all
instances. Reserved for the limits that *are* the wall: guessing a secret,
spending money, or mailing an address the caller chose. Per-instance counting
does not weaken those so much as delete the property they exist for — a 6-digit
Telegram login code guessed at 10/min/instance falls N times faster with N
instances, and nothing downstream notices.

**Twelve scopes carry it**, pinned by `src/lib/rate-limit-shared.test.ts`, which
also fails if a scope is shared in one route and not another (two counts, so
neither is the advertised limit). Every one is a once-or-twice-in-an-account's-
life event, which is what makes the set affordable: the Upstash pipeline is four
commands per request, so a scope on the reader's normal path costs ~72 commands
per active day against a free allowance of 500K a month. All ~70 call sites were
shared once, which put the whole app's ceiling at **~230 daily users** — and put
a Redis round trip on the reader's path for a check the database mostly already
performs, against the "fewer round trips" rule above. `auth.telegram.session.poll`
is the one to keep in mind: ~200 polls per login attempt, so sharing it alone
would outspend every other scope combined.

`/api/grade` is shared for a reason worth not undoing: it caps how fast one
account can spend Gemini calls, whatever its daily budget. The budget itself is
no longer racy — `reserveGradeQuota` checks and counts `grade_usage` in one
locked transaction *before* the call, and `refundGradeQuota` hands the grade
back if the call fails — so concurrent submits queue on the row instead of all
passing against the same stale count.

Without the `UPSTASH_*` pair those twelve degrade to per-instance — still
counted, never uncounted — and `register()` names them at boot
(`src/instrumentation-node.ts`). That warning is deliberately narrow: it means the guessing,
mail-sending and spend walls are soft, not that rate limiting is off.

## Product store (Neon) vs Firestore fallback

`src/lib/db` is a Firestore-shaped API over Neon (`documents` table). Almost every product collection (`profiles`, `practice_sessions`, `study_plans`, `drills`, `curriculum`, payment orders, aggregates) lives there.

**No content is seeded to Firestore any more.** `seed-firestore.mjs` is out of
`scripts/db/` (it sits in `scripts/archive/db/` as provenance, wired to
nothing): its Cambridge half fed a fallback no deploy can need, and its
`curriculum`/`lessons` halves wrote copies nothing read. The scripts that
write the Neon copies the app actually serves are `seed-curriculum.mjs` and
`seed-lessons.mjs` (`npm run courses:publish` runs both). Judge a seed script
by its import, not its name — `seed-reading-drill.mjs` and
`rebuild-drill-counts.mjs` wrote to Firestore for months after the app
stopped reading it.

**`npm run build` ends with `scripts/lib/check-tracing.mjs`** (`postbuild`):
it reads every route's `.nft.json`, finds each `fs` read of `src/data/**` in
the route's compiled chunks, and fails the build if that route traces none of
the files it reads. That is the bug class `outputFileTracingIncludes` exists
for, caught by the build instead of by a user. It is also why the Firestore
Cambridge fallback could be deleted: a function that needs it can no longer
be deployed.

Firebase Admin (`adminDb`) touches **no content**: auth, `cambridge_assets` (admin image overrides), Telegram and account operations only.

| Collection (logical) | Contents |
|---|---|
| `src/data/cambridge/books/**` (files) | Book metadata + full `CambridgeTest` — the only copy |
| `drills` | AI-generated daily drills with difficulty tags (Neon) |
| `curriculum` / `lessons` | Course structure + MDX lesson bodies (Neon) |
| `curriculum/internal` | Unpublished sections — admin sessions on the website only |
| `practice_sessions` | Per-user practice history (Neon) |
| `profiles/{uid}/aggregates/*` | Recent sessions, skill bands, completed tests/drills |
| `cambridge_assets` | Admin image overrides |
| `profiles` | XP, streak, Pro (`isPro`, `proExpiresAt`, `proPlan`) |
| `shared_results` | Public result cards, keyed by an unguessable token (Neon) |

## Firestore operations

Deploy rule changes: `firebase deploy --only firestore:rules`

Content reads happen only in server components/API routes — off disk for Cambridge content, otherwise through `src/lib/db` (Neon). Never expose answer keys to the client before exam submission.
