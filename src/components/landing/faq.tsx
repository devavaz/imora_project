"use client";

import React from "react";
import { Briefcase, Compass, Exam, Gift, GlobeHemisphereWest } from "@phosphor-icons/react";
import { LANDING_FAQ } from "@/data/landing-faq";

/**
 * The five questions, between the journey and the feature grid.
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
 * objections are what stand between a reader and a signup. It used to sit
 * directly above the closing card. It moved up to sit under the journey
 * (2026-09-24, at the owner's ask): the journey is where a reader first
 * wants the thing, so it is where "what is this, which countries, is it
 * free" first comes up.
 *
 * ── The shape: the journey list, again ───────────────────────────────────
 * No rules, no sheet: five questions set large in grey with an outline icon
 * each, and the open one goes dark with its answer under it — the same list
 * the journey section uses for its five steps, so the page speaks one visual
 * language twice rather than two. Head and list are centred on the page, a
 * single column, so the block reads as a pause between the two split
 * sections either side of it.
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
 * block never grows taller than about two rows and the section under it does
 * not walk down the page under the reader. Browsers without it simply let two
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
/** One outline icon per question, in `LANDING_FAQ`'s order — the journey
 *  list's vocabulary, so the two blocks read as one family. Kept here rather
 *  than on the data, which the JSON-LD also reads. */
const ICONS = [Compass, Exam, GlobeHemisphereWest, Briefcase, Gift] as const;

export function LandingFaq() {
  return (
    <section id="faq" className="scroll-mt-16 bg-white py-16 sm:py-24">
      <div className="container-wide">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-balance text-[clamp(1.7rem,3.1vw,2.35rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
            Questions people ask first
          </h2>
          <p className="mx-auto mt-3 max-w-md text-pretty text-[15.5px] leading-[1.6] text-neutral-500">
            A few things worth settling before you start.
          </p>
        </div>

        <div className="mx-auto mt-10 max-w-[44rem] sm:mt-12">
          {LANDING_FAQ.map((f, i) => {
            const Icon = ICONS[i] ?? Compass;
            return (
              <details key={f.q} name="landing-faq" open={i === 0} className="group">
                <summary className="flex cursor-pointer list-none items-center gap-4 py-3 text-neutral-400 transition-colors duration-300 hover:text-neutral-600 group-open:text-neutral-950 [&::-webkit-details-marker]:hidden">
                  <Icon size={30} weight="light" aria-hidden className="shrink-0" />
                  <h3 className="text-[clamp(1.2rem,1.9vw,1.6rem)] font-medium leading-[1.25] tracking-[-0.02em]">
                    {f.q}
                  </h3>
                </summary>
                {/* `text-pretty` rather than `text-balance`: these run to four
                    and five lines, and balancing a paragraph that long sets
                    every line to the same short measure. Indented to the
                    question's text, not its icon, the way the journey list
                    sets its captions. */}
                <p className="max-w-[40rem] pb-5 pl-[46px] pt-1 text-pretty text-[15.5px] leading-[1.65] text-neutral-500">
                  {f.a}
                </p>
              </details>
            );
          })}
        </div>
      </div>
    </section>
  );
}
