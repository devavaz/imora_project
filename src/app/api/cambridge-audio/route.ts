import { cookies } from "next/headers";
import { Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { adminAuth } from "@/lib/firebase/admin";
import { getR2Client, R2_BUCKET } from "@/lib/r2";

export const dynamic = "force-dynamic";

/**
 * Gated delivery of Cambridge listening audio from a private Cloudflare R2
 * bucket. The route always verifies the user's Firebase session first, then
 * delivers the object one of two ways:
 *
 *  1. Default (Chrome/Edge/Firefox/Android): mint a short-lived **presigned R2
 *     URL** and 302-redirect to it. The audio bytes then flow R2 → browser
 *     directly, over Cloudflare's FREE egress — never through this server. This
 *     is the cost-efficient path and handles Range/seek natively at R2.
 *
 *  2. WebKit (iOS, macOS Safari): **stream** the object back through the server
 *     with Range support. Safari has historically mishandled redirects to
 *     signed URLs for ranged <audio>, so these clients keep the bulletproof
 *     proxy path. Bytes go through the host here, but it's a minority of traffic
 *     and correctness/UX wins. Force this path with `?stream=1`.
 */

const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1h — covers a full listening session

async function getUser() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("__session")?.value;
  if (!sessionCookie) return null;
  try {
    return await adminAuth.verifySessionCookie(sessionCookie, true);
  } catch {
    return null;
  }
}

// WebKit clients (all iOS browsers + desktop Safari) keep the streaming path;
// everyone else gets the free-egress signed-URL redirect.
function prefersStream(ua: string): boolean {
  if (/iPhone|iPad|iPod/i.test(ua)) return true; // every iOS browser is WebKit
  return /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Android|Edg/i.test(ua);
}

export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const url = new URL(request.url);
  const raw = url.searchParams.get("p") || "";
  const key = raw.replace(/^\/+/, ""); // accept "/cambridge/..." or "cambridge/..."
  if (!key.startsWith("cambridge/") || key.includes("..") || !/\.mp3$/i.test(key)) {
    return new Response("Invalid path", { status: 400 });
  }

  const forceStream = url.searchParams.get("stream") === "1";
  const ua = request.headers.get("user-agent") || "";

  // ── Path 1: signed-URL redirect (free R2 egress) ──────────────────────────
  if (!forceStream && !prefersStream(ua)) {
    try {
      const signed = await getSignedUrl(
        getR2Client(),
        new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }),
        { expiresIn: SIGNED_URL_TTL_SECONDS },
      );
      return new Response(null, {
        status: 302,
        headers: {
          Location: signed,
          // The redirect target embeds a time-limited signature — never cache it.
          "Cache-Control": "private, no-store",
        },
      });
    } catch {
      // Fall through to streaming on any signing error.
    }
  }

  // ── Path 2: stream through the server (WebKit / fallback) ──────────────────
  const range = request.headers.get("range") || undefined;
  try {
    const res = await getR2Client().send(
      new GetObjectCommand({ Bucket: R2_BUCKET, Key: key, Range: range }),
    );

    const body = Readable.toWeb(res.Body as Readable) as unknown as ReadableStream;
    const headers: Record<string, string> = {
      "Content-Type": res.ContentType || "audio/mpeg",
      "Accept-Ranges": "bytes",
      // Audio for a given key never changes — let the browser cache it long-term
      // (private: it's gated, so no shared/CDN cache).
      "Cache-Control": "private, max-age=31536000, immutable",
    };
    if (res.ContentLength != null) headers["Content-Length"] = String(res.ContentLength);
    if (res.ContentRange) headers["Content-Range"] = res.ContentRange;

    return new Response(body, { status: res.ContentRange ? 206 : 200, headers });
  } catch (err) {
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    if (e?.name === "NoSuchKey" || e?.$metadata?.httpStatusCode === 404) {
      return new Response("Not found", { status: 404 });
    }
    if (e?.name === "InvalidRange" || e?.$metadata?.httpStatusCode === 416) {
      return new Response("Range Not Satisfiable", { status: 416 });
    }
    return new Response((err as Error).message, { status: 500 });
  }
}
