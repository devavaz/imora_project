import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import destinationPlates from "@/data/admission/destination-plates.json";
import { COUNTRY_META, type CountryCode } from "./country-meta";
import {
  DESTINATION_LANDMARKS,
  DestinationScene,
  PRIMER_ACCENT,
  PrimerLandmark,
} from "./destination-art";
import { sceneTones } from "@/lib/admission/scene-tones";

/**
 * The scene, asserted on markup.
 *
 * Every landmark fills with `var(--deep)`, `var(--far)` and `var(--lit)`, and
 * those three are declared by the scene wrapper two levels above the paths
 * that read them. That is a seam with a completely silent failure mode: drop
 * the style object in a refactor and every drawing on the page renders with no
 * fill — no error, no warning, no type error, thirty blank skies. It has
 * already happened once, when the scene was rewritten from a 16:10 band into a
 * full board and the declarations went with the element that was replaced.
 *
 * The drawings are checked through the **registry**, not through the scene.
 * Reaching them through `DestinationScene` worked exactly until real plates
 * landed: a plated country renders an `<img>` and no drawing, so eleven
 * assertions started failing with nothing wrong — and the guarantee they
 * existed for would then have evaporated one country at a time as the shelf
 * filled up, which is the opposite of what a fallback needs.
 */

const CODES = Object.keys(COUNTRY_META) as CountryCode[];
const PLATES = destinationPlates as Record<string, { src: string } | undefined>;

describe("the scene", () => {
  it.each(CODES)("%s declares the fills its drawing reads", (code) => {
    const html = renderToStaticMarkup(<DestinationScene country={code} />);
    /* Both colours. `deep` is now solved *against* the sky, so a tone
       computed from the accent alone is a different tone — which is the kind
       of drift this test exists to catch, and would have been reported as a
       component bug. */
    const tones = sceneTones(COUNTRY_META[code].accent, COUNTRY_META[code].wash);
    expect(html).toContain(`--deep:${tones.deep}`);
    expect(html).toContain(`--far:${tones.far}`);
    expect(html).toContain(`--lit:${tones.lit}`);
  });

  it.each(CODES)("%s renders a subject — its plate, or its drawing", (code) => {
    const html = renderToStaticMarkup(<DestinationScene country={code} />);
    const plate = PLATES[code];
    if (plate) {
      expect(html).toContain(plate.src);
      /* And *only* the plate: a scene that drew both would stack a landmark
         behind the illustration of the same landmark. */
      expect(html).not.toContain("var(--deep)");
    } else {
      expect(html).toContain("var(--deep)");
    }
  });

  it("the primer has a scene of its own", () => {
    const html = renderToStaticMarkup(<DestinationScene />);
    expect(html).toContain(`--deep:${sceneTones(PRIMER_ACCENT).deep}`);
  });
});

describe("the drawn fallbacks", () => {
  it("cover every country in the registry", () => {
    expect(Object.keys(DESTINATION_LANDMARKS).sort()).toEqual([...CODES].sort());
  });

  it.each(CODES)("%s uses the shared fills", (code) => {
    const Art = DESTINATION_LANDMARKS[code];
    expect(renderToStaticMarkup(<Art />)).toContain("var(--deep)");
  });

  it("the primer's drawing does too", () => {
    expect(renderToStaticMarkup(<PrimerLandmark />)).toContain("var(--deep)");
  });

  it("give no two countries the same drawing", () => {
    /* Thirty registry entries mapped by hand is thirty chances to paste one
       row twice, and two countries sharing a landmark is the kind of thing
       nobody sees until a reader from one of them does. */
    const shapes = CODES.map((code) => {
      const Art = DESTINATION_LANDMARKS[code];
      return renderToStaticMarkup(<Art />);
    });
    expect(new Set(shapes).size).toBe(CODES.length);
  });
});
