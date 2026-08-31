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
 *  1. Default: mint a short-lived **presigned R2 URL**. `?signed=1` returns
 *     `{ url }` as JSON so the player can set `audio.src` to R2 directly —
 *     Safari mishandles 302 + Range on a different origin, but a direct src
 *     is fine. A bare GET still 302-redirects (Chrome/Firefox). Bytes then
 *     flow R2 → browser over Cloudflare's free egress.
 *
 *  2. `?stream=1`: **stream** the object back through the server with Range
 *     support. Escape hatch if a client cannot play a signed URL.
 */

const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1h — covers a full listening session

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
  const wantSigned = url.searchParams.get("signed") === "1";
  const range = request.headers.get("range") || undefined;

  // Original drill audio in dev: served from local public/ (production uses a
  // direct public-R2 URL and never hits this route). Serve straight from disk so
  // we don't 302 to an R2 key that lives under a different prefix.
  if (isDrillAudio && process.env.NODE_ENV !== "production") {
    const localPath = resolve(process.cwd(), "public", key);
    if (existsSync(localPath)) return serveLocalFile(localPath, range);
    return new Response("Not found", { status: 404 });
  }

  // ── Path 1: signed-URL (free R2 egress) ───────────────────────────────────
  if (!forceStream) {
    try {
      const signed = await getSignedUrl(
        getR2Client(),
        new GetObjectCommand({ Bucket: R2_BUCKET, Key: key }),
        { expiresIn: SIGNED_URL_TTL_SECONDS },
      );
      if (wantSigned) {
        return Response.json(
          { url: signed },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }
      return new Response(null, {
        status: 302,
        headers: {
          Location: signed,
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
