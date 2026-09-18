/**
 * A shared result — the card a learner publishes after a scored paper.
 *
 * Pure types, no imports, so the card renderer, the OG image, the API route
 * and the tests all agree on one shape.
 *
 * **Every figure here was written by the server, never by the browser.** The
 * card is social proof: "Imora says this person scored band 8" is worth
 * nothing the moment anybody can mint one. `createSharedResult` reads the
 * numbers out of the learner's own `aggregates/recent` document — the
 * materialised view `writePracticeSession` writes inside its transaction —
 * rather than off the request body, so a forged POST finds no matching
 * session and mints nothing. Same reasoning as `grade-band-receipt.ts`: the
 * band is not the problem, the band *travelling through the browser* is.
 */

/** Which paper produced the card. Drills and graded writing come later. */
export type SharedResultModule = "reading" | "listening";

export type SharedResult = {
  /** URL segment: `/s/<token>`. Unguessable — see `codes.ts`. */
  token: string;
  ownerUid: string;
  /**
   * The inviter's code, frozen at creation.
   *
   * Frozen rather than resolved on read for two reasons: the card is a
   * durable public object and its call to action must not change under a
   * reader who already opened it, and reading it live would put an extra
   * document read on a page whose whole job is to load fast for a stranger
   * following a link from a group chat.
   */
  inviteCode: string;
  module: SharedResultModule;
  /**
   * `null` on a restricted sitting. A band is a conversion of the whole
   * 40-question paper, so one passage cannot produce one — the card leads
   * with the raw fraction instead of stamping an em dash where the number
   * should be.
   */
  band: number | null;
  correct: number;
  total: number;
  /** "Cambridge 19 · Test 3" */
  testLabel: string;
  /** "Academic Reading" / "Listening · Section 3" */
  moduleLabel: string;
  /**
   * The sharer's first name, or `""` when they chose not to be named.
   *
   * Taken from their profile on the server, never from the request: a name in
   * the body would let anyone publish a card under somebody else's name. The
   * toggle sits in the share sheet where they can see what they are about to
   * publish before they publish it.
   */
  name: string;
  createdAt: string;
  /** Opens of the public page. The only way to know the loop actually runs. */
  views: number;
};

/** What `POST /api/share/result` hands back. */
export type SharedResultLink = {
  token: string;
  /** Absolute, ready to paste into Telegram. */
  url: string;
};
