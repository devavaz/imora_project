import { ImageResponse } from "next/og";

import { getSharedResult } from "@/lib/share/server";
import {
  SHARE_CARD_SIZE,
  shareCardElement,
  shareCardFallbackElement,
} from "@/lib/share/card-image";

/**
 * The picture a chat app shows when a share link is pasted — the actual
 * product surface of the whole feature. Nobody reads the page; they see a
 * 1200x630 rectangle in a group chat and decide in about a second whether to
 * tap it.
 *
 * This file is only the data fetch. The drawing is `lib/share/card-image.tsx`,
 * split out so `card-image.test.tsx` can render every variant without a
 * database — Satori's "more than one child node" error is thrown at render
 * time, takes the whole image to a 500, and reaches a reader as a link with no
 * preview, so it has to be caught by something other than eyeballing one
 * example.
 *
 * Node, not edge: the card is drawn from a Neon read and the driver is pinned
 * in `serverExternalPackages`, a Node-runtime concept. `ImageResponse` runs
 * happily here; picking edge for an image that must hit the database is how
 * this 500s in production and renders fine in dev.
 */

export const dynamic = "force-dynamic";

export const alt = "IELTS practice result on Imora";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await getSharedResult(token);

  return new ImageResponse(
    result ? shareCardElement(result) : shareCardFallbackElement(),
    {
      ...size,
      // Drawn once an hour per card, then served from Vercel's edge: a link
      // pasted into a busy group chat is fetched by every client's preview
      // bot, and each fetch was a Neon read plus a Satori render. An hour is
      // also how long a revoked or deleted card's picture can outlive it here
      // — chat apps keep their own copy of a preview for far longer anyway.
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
