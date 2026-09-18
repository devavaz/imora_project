import { ImageResponse } from "next/og";

import { SHARE_CARD_SIZE, shareCardElement, shareCardFallbackElement } from "@/lib/share/card-image";
import { PREVIEW_VARIANTS } from "../variants";

/**
 * Renders one preview variant as the real PNG.
 *
 * It calls `shareCardElement` — the same function the live card uses — so the
 * preview cannot drift from what ships. A hand-built HTML facsimile would
 * look right and prove nothing; Satori's layout is not CSS's, and the failures
 * worth catching here (a div with two children and no display mode, a string
 * that overflows) only exist in the real renderer.
 *
 * **The variant is an index, never free text.** `?name=` and `?band=` would
 * make this a public endpoint that draws any claim you like onto Imora
 * letterhead, which is the thing `lib/share/server.ts` exists to prevent —
 * undone by a design tool. The variants are a fixed list in `variants.ts`, so
 * the worst anyone can do here is render one of the samples we already ship.
 */
/**
 * Dynamic, because the variant is a query parameter. `force-static` caches one
 * response and serves it for every `?v=` — measured: all nine variants came
 * back byte-identical, so the page showed the same card nine times under nine
 * different captions, which is worse than no preview at all.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const i = Number(new URL(req.url).searchParams.get("v"));
  const variant = PREVIEW_VARIANTS[Number.isInteger(i) ? i : -1];

  return new ImageResponse(
    variant?.result ? shareCardElement(variant.result) : shareCardFallbackElement(),
    SHARE_CARD_SIZE,
  );
}
