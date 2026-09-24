/**
 * The attribution line printed under a reading passage.
 *
 * Only a source that was actually used is named. A passage written for Imora
 * carries `source: "original"` and prints nothing — before
 * `drills:repair-sources` ran, 624 such passages said "Adapted from
 * Theconversation" over URLs that 404ed or opened unrelated articles.
 */

const PROVIDERS: Record<string, string> = {
  wikipedia: "Wikipedia",
  wikivoyage: "Wikivoyage",
  nasa: "NASA",
  "nasa-esa": "NASA",
  noaa: "NOAA",
  usgs: "USGS",
  nps: "the US National Park Service",
  nih: "the NIH",
  ncbi: "the NIH",
  esa: "ESA",
  plos: "PLOS",
  openstax: "OpenStax",
  smithsonian: "Smithsonian",
  smithsonianmag: "Smithsonian Magazine",
  si: "the Smithsonian",
  "si.edu": "the Smithsonian",
  scholarpedia: "Scholarpedia",
  ourworldindata: "Our World in Data",
  genome: "NHGRI",
  theconversation: "The Conversation",
  csiro: "CSIRO",
  eol: "the Encyclopedia of Life",
};

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export function formatDrillSource(src: string | null | undefined): string {
  const s = src?.trim();
  if (!s || s.toLowerCase() === "original") return "";

  // "ai-gen:<provider>:<url>:<date>" — a passage adapted from a checked page.
  if (s.startsWith("ai-gen:")) {
    const provider = s.slice("ai-gen:".length).split(":")[0].trim().toLowerCase();
    if (!provider) return "";
    return `Adapted from ${PROVIDERS[provider] ?? titleCase(provider.replace(/[-_]+/g, " "))}`;
  }

  // "wikipedia/Space_debris" — the generator's own form, with the article.
  const m = /^(wikipedia|wikivoyage)\/(.+)$/i.exec(s);
  if (m) {
    const site = PROVIDERS[m[1].toLowerCase()];
    return `Adapted from ${site}: ${m[2].replace(/_/g, " ")}`;
  }

  return s;
}
