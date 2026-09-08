/**
 * The country registry's **data** — code, English name, endonym, accent.
 *
 * It lives apart from `country-flags.tsx` for one reason, and it is a hard
 * boundary rather than a tidiness preference: that file is `"use client"`,
 * because a flag is 29 hand-drawn SVG components. A value imported from a
 * client module into a server one is not the value — the bundler replaces it
 * with a client *reference*, an opaque proxy the server can pass to the
 * browser and nothing else. `COUNTRIES[code]` is `undefined` there and
 * `code in COUNTRIES` is `false`, for every code.
 *
 * That is not a hypothetical. `src/lib/content/universities.ts` validated its
 * corpus with `if (!(s in COUNTRIES))` and the production build died on the
 * first row — `unknown country code "gb"`, with `gb` sitting plainly in the
 * registry two files away. It passed every local check: `next dev` does not
 * build the client boundary the same way, `tsc` sees a real `Record` because
 * the *type* is real, and the unit tests import the module directly with no
 * bundler in the middle. The build is the only thing that sees it.
 *
 * So: anything a server module needs to *read* is here, and only what has to
 * render — the `Flag` and `Motif` components — stays behind the directive.
 * `country-flags.tsx` joins the two back together for its own callers, so the
 * client-side shape is unchanged.
 */

export type CountryCode =
  | "it"
  | "ch"
  | "de"
  | "gb"
  | "kr"
  | "tr"
  | "us"
  | "ca"
  | "au"
  | "at"
  | "pl"
  | "hu"
  | "cn"
  | "jp"
  | "nl"
  | "fr"
  | "es"
  | "ie"
  | "cz"
  | "lv"
  | "lt"
  | "ae"
  | "no"
  | "se"
  | "hk"
  | "tw"
  | "nz"
  | "fi"
  | "my";

export interface CountryMetaData {
  /** English name — the card headline. */
  name: string;
  /** The country's own name for itself. The card's quiet authenticity tell. */
  endonym: string;
  /** Drawn from the flag, dark enough to carry white text on the CTA pill. */
  accent: string;
}

export const COUNTRY_META: Record<CountryCode, CountryMetaData> = {
  it: { name: "Italy", endonym: "Italia", accent: "#007A3D" },
  ch: { name: "Switzerland", endonym: "Svizzera", accent: "#D52B1E" },
  de: { name: "Germany", endonym: "Deutschland", accent: "#8A6D1F" },
  gb: { name: "United Kingdom", endonym: "Great Britain", accent: "#012169" },
  kr: { name: "South Korea", endonym: "한국 · Hanguk", accent: "#0047A0" },
  tr: { name: "Türkiye", endonym: "Türkiye", accent: "#B01823" },
  us: { name: "United States", endonym: "United States", accent: "#0A3161" },
  ca: { name: "Canada", endonym: "Canada", accent: "#A5112A" },
  au: { name: "Australia", endonym: "Australia", accent: "#00247D" },
  at: { name: "Austria", endonym: "Österreich", accent: "#C8102E" },
  pl: { name: "Poland", endonym: "Polska", accent: "#B01D3C" },
  hu: { name: "Hungary", endonym: "Magyarország", accent: "#3F6647" },
  cn: { name: "China", endonym: "中国 · Zhongguo", accent: "#B8210D" },
  jp: { name: "Japan", endonym: "日本 · Nihon", accent: "#BC002D" },
  nl: { name: "Netherlands", endonym: "Nederland", accent: "#21468B" },
  fr: { name: "France", endonym: "France", accent: "#002395" },
  es: { name: "Spain", endonym: "España", accent: "#AA151B" },
  ie: { name: "Ireland", endonym: "Éire", accent: "#0E7A4C" },
  cz: { name: "Czechia", endonym: "Česko", accent: "#11457E" },
  lv: { name: "Latvia", endonym: "Latvija", accent: "#8E2A32" },
  lt: { name: "Lithuania", endonym: "Lietuva", accent: "#046A38" },
  ae: { name: "United Arab Emirates", endonym: "الإمارات · al-Imarat", accent: "#00732F" },
  no: { name: "Norway", endonym: "Norge", accent: "#BA0C2F" },
  se: { name: "Sweden", endonym: "Sverige", accent: "#006AA7" },
  hk: { name: "Hong Kong", endonym: "香港", accent: "#DE2910" },
  tw: { name: "Taiwan", endonym: "臺灣", accent: "#000095" },
  nz: { name: "New Zealand", endonym: "Aotearoa", accent: "#00247D" },
  fi: { name: "Finland", endonym: "Suomi", accent: "#003580" },
  my: { name: "Malaysia", endonym: "Malaysia", accent: "#010066" },
};

/**
 * The narrowing a validator wants. `s in COUNTRY_META` is the whole test —
 * written here once so no caller is tempted to reach for the client module's
 * `COUNTRIES` to ask the same question.
 */
export function isCountryCode(s: string): s is CountryCode {
  return s in COUNTRY_META;
}
