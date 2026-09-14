import { describe, expect, it } from "vitest";

import { COUNTRY_META } from "@/components/admission/country-meta";
import { PRIMER_ACCENT } from "@/components/admission/destination-art";
import { contrast, mixHex, sceneTones } from "./scene-tones";

/**
 * The destination card sets its title in white on `deep`, and draws the
 * landmark in `deep` against `sky2`. Both pairs are generated rather than
 * chosen, so this is where they are checked — thirty cards is well past the
 * count where anybody would notice one of them going quietly grey.
 */
describe("sceneTones", () => {
  /* Both colours, because the sky now runs between them and the ink has to
     clear each end. Testing `accent` alone would pass a card whose lower sky
     the title cannot be read on — which is the half of the gradient the title
     block actually reaches down into. */
  const accents = [
    ...Object.entries(COUNTRY_META).map(([code, m]) => [code, m.accent, m.wash] as const),
    /* The primer has no flag and so no registry row, and it is the first card
       on the page. Left out, its tones were the one set nothing checked. */
    ["primer", PRIMER_ACCENT, PRIMER_ACCENT] as const,
  ];

  it("covers every country in the registry", () => {
    expect(accents.length).toBeGreaterThan(20);
  });

  it.each(accents)("%s: the wash is one of that flag's own colours", (code, _accent, wash) => {
    /* The sky's lower stop is a claim about the country's flag. A hex typed
       in by hand that is not on the flag is a claim that is simply false, and
       nothing on screen would ever look wrong enough to catch it. */
    if (code === "primer") return; // no flag to be one of
    const meta = COUNTRY_META[code as keyof typeof COUNTRY_META];
    expect(meta.flag.map((c) => c.toUpperCase())).toContain(wash.toUpperCase());
  });

  it.each(accents)("%s: the title clears AA on its own sky", (_code, accent, wash) => {
    /* The card sets its title in `deep` directly on the sky, with nothing
       between the two — no scrim, no veil, no blur. That is the whole reason
       this card needs none of the machinery `build-cover-plates.mjs` carries
       for the course shelf, and it is only true while this holds. Both stops
       are checked because the title block runs down into the gradient. */
    const { deep, sky1, sky2 } = sceneTones(accent, wash);
    expect(contrast(deep, sky1)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(deep, sky2)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(accents)("%s: white clears AA on the plate", (_code, accent, wash) => {
    /* Kept for the surfaces that do set white on `deep` — the package page
       header and anything that reuses the tone as a solid ground. */
    expect(contrast("#ffffff", sceneTones(accent, wash).deep)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(accents)("%s: the silhouette separates from the horizon", (_code, accent, wash) => {
    /* 3:1 is the graphic threshold, not the text one — a landmark is a shape.
       This is the check that would fail first if `deep` were ever lightened
       to fix something else. */
    const { deep, sky2 } = sceneTones(accent, wash);
    expect(contrast(deep, sky2)).toBeGreaterThanOrEqual(3);
  });

  it.each(accents)("%s: the ink solver converged", (_code, accent, wash) => {
    /* `inkFor` steps the ink darker until it clears every field it sits on,
       and returns the darkest it tried if nothing worked. That fallback is
       silent by design — a title as readable as it can be made beats a blank
       card — so this is the thing that has to be loud. It fires the moment a
       sky constant is pushed past what any ink can carry. */
    const { deep, far } = sceneTones(accent, wash);
    expect(contrast(deep, far)).toBeGreaterThanOrEqual(1.7);
  });

  it.each(accents)("%s: lit openings read against the silhouette", (_code, accent, wash) => {
    const { deep, lit } = sceneTones(accent, wash);
    expect(contrast(deep, lit)).toBeGreaterThanOrEqual(3);
  });

  it("mixes in linear light, not on the bytes", () => {
    /* The midpoint of black and white is ~#BCBCBC in linear light and #808080
       on the raw bytes. If this ever reads 0x80 the mix has been "simplified"
       back to sRGB and every pale sky has gone muddy. */
    expect(mixHex("#000000", "#ffffff", 0.5).toLowerCase()).toBe("#bcbcbc");
  });
});
