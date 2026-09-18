/**
 * Renders the share card for real, in every variant.
 *
 * This exists because of one bug class that nothing else can see. Satori — the
 * renderer behind `next/og` — throws at render time on any element with more
 * than one child that does not declare a display mode:
 *
 *     Expected <div> to have explicit "display: flex" or "display: none"
 *     if it has more than one child node.
 *
 * `{name} scored` is two children. So the *named* card threw and the unnamed
 * one, which omits that line, rendered perfectly — which means a typecheck, a
 * lint, a build and a manual look at an anonymous card all pass while every
 * card a learner actually publishes 500s. In a chat that is a bare link with
 * no preview, and the only person who would ever notice is the learner whose
 * share did not work.
 *
 * A type cannot catch it (the JSX is valid), so the guard has to be a real
 * render. It is slow by this suite's standards — a few hundred ms per image —
 * and worth it for the one surface the whole feature is.
 */
import { ImageResponse } from "next/og";
import { describe, expect, it } from "vitest";

import { SHARE_CARD_SIZE, shareCardElement, shareCardFallbackElement } from "./card-image";
import type { SharedResult } from "./types";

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

/** Render to PNG bytes, surfacing whatever Satori threw rather than a timeout. */
async function render(element: React.ReactElement): Promise<Buffer> {
  const res = new ImageResponse(element, SHARE_CARD_SIZE);
  return Buffer.from(await res.arrayBuffer());
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

function expectPng(bytes: Buffer) {
  expect(bytes.subarray(0, 4)).toEqual(PNG_MAGIC);
  // A card that rendered but drew nothing would still be a valid PNG. The
  // real ones come out around 12KB; anything tiny means an empty canvas.
  expect(bytes.byteLength).toBeGreaterThan(3000);
}

describe("the share card renders", () => {
  it("named, with a band", async () => {
    // The variant that was broken: `{name} scored` is two child nodes.
    expectPng(await render(shareCardElement(card())));
  }, 30_000);

  it("unnamed, with a band", async () => {
    expectPng(await render(shareCardElement(card({ name: "" }))));
  }, 30_000);

  it("named, with no band (a restricted sitting)", async () => {
    expectPng(await render(shareCardElement(card({ band: null, correct: 11, total: 13 }))));
  }, 30_000);

  it("unnamed, with no band", async () => {
    expectPng(
      await render(shareCardElement(card({ name: "", band: null, correct: 11, total: 13 }))),
    );
  }, 30_000);

  it("at every accent, since each takes a different branch of the colour table", async () => {
    for (const band of [9, 7.5, 7, 6.5, 6, 4]) {
      expectPng(await render(shareCardElement(card({ band }))));
    }
  }, 60_000);

  it("with a long name and a long test label, without throwing", async () => {
    // Satori does not clip; an overflowing card is a design problem, but a
    // *throwing* one is a broken preview. This asserts only the second.
    expectPng(
      await render(
        shareCardElement(
          card({
            name: "Abdurakhmonov",
            testLabel: "Cambridge IELTS 19 Academic · Test 3 · Reading Passage 2",
            moduleLabel: "Academic Reading (restricted sitting)",
          }),
        ),
      ),
    );
  }, 30_000);

  it("the revoked-token fallback", async () => {
    expectPng(await render(shareCardFallbackElement()));
  }, 30_000);
});
