/**
 * One POST-with-retry, shared by the two writes a learner cannot afford to
 * lose: the practice session (`/api/sessions`) and the scored paper
 * (`/api/exams/submit`).
 *
 * Reliability on the server does not reach the reader. Our readers are in
 * Uzbekistan, mostly on mobile, and CLAUDE.md already measures that leg at
 * 70–110ms on a good day — a cell handover, a tunnel, a lift, and the `fetch`
 * rejects. The server was healthy throughout and the sixty minutes the learner
 * just spent are gone anyway.
 *
 * **Retrying is only safe on an idempotent endpoint**, which here means one
 * keyed by a stable `submit_id` — both of these are, and both dedupe inside the
 * same transaction that writes the row. That is why `attempts` is opt-in per
 * call site rather than a default: a caller that cannot prove its write is
 * idempotent must not get retries for free, or a retry pays a learner's XP
 * twice to save somebody else's session.
 */

export interface RetryPostOptions {
  /** Attempts, not retries: 1 (the default) sends once and never retries. */
  attempts?: number;
  /** `fetch`'s own flag, for a request fired from a page that is unloading. */
  keepalive?: boolean;
  /** Base backoff; attempt n waits `base * n` plus jitter. */
  baseDelayMs?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * POST `body` as JSON.
 *
 * Retried: a rejected `fetch` (offline, DNS, reset, a radio handover) and any
 * 5xx, which says the server failed rather than that we asked wrongly.
 *
 * Never retried: any 4xx. A 401 is an anonymous reader, a 400 is data the
 * server will reject just as firmly the second time, and a 429 is a window
 * measured in minutes — spending the remaining budget a second later cannot
 * succeed and only makes the reader's next genuine attempt fail too.
 *
 * Returns the last `Response`, or `null` when no attempt ever reached the
 * server. Never throws: a caller of this is already on its error path.
 */
export async function postJsonWithRetry(
  url: string,
  body: unknown,
  { attempts = 1, keepalive = false, baseDelayMs = 400 }: RetryPostOptions = {},
): Promise<Response | null> {
  const total = Math.max(1, attempts);
  let payload: string;
  try {
    payload = JSON.stringify(body);
  } catch {
    return null;
  }

  let last: Response | null = null;

  for (let attempt = 1; attempt <= total; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        keepalive,
        body: payload,
      });
      if (res.status < 500) return res;
      last = res;
    } catch {
      // A rejected fetch carries no response at all — distinct from a 5xx,
      // and the case a reader on a phone actually hits.
      last = null;
    }
    if (attempt < total) {
      // Jittered. Without it a shared outage recovers into every client
      // retrying on the same tick, which is the outage again.
      await sleep(baseDelayMs * attempt + Math.floor(Math.random() * 200));
    }
  }
  return last;
}

/**
 * Read a JSON body without letting the parse failure become the error the user
 * sees. A platform 502/504 answers with an HTML page, and `await res.json()` on
 * that throws `Unexpected token '<'` — which then surfaces in a toast as the
 * explanation for a lost exam, hiding the real one (the gateway timed out).
 */
export async function readJson<T = Record<string, unknown>>(
  res: Response,
): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
