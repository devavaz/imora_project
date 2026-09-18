"use client";

import React from "react";
import { Plus } from "@phosphor-icons/react";
import { LANDING_FAQ } from "@/data/landing-faq";

/**
 * The five questions, the last thing before the button.
 *
 * ── Why it is here at all ──────────────────────────────────────────────────
 * The page has shipped `FAQPage` JSON-LD since launch and for most of that
 * time showed none of those answers to a reader; the only visible copy was on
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
 * ── The shape: a ruled list, no sheet ──────────────────────────────────────
 * Five rows divided by hairlines, sitting straight on the page. It used to be
 * the same white card the feature grid and the closing block are cut from —
 * border, 26px radius, the 8px slab of page ink under it. That slab is the
 * single most repeated shape on this landing, and stacking a fourth one right
 * above the closing card made the foot of the page read as three trays in a
 * row. The rules were always what organised this block; the tray around them
 * was doing nothing the hairlines were not already doing better.
 *
 * Centre-set head and one line of subtitle under it, which no other section
 * here has. This is the only block a reader arrives at with a question of
 * their own already in mind, so the head's job is not to make a claim but to
 * tell them they are in the right place to look.
 *
 * ── An accordion, which it deliberately was not ────────────────────────────
 * Closed rows put a click between a reader and the answer, and that argument
 * held while the block was five short paragraphs on a sheet. It stopped
 * holding as the answers grew: open, the five of them run about a full screen
 * of small grey prose immediately before the only button that matters, and a
 * reader scanning for *their* question has to read past four that are not it.
 * Collapsed, the five questions are five short lines the eye takes in at once
 * — which is the thing this block is actually for.
 *
 * `<details>`, not state: the answers stay in the DOM either way, so the
 * JSON-LD still describes content the page carries (expandable text has always
 * been allowed, and it is the same array in both places by construction). It
 * also works with no JS, and `summary` gets keyboard and screen-reader
 * behaviour for free that a `<button>` here would have to be given.
 *
 * `name` makes it an exclusive accordion — opening one closes the last, so the
 * block never grows taller than about two rows and the closing card does not
 * walk down the page under the reader. Browsers without it simply let two
 * stand open, which is a degradation nobody will notice.
 *
 * The first row is open on arrival. A block of five identical closed lines
 * reads as a nav; one open answer shows what a row *is* before asking anyone
 * to click.
 *
 * ── No link out of this block ──────────────────────────────────────────────
 * It carried a "still deciding? see what Free and Pro each include" line under
 * the sheet for about an hour. The closing card is the next thing on the page
 * and it now names the price and links `/pricing` itself, so the two sat a
 * screen apart saying the same thing — and the one up here was a second
 * outbound link competing with the primary action on the way to it. The last
 * question in the array is "Is Imora free to use?", which is the answer that
 * line was pointing at anyway. The same goes for a "more questions?" card at
 * the foot of the list: the card underneath it already is one.
 */
export function LandingFaq() {
  return (
    <section id="faq" className="scroll-mt-16 bg-white py-16 sm:py-24">
      <div className="container-wide">
        <div className="relative mx-auto max-w-2xl text-center">
          {/* A hand-drawn swash behind the head, in the mark's lit green at
              watermark strength. The landing already writes in ink — the
              examiner's circle in the hero is the same gesture — and this is
              the one section head with nothing else around it, so the stroke
              is what stops a centred line of type reading as a page break.
              Behind and slightly above, never under: an underline here would
              be read as a link. */}
          <svg
            aria-hidden
            viewBox="0 0 300 80"
            fill="none"
            className="pointer-events-none absolute left-1/2 top-[-38px] h-[78px] w-[232px] -translate-x-1/2 sm:top-[-50px] sm:h-[96px] sm:w-[298px]"
          >
            <path
              d="M8 62C20 22 46 6 60 18c13 12-9 46-21 38-11-7 7-41 35-45 24-3 35 13 31 30-3 13-14 19-20 13-8-8 7-29 33-31 27-2 43 11 51 25"
              stroke="var(--green)"
              strokeOpacity="0.26"
              strokeWidth="3.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <h2 className="relative mx-auto max-w-2xl text-center text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
            Questions people ask first
          </h2>
          <p className="relative mx-auto mt-3.5 max-w-lg text-pretty text-[15.5px] leading-[1.6] text-neutral-600">
            A few things worth settling before you start.
          </p>
        </div>

        <div className="mx-auto mt-10 max-w-3xl border-b border-neutral-200 sm:mt-12">
          {LANDING_FAQ.map((f, i) => (
            <details
              key={f.q}
              name="landing-faq"
              open={i === 0}
              className={`group ${i > 0 ? "border-t border-neutral-200" : ""}`}
            >
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-6 [&::-webkit-details-marker]:hidden">
                <h3 className="text-[17px] font-semibold leading-[1.4] tracking-[-0.01em] text-neutral-950 transition-colors group-hover:text-[var(--green-deep)] sm:text-[17.5px]">
                  {f.q}
                </h3>
                {/* A plus turned 45° is the close mark — one glyph, so the
                    control never swaps shape mid-rotation. */}
                <Plus
                  size={18}
                  weight="light"
                  aria-hidden
                  className="mt-[3px] shrink-0 text-neutral-400 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:text-neutral-600 group-open:rotate-45"
                />
              </summary>
              {/* `text-pretty` rather than `text-balance`: these run to four
                  and five lines, and balancing a paragraph that long sets
                  every line to the same short measure. The right inset keeps
                  the measure off the toggle column, so the answer reads as
                  one column of prose rather than as a block wrapped around a
                  control. */}
              <p className="max-w-[46rem] pb-7 pr-6 text-pretty text-[15px] leading-[1.68] text-neutral-600 sm:pr-12">
                {f.a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
