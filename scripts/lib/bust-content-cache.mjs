// Tell the deployed app to drop its content cache after a seed.
//
// Seed scripts run outside Next, so `invalidateContentCache()` is unreachable
// from here — `revalidateTag` needs a request context. The app exposes the same
// thing over HTTP at POST /api/admin/invalidate-content, which accepts a Bearer
// token matching CONTENT_CACHE_SECRET, CRON_SECRET or ADMIN_SECRET.
//
// This matters more than it looks. Curriculum and lesson bodies are cached for
// an hour in production (see ielts-curriculum.server.ts — the curriculum doc is
// ~1.2MB and the TTL is what keeps it off Neon's free-plan egress allowance).
// Without this call a re-seed is invisible for up to an hour, and the natural
// reaction to that is to shorten the TTL again, which is the thing the TTL is
// there to prevent.
//
// Best-effort by design: seeding succeeded either way, and a missing secret or
// an unreachable app must not fail the publish. It says what happened and
// returns.

const ROUTE = "/api/admin/invalidate-content";

function appUrl() {
  const raw =
    process.env.CONTENT_CACHE_INVALIDATE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "";
  return raw.trim().replace(/\/+$/, "");
}

function secret() {
  return (
    process.env.CONTENT_CACHE_SECRET ||
    process.env.CRON_SECRET ||
    process.env.ADMIN_SECRET ||
    ""
  );
}

/**
 * Ask the deployed app to drop cached content.
 * @param {string[]} [keys] Specific cache keys; omit to clear everything.
 * @returns {Promise<boolean>} true when the app confirmed the invalidation.
 */
export async function bustContentCache(keys) {
  const base = appUrl();
  const token = secret();
  if (!base || !token) {
    console.log(
      `· skipped cache invalidation (need NEXT_PUBLIC_APP_URL + one of CONTENT_CACHE_SECRET / CRON_SECRET / ADMIN_SECRET)`,
    );
    return false;
  }
  const post = (url) =>
    fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(keys?.length ? { keys } : {}),
      // Manual, because `fetch` strips Authorization across an origin change
      // and NEXT_PUBLIC_APP_URL is the apex (https://imora.uz) while the site
      // serves from https://www.imora.uz. Following that 308 automatically
      // drops the Bearer token and the route answers 403 — a silent no-op that
      // looks exactly like a wrong secret. Re-issue the POST ourselves instead,
      // header attached, one hop only.
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });

  try {
    let res = await post(`${base}${ROUTE}`);
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      if (next) res = await post(new URL(next, `${base}${ROUTE}`).toString());
    }
    if (!res.ok) {
      console.log(`· cache invalidation returned ${res.status} (content is live within the hour regardless)`);
      return false;
    }
    console.log(`✓ content cache invalidated on ${base}`);
    return true;
  } catch (e) {
    console.log(
      `· could not reach ${base}${ROUTE}: ${String(e.message).slice(0, 80)} (content is live within the hour regardless)`,
    );
    return false;
  }
}
