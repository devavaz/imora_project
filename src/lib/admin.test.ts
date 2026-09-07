import { describe, expect, it } from "vitest";
import { OWNER_EMAIL, isAdminUser, isOwner } from "./admin";

/**
 * The admin gate has one provable branch and one bootstrap branch, and the
 * whole point of the file is that they are not equally trusted. These tests
 * pin that asymmetry, because it is the kind of thing a later "simplification"
 * flattens back into a single `||`.
 */
describe("isAdminUser", () => {
  it("trusts the custom claim regardless of email", () => {
    // The claim can only have been written by the Admin SDK, so it stands on
    // its own — a Telegram account carries no email at all.
    expect(isAdminUser({ admin: true })).toBe(true);
    expect(isAdminUser({ admin: true, email: "someone@example.com" })).toBe(true);
    expect(isAdminUser({ admin: true, email: null })).toBe(true);
  });

  it("opens the bootstrap branch only for a verified owner email", () => {
    expect(isAdminUser({ email: OWNER_EMAIL, email_verified: true })).toBe(true);
    expect(isAdminUser({ email: OWNER_EMAIL.toUpperCase(), email_verified: true })).toBe(true);
  });

  it("refuses an unverified owner email", () => {
    // An `email` on a token is a claim about an address, not possession of it.
    expect(isAdminUser({ email: OWNER_EMAIL })).toBe(false);
    expect(isAdminUser({ email: OWNER_EMAIL, email_verified: false })).toBe(false);
    expect(isAdminUser({ email: OWNER_EMAIL, email_verified: "true" })).toBe(false);
  });

  it("refuses everyone else", () => {
    expect(isAdminUser(null)).toBe(false);
    expect(isAdminUser(undefined)).toBe(false);
    expect(isAdminUser({})).toBe(false);
    expect(isAdminUser({ email: "attacker@example.com", email_verified: true })).toBe(false);
    // Truthy-but-not-true must not pass: the check is `=== true` on purpose.
    expect(isAdminUser({ admin: "true" })).toBe(false);
    expect(isAdminUser({ admin: 1 })).toBe(false);
  });

  it("keeps a second admin off the email branch", () => {
    // The way to add an admin is the claim, not this list. If someone ever
    // pastes a second address into OWNER_EMAIL, this is what should go red.
    expect(isOwner("avazbek25@gachon.ac.kr")).toBe(false);
    expect(isAdminUser({ email: "avazbek25@gachon.ac.kr", email_verified: true })).toBe(false);
    expect(isAdminUser({ email: "avazbek25@gachon.ac.kr", admin: true })).toBe(true);
  });
});
