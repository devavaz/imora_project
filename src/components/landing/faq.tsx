"use client";

import React from "react";
import { LANDING_FAQ } from "@/data/landing-faq";

/**
 * The five questions, visible — the last thing before the button.
 *
 * ── Why it is here at all ──────────────────────────────────────────────────
 * The page has shipped `FAQPage` JSON-LD since launch and has never shown a
 * single one of those answers to a reader; the only visible copy was on
 * `/pricing#faq`. `src/data/landing-faq.ts` carries the full reasoning. The
 * short version: markup for content the page does not display is a structured
 * data policy break, and it was buying nothing, because FAQ rich results were
 * retired for ordinary sites in 2023.
 *
 * The product reason is better than the compliance one. Everything above this
 * block makes a claim; this is the only block that answers an objection, and
 * objections are what stand between a reader and a signup. Which is why it
 * sits directly above the closing card and not, say, under the hero — you
 * answer "is it free" *after* someone wants the thing, never before.
 *
 * ── The shape ──────────────────────────────────────────────────────────────
 * One sheet, five ruled rows: the same white card the feature grid and the
 * closing block are cut from, split by hairlines the way the closing card's
 * ledger foot is. A grid of five cards would leave a ragged row, and a grid
 * that goes ragged on an odd count is a grid that will go ragged again the
 * next time someone adds a question.
 *
 * Question left, answer right, from `md`. That is a reference-document
 * layout rather than a marketing one, deliberately: a reader at this point on
 * the page is scanning for their own question, and a left column of short
 * bold lines is what makes scanning possible. Stacked below `md`, where two
 * columns would leave the answers about 20 characters wide.
 *
 * ── No link out of this block ──────────────────────────────────────────────
 * It carried a "still deciding? see what Free and Pro each include" line under
 * the sheet for about an hour. The closing card is the next thing on the page
 * and it now names the price and links `/pricing` itself, so the two sat a
 * screen apart saying the same thing — and the one up here was a second
 * outbound link competing with the primary action on the way to it. The last
 * question in the array is "Is Imora free to use?", which is the answer that
 * line was pointing at anyway.
 *
 * ── Not an accordion ───────────────────────────────────────────────────────
 * Five short answers do not need to be hidden, and every collapsed one is a
 * click between a reader and the thing keeping them from signing up. It also
 * keeps the visible-content question unarguable rather than merely defensible:
 * expandable text is allowed, present text needs no argument.
 */
export function LandingFaq() {
  return (
    <section id="faq" className="scroll-mt-16 bg-white py-16 sm:py-24">
      <div className="container-wide">
        <h2 className="mx-auto max-w-2xl text-center text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
          Questions people ask first
        </h2>

        {/* Same sheet, same slab. See the note over `FeatureCard` for why the
            base is a `box-shadow` and not a `border-bottom`, and why the
            colour has to be this heavy to read against white at all. */}
        <dl className="mx-auto mt-10 max-w-4xl overflow-hidden rounded-[26px] border border-neutral-200 bg-white px-7 shadow-[0_8px_0_#d3d6d1,0_20px_30px_-16px_rgba(12,23,17,0.22)] sm:px-14">
          {LANDING_FAQ.map((f, i) => (
            <div
              key={f.q}
              className={`py-7 sm:py-8 md:grid md:grid-cols-[minmax(0,13rem)_1fr] md:gap-8 lg:gap-10 ${
                i > 0 ? "border-t border-neutral-200" : ""
              }`}
            >
              <dt className="text-[16.5px] font-semibold leading-[1.35] tracking-[-0.01em] text-neutral-950">
                {f.q}
              </dt>
              {/* `text-pretty` rather than `text-balance`: these run to four
                  and five lines, and balancing a paragraph that long sets
                  every line to the same short measure. */}
              <dd className="mt-2.5 text-pretty text-[15px] leading-[1.62] text-neutral-600 md:mt-0">
                {f.a}
              </dd>
            </div>
          ))}
        </dl>

      </div>
    </section>
  );
}
