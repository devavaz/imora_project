import { describe, expect, it } from "vitest";
import {
  INVITE_ALPHABET,
  INVITE_CODE_LENGTH,
  inviteShareUrl,
  isValidInviteCode,
  makeInviteCode,
  normalizeInviteCode,
} from "./codes";

describe("the alphabet", () => {
  it("excludes every glyph pair that survives a voice note badly", () => {
    for (const ch of ["0", "O", "1", "I", "L"]) {
      expect(INVITE_ALPHABET).not.toContain(ch);
    }
  });
});

describe("normalizeInviteCode", () => {
  it("takes a bare code in any case", () => {
    expect(normalizeInviteCode("abc234")).toBe("ABC234");
    expect(normalizeInviteCode("  ABC234  ")).toBe("ABC234");
  });

  it("unwraps a pasted share link instead of eating the URL", () => {
    // The regression this guards: stripping non-alphabet characters first
    // turns the URL into "HTTPSI" — six valid characters belonging to nobody.
    expect(normalizeInviteCode("https://imora.uz/?invite=ABC234")).toBe("ABC234");
    expect(normalizeInviteCode("https://imora.uz/?invite=ABC234&ref=X")).toBe("ABC234");
    expect(normalizeInviteCode("https://imora.uz/home?x=1&invite=ABC234#top")).toBe(
      "ABC234",
    );
  });

  it("drops characters no code can contain", () => {
    expect(normalizeInviteCode("ABC-234")).toBe("ABC234");
    expect(normalizeInviteCode("ABCO234")).toBe("ABC234");
  });

  it("is empty for nothing usable", () => {
    expect(normalizeInviteCode("")).toBe("");
    expect(normalizeInviteCode(null)).toBe("");
    expect(normalizeInviteCode("!!!")).toBe("");
    expect(normalizeInviteCode("OIL")).toBe("");
  });
});

describe("isValidInviteCode", () => {
  it("accepts exactly six alphabet characters", () => {
    expect(isValidInviteCode("ABC234")).toBe(true);
    expect(isValidInviteCode("ABC23")).toBe(false);
    expect(isValidInviteCode("ABC2345")).toBe(false);
    expect(isValidInviteCode("abc234")).toBe(false);
    expect(isValidInviteCode("ABC0I4")).toBe(false);
  });

  it("accepts everything makeInviteCode can produce", () => {
    // Sweep the whole alphabet through each position rather than trusting a
    // handful of random draws.
    for (let i = 0; i < INVITE_ALPHABET.length; i++) {
      const code = makeInviteCode(() => i / INVITE_ALPHABET.length);
      expect(code).toHaveLength(INVITE_CODE_LENGTH);
      expect(isValidInviteCode(code)).toBe(true);
    }
  });

  it("round-trips: a generated code normalizes to itself", () => {
    for (let i = 0; i < 200; i++) {
      const code = makeInviteCode();
      expect(normalizeInviteCode(code)).toBe(code);
    }
  });
});

describe("inviteShareUrl", () => {
  it("builds a link normalizeInviteCode can read back", () => {
    const url = inviteShareUrl("https://imora.uz", "ABC234");
    expect(url).toBe("https://imora.uz/?invite=ABC234");
    expect(normalizeInviteCode(url)).toBe("ABC234");
  });

  it("does not double the slash on an origin that has one", () => {
    expect(inviteShareUrl("https://imora.uz/", "ABC234")).toBe(
      "https://imora.uz/?invite=ABC234",
    );
  });
});
