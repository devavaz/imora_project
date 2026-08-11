"use client";

import { useState } from "react";
import { Play, VideoOff } from "lucide-react";
import type { AdmissionLessonVideo } from "@/data/admission/packages";

/**
 * Lesson video surface for admission packages.
 *
 * Two sources, picked from the URL shape:
 *  - YouTube  → a click-to-load facade (poster + play button). The iframe is
 *    only mounted after the click, so a lesson page costs no YouTube requests
 *    until someone actually watches, and `youtube-nocookie.com` keeps the
 *    embed out of the ad cookie jar.
 *  - anything else (mp4/webm, typically an R2 public URL) → native <video>.
 *
 * With no video configured the slot renders as an explicit placeholder rather
 * than collapsing, so the lesson keeps its shape while content is produced.
 */

/** Returns the 11-char video id for any YouTube URL shape, else null. */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    if (host !== "youtube.com" && host !== "m.youtube.com" && host !== "youtube-nocookie.com") {
      return null;
    }
    const v = u.searchParams.get("v");
    if (v) return v;
    const m = u.pathname.match(/^\/(?:embed|shorts|v|live)\/([^/?#]+)/);
    return m ? m[1] : null;
  } catch {
    return null; // not an absolute URL — treat as a file path
  }
}

const FRAME = "relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black";

export function LessonVideo({
  video,
  title,
  accent,
}: {
  video?: AdmissionLessonVideo;
  title: string;
  accent: string;
}) {
  const [playing, setPlaying] = useState(false);

  if (!video?.url) {
    return (
      <div className="relative flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-surface text-center">
        <VideoOff size={22} strokeWidth={1.75} className="text-muted-foreground/50" aria-hidden />
        <p className="text-xs font-semibold text-muted-foreground">Lesson video coming soon</p>
        <p className="max-w-xs text-[11px] leading-relaxed text-muted-foreground/70">
          The written lesson below is complete — the walkthrough is being recorded.
        </p>
      </div>
    );
  }

  const id = youtubeId(video.url);

  return (
    <figure className="m-0">
      {id ? (
        <div className={FRAME}>
          {playing ? (
            <iframe
              className="absolute inset-0 h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`}
              title={title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              className="group absolute inset-0 h-full w-full cursor-pointer"
              aria-label={`Play video: ${title}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={video.poster || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
                alt=""
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                loading="lazy"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
              <span
                className="absolute left-1/2 top-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-white shadow-lg transition-transform duration-300 group-hover:scale-110"
                style={{ backgroundColor: accent }}
              >
                <Play size={22} fill="currentColor" strokeWidth={0} className="ml-0.5" aria-hidden />
              </span>
            </button>
          )}
        </div>
      ) : (
        <div className={FRAME}>
          <video
            className="absolute inset-0 h-full w-full"
            src={video.url}
            poster={video.poster}
            controls
            preload="metadata"
            playsInline
          />
        </div>
      )}

      {video.caption ? (
        <figcaption className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          {video.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}
