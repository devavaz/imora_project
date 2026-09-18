import type { SharedResult } from "@/lib/share/types";

/**
 * The sample cards the preview draws.
 *
 * A fixed list, indexed by position, because the image route renders whatever
 * is here onto Imora letterhead and a `?name=`/`?band=` version would be a
 * public forgery tool — the exact thing `lib/share/server.ts` is built to
 * prevent, handed back through a design page.
 *
 * The set is chosen to cover what actually varies: whether there is a name,
 * whether there is a band, every accent branch, and the two cases that
 * historically broke — a named card (two text nodes, which Satori rejects
 * without an explicit display mode) and a long name against a long test label.
 */

export type PreviewVariant = {
  label: string;
  /** What this variant is here to prove. */
  note: string;
  /** null renders the revoked-token fallback. */
  result: SharedResult | null;
};

const base: SharedResult = {
  token: "SAMPLE23456789",
  ownerUid: "sample",
  inviteCode: "ABC234",
  module: "reading",
  band: 7.5,
  correct: 34,
  total: 40,
  testLabel: "Cambridge 19 · Test 3",
  moduleLabel: "Academic Reading",
  name: "Aziza",
  createdAt: "2026-09-16T10:00:00.000Z",
  views: 0,
};

const of = (over: Partial<SharedResult>): SharedResult => ({ ...base, ...over });

export const PREVIEW_VARIANTS: readonly PreviewVariant[] = [
  {
    label: "Named · Band 7.5",
    note: "The common case. This is the variant that used to fail to render at all — `{name} scored` is two text nodes, and Satori throws on a div with more than one child and no display mode. The unnamed card below rendered fine throughout, which is how it went unnoticed.",
    result: of({}),
  },
  {
    label: "Unnamed · Band 7.5",
    note: "What a learner who turned the name toggle off publishes. The card leads with the result instead of reaching for a substitute — 'An Imora learner' is a phrase nobody says.",
    result: of({ name: "" }),
  },
  {
    label: "Named · Band 9.0",
    note: "Top of the `high` accent band.",
    result: of({ band: 9, correct: 40, total: 40, name: "Jasur" }),
  },
  {
    label: "Named · Band 6.5",
    note: "The `good` accent — 6.5 sits between the common university requirement and the common floor.",
    result: of({ band: 6.5, correct: 27, total: 40, name: "Malika" }),
  },
  {
    label: "Named · Band 6.0",
    note: "The `fair` accent.",
    result: of({ band: 6, correct: 23, total: 40, name: "Sardor" }),
  },
  {
    label: "Named · Band 4.5",
    note: "The `base` accent. Nothing on the card congratulates or consoles — it states the result and names the paper, and the reader's friends supply the reaction. A card that said 'Amazing work!!' here is one a learner deletes instead of sending.",
    result: of({ band: 4.5, correct: 14, total: 40, name: "Dilnoza" }),
  },
  {
    label: "No band · 11 / 13",
    note: "A restricted sitting. A band is a conversion of the whole 40-question paper, so one passage cannot produce one — the score report prints an em dash there and is right to. A *card* that does is a broken image in a chat, so the fraction is promoted to the hero. The accent follows accuracy here, because the fraction is this card's whole result; banding it on the absent band painted an 11-of-13 grey, which reads as disabled.",
    result: of({
      band: null,
      correct: 11,
      total: 13,
      name: "",
      module: "listening",
      moduleLabel: "Listening · Section 3",
    }),
  },
  {
    label: "Long name, long labels",
    note: "Satori does not wrap or clip the way CSS does. This variant is here so an overflow shows up on a design page instead of in somebody's group chat.",
    result: of({
      name: "Abdurakhmonov",
      testLabel: "Cambridge IELTS 19 Academic · Test 3 · Reading Passage 2",
      moduleLabel: "Academic Reading (restricted sitting)",
    }),
  },
  {
    label: "Revoked or unknown link",
    note: "A card whose owner took it down. It still has to be an image: a chat that already cached the preview re-fetches it, and a 404 there turns a card somebody sent into a broken rectangle beside their message.",
    result: null,
  },
];
