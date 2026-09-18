/**
 * What a share card says. Pure — the only import is the shape it reads.
 *
 * Three surfaces render from this and they must not drift: the OG image a
 * Telegram preview shows, the public page a reader lands on, and the
 * `<title>`/`og:description` a crawler reads. Putting the words in one tested
 * module is what stops the picture and the page from claiming different
 * things about the same result.
 *
 * The rules the wording follows, each of which is a way the first cut was
 * wrong:
 *
 * **The hero is whatever number actually exists.** A restricted sitting has
 * no band — a band is a conversion of the whole 40-question paper — and the
 * score report prints an em dash there, correctly, because the reader knows
 * what they sat. A *card* that stamps "—" where the number goes is not a
 * brag, it is a broken image in a group chat. So a paper with no band leads
 * with the fraction, which is a real achievement and reads as one.
 *
 * **Nothing congratulates.** "Amazing work!!" over a band 5.5 is the tone that
 * makes a learner delete the card rather than send it. The card states the
 * result and names the paper; the reader's friends supply the reaction.
 *
 * **The accuracy is always present, and always honest.** A band with no
 * fraction beside it invites the suspicion that the band is invented. The
 * fraction is the evidence.
 */

import type { SharedResult } from "./types";

/** The three strings the image and the page both set in the same places. */
export type ShareCardCopy = {
  /** The large figure. "8.0" or "34/40". */
  hero: string;
  /** What the figure is. "Band" or "Correct". */
  heroLabel: string;
  /** The line under the figure — always the evidence, never a compliment. */
  sub: string;
  /** Who, when they chose to be named. "" otherwise. */
  who: string;
};

/**
 * Bands are printed to one decimal place, always.
 *
 * IELTS bands are half-integers and "7" reads as a rounded-off 7-point-
 * something; "7.0" reads as the reported band, which is what it is. This is
 * the same reason the score report sets the band with tabular figures.
 */
export function formatBand(band: number): string {
  return band.toFixed(1);
}

export function shareCardCopy(result: SharedResult): ShareCardCopy {
  const fraction = `${result.correct}/${result.total}`;
  const who = result.name.trim();

  if (result.band === null) {
    return {
      hero: fraction,
      heroLabel: "Correct",
      sub: `${result.moduleLabel} · ${result.testLabel}`,
      who,
    };
  }

  return {
    hero: formatBand(result.band),
    heroLabel: "Band",
    sub: `${fraction} · ${result.moduleLabel} · ${result.testLabel}`,
    who,
  };
}

/**
 * The accent the card is drawn in.
 *
 * Banded by result rather than one brand colour, because a wall of identical
 * cards in a group chat is a wall of identical cards — the colour is the only
 * thing that tells two of them apart at thumbnail size. The thresholds are the
 * ones the product already treats as meaningful: 7 is the common university
 * requirement, 6 the common floor, and 6.5 sits between them.
 *
 * Returned as a token, not a hex: the page resolves it through the app's own
 * CSS variables, and the OG image — which cannot read a stylesheet — has its
 * own table keyed on the same token. One name, two renderers.
 */
export type ShareAccent = "high" | "good" | "fair" | "base";

/**
 * `accuracy` (0-1) is the fallback for a card with no band, and it is not a
 * nicety. Banding on `band === null → "base"` painted a restricted sitting
 * grey — so a learner who got 11 of 13 on a passage was handed a card that
 * reads as disabled, or as a failure, which is not a thing anybody sends to
 * their friends. The fraction is that card's whole result, so it is what the
 * colour should follow. The thresholds are the raw-score neighbourhoods the
 * band conversion puts at the same places.
 */
export function shareAccent(band: number | null, accuracy?: number): ShareAccent {
  if (band === null) {
    if (accuracy === undefined || !Number.isFinite(accuracy)) return "base";
    if (accuracy >= 0.85) return "high";
    if (accuracy >= 0.7) return "good";
    if (accuracy >= 0.55) return "fair";
    return "base";
  }
  if (band >= 7.5) return "high";
  if (band >= 6.5) return "good";
  if (band >= 5.5) return "fair";
  return "base";
}

/** The accent for a whole card, reading the right measure for its kind. */
export function shareAccentFor(result: SharedResult): ShareAccent {
  return shareAccent(result.band, result.total > 0 ? result.correct / result.total : undefined);
}

/**
 * The page `<title>`, **without the brand**.
 *
 * The root layout carries `template: "%s | Imora"`, so a title that names the
 * brand itself renders as "… — Imora | Imora". The brand belongs on the
 * `og:title` instead, where the string stands alone in a chat preview with no
 * template around it — which is what `shareCardOgTitle` is for.
 *
 * Named when the sharer opted in, because a name is what makes a link from a
 * friend read as from a friend rather than as an ad. Unnamed cards stay
 * truthful rather than reaching for a substitute: "An Imora learner" is a
 * phrase nobody says, so the unnamed form simply leads with the result.
 */
export function shareCardTitle(result: SharedResult): string {
  const { hero, heroLabel } = shareCardCopy(result);
  const figure = heroLabel === "Band" ? `Band ${hero}` : `${hero} correct`;
  const who = result.name.trim();
  return who ? `${who} scored ${figure}` : `${figure} on IELTS ${titleModule(result)}`;
}

/** `og:title` — the same line, brand included, because nothing appends it here. */
export function shareCardOgTitle(result: SharedResult): string {
  return `${shareCardTitle(result)} — Imora`;
}

function titleModule(result: SharedResult): string {
  return result.module === "reading" ? "Reading" : "Listening";
}

/**
 * `og:description` — the line under the preview in a chat.
 *
 * It is the only place on the card that addresses the reader rather than
 * describing the sharer, so it is where the offer goes. It states the trial in
 * days because that is the thing being offered; the code itself is in the
 * link and does not need saying twice.
 */
export function shareCardDescription(result: SharedResult, trialDays: number): string {
  const { sub } = shareCardCopy(result);
  return `${sub}. Practise the same papers on Imora — ${trialDays} days of Pro free through this link.`;
}
