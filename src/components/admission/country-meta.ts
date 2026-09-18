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
  | "my"
  | "sg"
  | "dk"
  | "be"
  | "sa"
  | "qa";

export interface CountryMetaData {
  /** English name — the card headline. */
  name: string;
  /** The country's own name for itself. The card's quiet authenticity tell. */
  endonym: string;
  /** Drawn from the flag, dark enough to carry white text on the CTA pill. */
  accent: string;
  /**
   * The flag's own colours, in the order the flag reads them.
   *
   * Taken from the drawn flags in `country-flags.tsx`, so the two cannot
   * disagree about what colour Italy is. It exists for the destination-plate
   * brief (`scripts/admission/DESTINATIONS.md`), which tells the image model
   * to paint each plate in nothing but these — that is what makes the artwork
   * and the card it sits on read as one object rather than a picture dropped
   * onto an unrelated ground.
   */
  flag: string[];
  /**
   * The second flag colour, and the one the card's sky fades *into*.
   *
   * `accent` sets the top of the sky and the ink; this sets the bottom. So
   * every destination card carries two of its flag's colours rather than one
   * hue at two strengths, which is the whole of "match the card to the flag".
   *
   * Why the *second* colour and not the first: because the first is already
   * `accent`, and because doing it the other way round was tried and is worse.
   * Deriving the sky from the flag's secondary colour outright turns 19 of the
   * 29 skies pale red — flags are overwhelmingly red, so a shelf keyed on that
   * colour is a wall of pink. Keeping `accent` (each country's *distinctive*
   * colour) at the top preserves the spread — navy, green, gold, red — and the
   * second colour arrives underneath it where it reads as a flag pairing
   * rather than as the whole card.
   *
   * A two-colour flag names its own colour here. That is not a special case:
   * Switzerland is red and white, and the white is the paper.
   */
  wash: string;
}

export const COUNTRY_META: Record<CountryCode, CountryMetaData> = {
  it: {
    name: "Italy",
    endonym: "Italia",
    accent: "#007A3D",
    flag: ["#008C45", "#FFFFFF", "#CD212A"],
    wash: "#CD212A",
  },
  ch: {
    name: "Switzerland",
    endonym: "Svizzera",
    accent: "#D52B1E",
    flag: ["#D52B1E", "#FFFFFF"],
    wash: "#D52B1E",
  },
  de: {
    name: "Germany",
    endonym: "Deutschland",
    accent: "#8A6D1F",
    flag: ["#000000", "#DD0000", "#FFCE00"],
    wash: "#DD0000",
  },
  gb: {
    name: "United Kingdom",
    endonym: "Great Britain",
    accent: "#012169",
    flag: ["#012169", "#FFFFFF", "#C8102E"],
    wash: "#C8102E",
  },
  kr: {
    name: "South Korea",
    endonym: "한국 · Hanguk",
    accent: "#0047A0",
    flag: ["#FFFFFF", "#CD2E3A", "#0047A0", "#000000"],
    wash: "#CD2E3A",
  },
  tr: {
    name: "Türkiye",
    endonym: "Türkiye",
    accent: "#B01823",
    flag: ["#E30A17", "#FFFFFF"],
    wash: "#E30A17",
  },
  us: {
    name: "United States",
    endonym: "United States",
    accent: "#0A3161",
    flag: ["#B31942", "#FFFFFF", "#0A3161"],
    wash: "#B31942",
  },
  ca: {
    name: "Canada",
    endonym: "Canada",
    accent: "#A5112A",
    flag: ["#D80621", "#FFFFFF"],
    wash: "#D80621",
  },
  au: {
    name: "Australia",
    endonym: "Australia",
    accent: "#00247D",
    flag: ["#00247D", "#FFFFFF", "#C8102E"],
    wash: "#C8102E",
  },
  at: {
    name: "Austria",
    endonym: "Österreich",
    accent: "#C8102E",
    flag: ["#ED2939", "#FFFFFF"],
    wash: "#ED2939",
  },
  pl: {
    name: "Poland",
    endonym: "Polska",
    accent: "#B01D3C",
    flag: ["#FFFFFF", "#DC143C"],
    wash: "#DC143C",
  },
  hu: {
    name: "Hungary",
    endonym: "Magyarország",
    accent: "#3F6647",
    flag: ["#CD2A3E", "#FFFFFF", "#436F4D"],
    wash: "#CD2A3E",
  },
  cn: {
    name: "China",
    endonym: "中国 · Zhongguo",
    accent: "#B8210D",
    flag: ["#DE2910", "#FFDE00"],
    wash: "#FFDE00",
  },
  jp: {
    name: "Japan",
    endonym: "日本 · Nihon",
    accent: "#BC002D",
    flag: ["#FFFFFF", "#BC002D"],
    wash: "#BC002D",
  },
  nl: {
    name: "Netherlands",
    endonym: "Nederland",
    accent: "#21468B",
    flag: ["#AE1C28", "#FFFFFF", "#21468B"],
    wash: "#AE1C28",
  },
  fr: {
    name: "France",
    endonym: "France",
    accent: "#002395",
    flag: ["#002395", "#FFFFFF", "#ED2939"],
    wash: "#ED2939",
  },
  es: {
    name: "Spain",
    endonym: "España",
    accent: "#AA151B",
    flag: ["#AA151B", "#F1BF00"],
    wash: "#F1BF00",
  },
  ie: {
    name: "Ireland",
    endonym: "Éire",
    accent: "#0E7A4C",
    flag: ["#169B62", "#FFFFFF", "#FF883E"],
    wash: "#FF883E",
  },
  cz: {
    name: "Czechia",
    endonym: "Česko",
    accent: "#11457E",
    flag: ["#FFFFFF", "#D7141A", "#11457E"],
    wash: "#D7141A",
  },
  lv: {
    name: "Latvia",
    endonym: "Latvija",
    accent: "#8E2A32",
    flag: ["#9E3039", "#FFFFFF"],
    wash: "#9E3039",
  },
  lt: {
    name: "Lithuania",
    endonym: "Lietuva",
    accent: "#046A38",
    flag: ["#FDB913", "#006A44", "#C1272D"],
    wash: "#FDB913",
  },
  ae: {
    name: "United Arab Emirates",
    endonym: "الإمارات · al-Imarat",
    accent: "#00732F",
    flag: ["#FF0000", "#00732F", "#FFFFFF", "#000000"],
    wash: "#FF0000",
  },
  no: {
    name: "Norway",
    endonym: "Norge",
    accent: "#BA0C2F",
    flag: ["#BA0C2F", "#FFFFFF", "#00205B"],
    wash: "#00205B",
  },
  se: {
    name: "Sweden",
    endonym: "Sverige",
    accent: "#006AA7",
    flag: ["#006AA7", "#FECC00"],
    wash: "#FECC00",
  },
  hk: {
    name: "Hong Kong",
    endonym: "香港",
    accent: "#DE2910",
    flag: ["#DE2910", "#FFFFFF"],
    wash: "#DE2910",
  },
  tw: {
    name: "Taiwan",
    endonym: "臺灣",
    accent: "#000095",
    flag: ["#FE0000", "#000095", "#FFFFFF"],
    wash: "#FE0000",
  },
  nz: {
    name: "New Zealand",
    endonym: "Aotearoa",
    accent: "#00247D",
    flag: ["#00247D", "#FFFFFF", "#CC142B"],
    wash: "#CC142B",
  },
  fi: {
    name: "Finland",
    endonym: "Suomi",
    accent: "#003580",
    flag: ["#FFFFFF", "#003580"],
    wash: "#003580",
  },
  my: {
    name: "Malaysia",
    endonym: "Malaysia",
    accent: "#010066",
    flag: ["#CC0001", "#FFFFFF", "#010066", "#FFCC00"],
    wash: "#FFCC00",
  },
  sg: {
    name: "Singapore",
    endonym: "Singapore",
    accent: "#D41E2D",
    flag: ["#ED2939", "#FFFFFF"],
    wash: "#ED2939",
  },
  dk: {
    name: "Denmark",
    endonym: "Danmark",
    accent: "#C8102E",
    flag: ["#C8102E", "#FFFFFF"],
    wash: "#C8102E",
  },
  be: {
    name: "Belgium",
    endonym: "België · Belgique",
    accent: "#23201F",
    flag: ["#000000", "#FFD100", "#FF0F21"],
    wash: "#FF0F21",
  },
  sa: {
    name: "Saudi Arabia",
    endonym: "المملكة العربية السعودية · as-Su‘ūdiyya",
    accent: "#006C35",
    flag: ["#006C35", "#FFFFFF"],
    wash: "#006C35",
  },
  qa: {
    name: "Qatar",
    endonym: "قطر · Dawlat Qatar",
    accent: "#8A1538",
    flag: ["#8A1538", "#FFFFFF"],
    wash: "#8A1538",
  },

};

/**
 * The narrowing a validator wants. `s in COUNTRY_META` is the whole test —
 * written here once so no caller is tempted to reach for the client module's
 * `COUNTRIES` to ask the same question.
 */
export function isCountryCode(s: string): s is CountryCode {
  return s in COUNTRY_META;
}
