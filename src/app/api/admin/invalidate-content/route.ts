import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { sameSecret } from "@/lib/same-secret";
import { isAdminUser } from "@/lib/admin";
import { invalidateContentCache } from "@/lib/content-cache";

export const dynamic = "force-dynamic";

/**
 * Bust get9's in-process + Next data cache after admin content edits.
 *
 * Auth (either):
 *  1. Firebase admin session cookie (same as other /api/admin/* routes)
 *  2. Bearer token matching CONTENT_CACHE_SECRET / CRON_SECRET / ADMIN_SECRET
 *     — used by the separate get9admin app after a test save
 *
 * Body (optional): { keys?: string[] }
 *   e.g. ["cambridge:test:cambridge-15:1", "cambridge:catalog"]
 *   Omit keys → clear entire content cache.
 */
function bearerOk(req: NextRequest): boolean {
  const auth = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  if (!m) return false;
  const token = m[1].trim();
  if (!token) return false;
  // No CRON_SECRET here: that secret lives at cron-job.org to call the daily
  // reminder route, and a scheduler's credential must not authorize admin
  // writes (`/api/admin/pro-activated` refuses it for the same reason).
  const secrets = [
    process.env.CONTENT_CACHE_SECRET,
    process.env.ADMIN_SECRET,
    // Dev-only fallback so get9admin can use ADMIN_PASSWORD without extra env.
    process.env.NODE_ENV === "development" ? process.env.ADMIN_PASSWORD : undefined,
  ].filter((s): s is string => !!s && s.length > 0);
  // Constant time, and every candidate compared — `includes` leaks through
  // timing how much of a guess matched (same as /api/admin/pro-activated).
  let ok = false;
  for (const secret of secrets) ok = sameSecret(secret, token) || ok;
  return ok;
}

export async function POST(req: NextRequest) {
  const sessionUser = await getUser();
  const ok = isAdminUser(sessionUser) || bearerOk(req);
  if (!ok) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let keys: string[] | undefined;
  try {
    const body = (await req.json().catch(() => ({}))) as { keys?: unknown };
    if (Array.isArray(body.keys)) {
      keys = body.keys
        .filter((k): k is string => typeof k === "string" && k.length > 0)
        .slice(0, 50);
    }
  } catch {
    keys = undefined;
  }

  if (keys && keys.length > 0) {
    for (const key of keys) invalidateContentCache(key);
  } else {
    invalidateContentCache();
  }

  return NextResponse.json({
    ok: true,
    cleared: keys && keys.length > 0 ? keys : "all",
  });
}
