import { after } from "next/server";

/**
 * Run best-effort work that must outlive the response but must never delay or
 * fail it.
 *
 * A bare `void promise()` before a `return NextResponse.json(...)` is a promise
 * with nothing holding it: a serverless function may be frozen or torn down the
 * moment the response is flushed, and whatever had not finished is simply gone.
 * That is the same hazard `lib/analytics/server.ts` already documents as the
 * reason it posts to PostHog with `fetch` instead of a batching SDK — a queue
 * dies with the instance — but the `fetch` itself was no better anchored than
 * the queue would have been.
 *
 * `after()` is the runtime's answer: the work is registered against the request,
 * so the platform keeps the instance alive until it settles, and it still runs
 * *after* the response is sent. What was dropped when this was unanchored:
 *
 *  - **the inviter's 30 reward days and the teacher's referral conversion**
 *    (`onProActivated`) — the two payouts of the invite economy, on the path
 *    CLAUDE.md notes carries the majority of real payments (manual UzCard
 *    transfers through get9admin);
 *  - **`payment_confirmed` and every other server-side event**, which is the
 *    conversion half of the funnel;
 *  - **the durable grade cache write**, so the next identical essay paid
 *    Gemini a second time — the spend this product is most exposed to.
 *
 * Failures are swallowed after being logged, exactly as the call sites did
 * before: a reward or an analytics event must never be able to fail a payment
 * that already succeeded.
 *
 * Outside a request scope — a unit test, a `tsx` script — `after()` throws.
 * There is no response to outlive there and nothing keeping the process open
 * for us, so the work falls back to the unanchored form it always had.
 */
export function runAfterResponse(label: string, work: () => Promise<unknown>): void {
  const run = () =>
    Promise.resolve()
      .then(work)
      .catch((e) => {
        console.error(`${label} failed:`, e);
      });

  try {
    after(run);
  } catch {
    void run();
  }
}
