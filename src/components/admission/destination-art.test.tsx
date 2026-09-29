import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ADMISSION_PACKAGES } from "@/data/admission/packages";
import type { CountryCode } from "./country-meta";
import { DestinationScene, plateFor } from "./destination-art";

/**
 * Every package on `/admission` is a painted plate on a generated sky, and the
 * drawn fallbacks are gone — so a package with no plate is a card with no
 * picture. This is what keeps that from shipping.
 */
describe("the destination plates", () => {
  const pkgs = ADMISSION_PACKAGES.map((p) => [p.slug, p.country as CountryCode | undefined] as const);

  it.each(pkgs)("%s has a plate, and its files exist", (slug, country) => {
    const plate = plateFor(country, slug);
    expect(plate).toBeDefined();
    for (const file of [plate!.src, plate!.avif].filter(Boolean) as string[]) {
      expect(existsSync(resolve(process.cwd(), "public", file.replace(/^\//, "")))).toBe(true);
    }
  });

  it.each(pkgs)("%s renders its own plate", (slug, country) => {
    const html = renderToStaticMarkup(<DestinationScene country={country} slug={slug} />);
    expect(html).toContain(plateFor(country, slug)!.src);
  });
});
