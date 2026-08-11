import { Readable } from "node:stream";
import { createReadStream, existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getUser } from "@/lib/auth-server";
import { canAccessAudioPath } from "@/lib/pro/server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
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

// WebKit clients (all iOS browsers + desktop Safari) keep the streaming path;
// everyone else gets the free-egress signed-URL redirect.
function prefersStream(ua: string): boolean {
  if (/iPhone|iPad|iPod/i.test(ua)) return true; // every iOS browser is WebKit
  return /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Android|Edg/i.test(ua);
}

export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  // Bound signed-URL minting + Safari proxy bandwidth (abuse / hot-link storms).
  // Listening exams only need a handful of GETs per section; keep headroom for
  // retries without letting one client stream-proxy endlessly.
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "cambridge.audio",
    limit: 90,
    windowMs: 60_000,
  });
  if (limited) return limited;

  const url = new URL(request.url);
  const raw = url.searchParams.get("p") || "";
  const key = raw.replace(/^\/+/, ""); // accept "/cambridge/..." or "cambridge/..."
  // Cambridge listening (copyrighted, Pro-gated) + original Imora drill audio
  // (public content — in prod these are served straight from public R2, so this
  // route only handles the dev-local case for them).
  const isDrillAudio = key.startsWith("drills/audio/");
  if (
    (!key.startsWith("cambridge/") && !isDrillAudio) ||
    key.includes("..") ||
    !/\.mp3$/i.test(key)
  ) {
    return new Response("Invalid path", { status: 400 });
  }

  // Freemium: free sample packs always stream; paid packs need Pro. Original
  // drill audio is ungated (parity with public-R2 delivery in production).
  if (!isDrillAudio) {
    const access = await canAccessAudioPath(key);
    if (!access.allowed) {
      return new Response("Pro required", { status: 403 });
    }
  }

  const forceStream = url.searchParams.get("stream") === "1";
  const ua = request.headers.get("user-agent") || "";
  const range = request.headers.get("range") || undefined;

  // Original drill audio in dev: served from local public/ (production uses a
  // direct public-R2 URL and never hits this route). Serve straight from disk so
  // we don't 302 to an R2 key that lives under a different prefix.
  if (isDrillAudio && process.env.NODE_ENV !== "production") {
    const localPath = resolve(process.cwd(), "public", key);
    if (existsSync(localPath)) return serveLocalFile(localPath, range);
    return new Response("Not found", { status: 404 });
  }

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
      // Dev fallback: serve from local public/ when the file isn't in R2 yet.
      if (process.env.NODE_ENV !== "production") {
        const localPath = resolve(process.cwd(), "public", key);
        if (existsSync(localPath)) {
          return serveLocalFile(localPath, range);
        }
      }
      return new Response("Not found", { status: 404 });
    }
    if (e?.name === "InvalidRange" || e?.$metadata?.httpStatusCode === 416) {
      return new Response("Range Not Satisfiable", { status: 416 });
    }
    // R2 not configured — fall back to local public/ in dev.
    if (process.env.NODE_ENV !== "production") {
      const localPath = resolve(process.cwd(), "public", key);
      if (existsSync(localPath)) {
        return serveLocalFile(localPath, range);
      }
    }
    console.error("[cambridge-audio] stream failed:", err);
    return new Response("Audio unavailable", { status: 500 });
  }
}

function serveLocalFile(localPath: string, range: string | undefined): Response {
  const stat = statSync(localPath);
  const total = stat.size;

  if (range) {
    const parts = range.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
    const chunkSize = end - start + 1;
    const stream = createReadStream(localPath, { start, end });
    const webStream = Readable.toWeb(stream) as unknown as ReadableStream;
    return new Response(webStream, {
      status: 206,
      headers: {
        "Content-Type": "audio/mpeg",
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Content-Length": String(chunkSize),
        "Cache-Control": "private, max-age=3600",
      },
    });
  }

  const stream = createReadStream(localPath);
  const webStream = Readable.toWeb(stream) as unknown as ReadableStream;
  return new Response(webStream, {
    status: 200,
    headers: {
      "Content-Type": "audio/mpeg",
      "Accept-Ranges": "bytes",
      "Content-Length": String(total),
      "Cache-Control": "private, max-age=3600",
    },
  });
}
