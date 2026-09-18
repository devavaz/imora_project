/**
 * Guards on share cards.
 *
 * The one that matters is `shareableFromRecent`: a card is social proof, and
 * the whole feature is worthless the moment a request body can put a band on
 * one. Everything else here is the wording and the token shape, both of which
 * are cheap to get subtly wrong and impossible to notice once published.
 */
import { describe, expect, it } from "vitest";

import {
  SHARE_ALPHABET,
  SHARE_TOKEN_LENGTH,
  isValidShareToken,
  makeShareToken,
  normalizeShareToken,
  shareUrl,
} from "./codes";
import {
  formatBand,
  shareAccent,
  shareAccentFor,
  shareCardCopy,
  shareCardDescription,
  shareCardOgTitle,
  shareCardTitle,
} from "./card";
import { parseSessionKey, shareableFromRecent } from "./server";
import type { SharedResult } from "./types";
import type { SessionFingerprint } from "@/lib/aggregates";

const card = (over: Partial<SharedResult> = {}): SharedResult => ({
  token: "ABCDEFGH23456X",
  ownerUid: "u1",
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
  ...over,
});

/* ------------------------------------------------------------------ */
/* Tokens                                                              */
/* ------------------------------------------------------------------ */

describe("share tokens", () => {
  it("are long enough that the space cannot be swept", () => {
    // 31^14 ≈ 2^69. The guard is against someone enumerating other people's
    // cards, so this length is the security property, not a style choice.
    expect(SHARE_TOKEN_LENGTH).toBeGreaterThanOrEqual(14);
    expect(Math.log2(SHARE_ALPHABET.length ** SHARE_TOKEN_LENGTH)).toBeGreaterThan(64);
  });

  it("carry no glyph that can be mistyped for another", () => {
    for (const ch of "01OIL") expect(SHARE_ALPHABET).not.toContain(ch);
  });

  it("mint and validate", () => {
    let seed = 0;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let i = 0; i < 50; i++) expect(isValidShareToken(makeShareToken(rand))).toBe(true);
  });

  it("reject anything that is not exactly the token shape", () => {
    expect(isValidShareToken("")).toBe(false);
    expect(isValidShareToken("ABC")).toBe(false);
    expect(isValidShareToken("ABCDEFGH23456X1")).toBe(false); // too long
    expect(isValidShareToken("ABCDEFGH23456O")).toBe(false); // letter not in alphabet
    expect(isValidShareToken("abcdefgh23456x")).toBe(false); // lower case
    expect(isValidShareToken("../../etc/pass")).toBe(false);
  });

  it("unwrap a pasted share URL rather than mangling it", () => {
    // The failure this mirrors is `normalizeInviteCode`'s: stripping
    // non-alphabet characters from a URL first yields a plausible-looking
    // token made of the letters in "https".
    expect(normalizeShareToken("https://imora.uz/s/ABCDEFGH23456X")).toBe("ABCDEFGH23456X");
    expect(normalizeShareToken("  abcdefgh23456x ")).toBe("ABCDEFGH23456X");
  });

  it("builds a link with exactly one slash", () => {
    expect(shareUrl("https://imora.uz/", "ABCDEFGH23456X")).toBe(
      "https://imora.uz/s/ABCDEFGH23456X",
    );
    expect(shareUrl("https://imora.uz", "ABCDEFGH23456X")).toBe(
      "https://imora.uz/s/ABCDEFGH23456X",
    );
  });
});

/* ------------------------------------------------------------------ */
/* The wording                                                         */
/* ------------------------------------------------------------------ */

describe("card copy", () => {
  it("sets a band to one decimal, always", () => {
    // "7" reads as a rounded-off 7-point-something; "7.0" reads as the band.
    expect(formatBand(7)).toBe("7.0");
    expect(formatBand(6.5)).toBe("6.5");
  });

  it("leads with the band, with the fraction as its evidence", () => {
    const copy = shareCardCopy(card());
    expect(copy.hero).toBe("7.5");
    expect(copy.heroLabel).toBe("Band");
    expect(copy.sub).toContain("34/40");
  });

  it("never makes the hero an em dash when there is no band", () => {
    // A restricted sitting has no band. The score report prints "—" there and
    // is right to; a *card* that does is a broken image in a group chat.
    const copy = shareCardCopy(card({ band: null, correct: 11, total: 13 }));
    expect(copy.hero).toBe("11/13");
    expect(copy.heroLabel).toBe("Correct");
    expect(copy.hero).not.toContain("—");
  });

  it("omits the name when the sharer did not opt in", () => {
    expect(shareCardCopy(card({ name: "" })).who).toBe("");
    expect(shareCardTitle(card({ name: "" }))).not.toContain("scored");
  });

  it("names the sharer in the title when they did", () => {
    expect(shareCardTitle(card())).toBe("Aziza scored Band 7.5");
  });

  it("keeps the brand out of the page title and in the og title", () => {
    // The root layout appends "| Imora". A page title carrying the brand as
    // well renders "… — Imora | Imora"; the OG title has no template around
    // it and does need the brand.
    expect(shareCardTitle(card())).not.toContain("Imora");
    expect(shareCardOgTitle(card())).toBe("Aziza scored Band 7.5 — Imora");
  });

  it("titles an unbanded card by what it actually has", () => {
    expect(shareCardTitle(card({ name: "", band: null, correct: 11, total: 13 }))).toContain(
      "11/13 correct",
    );
  });

  it("puts the offer in the description, where the reader is addressed", () => {
    const d = shareCardDescription(card(), 7);
    expect(d).toContain("7 days");
    expect(d).toContain("Cambridge 19");
  });

  it("congratulates nobody", () => {
    // Tone is a product decision that silently rots. "Amazing work!!" over a
    // band 5.5 is what makes a learner delete the card instead of sending it.
    for (const band of [4, 5.5, 6.5, 7, 8, 9]) {
      const copy = shareCardCopy(card({ band }));
      const all = `${copy.hero} ${copy.heroLabel} ${copy.sub}`;
      expect(all).not.toMatch(/amazing|great job|well done|congrat|!/i);
    }
  });
});

describe("accent", () => {
  it("bands by result so two cards in one chat do not look identical", () => {
    expect(shareAccent(8)).toBe("high");
    expect(shareAccent(7.5)).toBe("high");
    expect(shareAccent(7)).toBe("good");
    expect(shareAccent(6.5)).toBe("good");
    expect(shareAccent(6)).toBe("fair");
    expect(shareAccent(4)).toBe("base");
  });

  it("falls back to the neutral accent with no band and no accuracy", () => {
    expect(shareAccent(null)).toBe("base");
  });

  it("follows accuracy when there is no band to follow", () => {
    // A restricted sitting has no band. Painting it grey hands a learner who
    // got 11 of 13 a card that reads as disabled — not a thing anyone sends.
    expect(shareAccent(null, 12 / 13)).toBe("high");
    expect(shareAccent(null, 11 / 13)).toBe("good"); // 84.6% — just under high
    expect(shareAccent(null, 0.72)).toBe("good");
    expect(shareAccent(null, 0.6)).toBe("fair");
    expect(shareAccent(null, 0.3)).toBe("base");
  });

  it("reads the right measure off a whole card", () => {
    expect(shareAccentFor(card({ band: 8 }))).toBe("high");
    expect(shareAccentFor(card({ band: null, correct: 11, total: 13 }))).toBe("good");
    expect(shareAccentFor(card({ band: null, correct: 4, total: 13 }))).toBe("base");
    // Never divides by zero into NaN.
    expect(shareAccentFor(card({ band: null, correct: 0, total: 0 }))).toBe("base");
  });
});

/* ------------------------------------------------------------------ */
/* The part that stops a forged card                                   */
/* ------------------------------------------------------------------ */

describe("session keys", () => {
  it("parse the three-part shape the server mints", () => {
    expect(parseSessionKey("reading:cambridge-19/test-3:full")).toEqual({
      module: "reading",
      source: "cambridge-19/test-3",
      activityType: "full",
    });
    expect(parseSessionKey("listening:cambridge-14/test-1:section-2")).toEqual({
      module: "listening",
      source: "cambridge-14/test-1",
      activityType: "section-2",
    });
  });

  it("split on the first and last colon, so a source may contain one", () => {
    expect(parseSessionKey("reading:road:to:ielts/test-1:full")?.source).toBe(
      "road:to:ielts/test-1",
    );
  });

  it("refuse anything that is not a module this feature serves", () => {
    expect(parseSessionKey("writing:x/test-1:full")).toBeNull();
    expect(parseSessionKey("speaking:x/test-1:full")).toBeNull();
    expect(parseSessionKey("reading")).toBeNull();
    expect(parseSessionKey("reading:full")).toBeNull();
    expect(parseSessionKey(":a:b")).toBeNull();
    expect(parseSessionKey(null)).toBeNull();
    expect(parseSessionKey(123)).toBeNull();
    expect(parseSessionKey("r".repeat(400))).toBeNull();
  });
});

describe("shareableFromRecent — the anti-forgery rule", () => {
  const sessions: SessionFingerprint[] = [
    {
      module: "reading",
      source: "cambridge-19/test-3",
      activity_type: "full",
      correct_count: 34,
      total_questions: 40,
      band_estimate: 7.5,
      completed_at: "2026-09-16T10:00:00.000Z",
    },
    {
      module: "listening",
      source: "cambridge-14/test-1",
      activity_type: "section-2",
      correct_count: 8,
      total_questions: 10,
      completed_at: "2026-09-15T10:00:00.000Z",
    },
  ];
  const labels = { moduleLabel: "Academic Reading", testLabel: "Cambridge 19 · Test 3" };

  it("takes every figure from the stored session, never from the caller", () => {
    const out = shareableFromRecent(
      sessions,
      { module: "reading", source: "cambridge-19/test-3", activityType: "full" },
      labels,
    );
    expect(out).toMatchObject({ band: 7.5, correct: 34, total: 40 });
  });

  it("mints nothing for a session this account never sat", () => {
    // The forgery attempt: a well-formed key for a paper that is not in the
    // learner's own recent-sessions document.
    expect(
      shareableFromRecent(
        sessions,
        { module: "reading", source: "cambridge-19/test-4", activityType: "full" },
        labels,
      ),
    ).toBeNull();
  });

  it("mints nothing from an empty history", () => {
    expect(
      shareableFromRecent(
        [],
        { module: "reading", source: "cambridge-19/test-3", activityType: "full" },
        labels,
      ),
    ).toBeNull();
  });

  it("distinguishes a restricted sitting from the full paper", () => {
    // Same book and test, different activity type — sharing "full" must not
    // match a single section's row and inherit its numbers.
    expect(
      shareableFromRecent(
        sessions,
        { module: "listening", source: "cambridge-14/test-1", activityType: "full" },
        labels,
      ),
    ).toBeNull();
  });

  it("carries no band when the session had none", () => {
    const out = shareableFromRecent(
      sessions,
      { module: "listening", source: "cambridge-14/test-1", activityType: "section-2" },
      labels,
    );
    expect(out?.band).toBeNull();
    expect(out?.correct).toBe(8);
  });

  it("refuses an abandoned session", () => {
    // `incomplete` rows are excluded from accuracy aggregates for the same
    // reason they must not become a card: they are not a result.
    const abandoned: SessionFingerprint[] = [{ ...sessions[0], incomplete: true }];
    expect(
      shareableFromRecent(
        abandoned,
        { module: "reading", source: "cambridge-19/test-3", activityType: "full" },
        labels,
      ),
    ).toBeNull();
  });

  it("refuses a row whose numbers are not a score", () => {
    const corrupt: SessionFingerprint[] = [
      { ...sessions[0], correct_count: 99, total_questions: 40 },
    ];
    expect(
      shareableFromRecent(
        corrupt,
        { module: "reading", source: "cambridge-19/test-3", activityType: "full" },
        labels,
      ),
    ).toBeNull();
  });

  it("drops a band outside the IELTS scale rather than printing it", () => {
    const corrupt: SessionFingerprint[] = [{ ...sessions[0], band_estimate: 42 }];
    const out = shareableFromRecent(
      corrupt,
      { module: "reading", source: "cambridge-19/test-3", activityType: "full" },
      labels,
    );
    expect(out?.band).toBeNull();
    expect(out?.correct).toBe(34);
  });

  it("shares the newest attempt when the same paper was sat twice", () => {
    const retaken: SessionFingerprint[] = [
      { ...sessions[0], correct_count: 38, band_estimate: 8.5 },
      ...sessions,
    ];
    const out = shareableFromRecent(
      retaken,
      { module: "reading", source: "cambridge-19/test-3", activityType: "full" },
      labels,
    );
    expect(out?.band).toBe(8.5);
  });
});
