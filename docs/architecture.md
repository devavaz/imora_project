# Application architecture

## Runtime

Imora is a modular monolith using the Next.js App Router. Pages and API handlers
live in `src/app`, reusable UI in `src/components`, and domain logic in
`src/lib/<domain>`. Firebase provides authentication. Application records are
stored in **Neon/Postgres**, through `src/lib/db`, a compatibility adapter with
Firestore-shaped methods. Its method names do not imply Firestore semantics.

The database schema and expression indexes are in `scripts/db/db-init.mjs`.
The main table is `documents`, keyed by `(collection, id)`, with a JSONB body.
Firebase Admin is still needed for authentication; older import/seed scripts
may also use Firestore. Check a script's implementation before running it.
Firestore security rules do not authorize access to the Postgres adapter.

## Boundaries

- Server pages and API routes authenticate the caller, enforce authorization,
  and translate domain results into props or HTTP responses.
- Domain modules own validation, business rules, and database operations.
  New data-access modules should expose typed inputs and results, validate
  untrusted data at the boundary, and use `server-only` when appropriate.
- Client components consume explicit wire types. They must not import database
  clients, server credentials, or full authored content libraries.
- Shared display components should not own payment, scoring, or persistence
  rules. Extract cohesive controllers and components when these responsibilities
  accumulate in a page.

`src/lib/db` remains a legacy compatibility boundary with untyped document
bodies. Introducing a typed repository for one domain does not make other
callers type safe. Migrate callers by domain, validating stored records rather
than merely asserting their TypeScript type.

## Transactions and concurrent writes

Use adapter update/merge operations for field changes. A caller that reads a
record and later replaces an array or computes a new balance must do both
inside one transaction; an atomic final write cannot repair a stale read.

`tx.get` locks an **existing** row using `SELECT ... FOR UPDATE`. A missing row
is not locked. For a create-once rule, use `tx.claim`, which inserts under the
unique key and reports whether this transaction created the row. For a
per-user read-modify-write workflow, claim the profile if absent, lock it, and
then read dependent records. Keep lock ordering consistent across callers.

Transaction reads are cached. Do not check an absent deduplication document,
wait on an unrelated lock, and assume that another `tx.get` will see a newly
committed value. Session deduplication belongs inside the serialized workflow,
with its existing expiry policy preserved.

## Content and caching

See `content/README.md` for authored content and server loaders. Some older
corpora remain under `src/data`; route-specific file tracing in `next.config.ts`
and `scripts/lib/check-tracing.mjs` protects deployment packaging. Small catalog
metadata may be client-safe; answer keys and paid lesson bodies require server
gating.

Process-local caches are per application instance. Invalidating one does not
invalidate another. The home payload currently has a 30-second process-local
cache, so it does not guarantee immediate visibility across instances. Content
TTL caching and user-state consistency should be evaluated separately.

Shared rate limits require the Upstash environment variables. The limiter
currently falls back to process memory when Redis is missing or unavailable;
that fallback is not a global limit across server instances.

## Verification and remaining work

CI runs lint, strict type checking, Vitest, and the production build. SQL-shape
tests protect query/index compatibility, but cannot demonstrate database lock
behavior. Concurrency tests must use an isolated test database, never the
application's configured production database.

Maintainability work should proceed in this order:

1. Protect database updates and session deduplication against concurrent writes.
2. Add workflow tests for persistence, authenticated routes, and payment retries.
3. Introduce typed domain repositories incrementally; remove raw document access
   from routes as those domains move.
4. Split large dashboard, exam, and drill modules by responsibility while
   preserving their behavior and public exports.
5. Measure representative workloads before claiming a supported user count.

Further operational work remains: referral/reward side effects currently use
best-effort post-response execution rather than durable retry; cross-instance
cache consistency and Redis failure policy need explicit product guarantees.
Production backups, recovery, database indexes, and deployment settings must be
verified in the hosting environment; repository checks alone cannot establish
those guarantees.
