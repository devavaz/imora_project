"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import Footer from "@/components/Footer";
import {
  ArrowRight,
} from "@phosphor-icons/react";
import { UniversityRow } from "@/components/landing/university-marks";
import { Pillars } from "@/components/landing/pillars";
import { FeatureGrid } from "@/components/landing/feature-grid";
import { LandingFaq } from "@/components/landing/faq";
import { WorldWord } from "@/components/landing/world-word";
import { JourneyFlight } from "@/components/landing/journey-flight";

const AuthModal = dynamic(() => import("@/components/AuthModal"), { ssr: false });


/*
  The closing figures — one per step of the journey the Pillars block opens
  with, in the same order, which is why "4 skills" keeps its place in a ladder
  of much larger numbers: the spine matters more than the size of any rung.

  They replace a dot-separated sentence that attributed every one of the 206
  papers to Cambridge. Only 76 of them are; the rest come from fourteen partner
  books, which the FAQ has always said and the closing line did not. Setting
  the figures as values rather than prose is what surfaced it — a number pulled
  out of a sentence has to survive being looked at on its own.

  Pinned in `landing-facts.test.ts` against the books directory, the admission
  catalogue and the career maps.
*/
const CLOSING_FIGURES: ReadonlyArray<[figure: string, caption: string]> = [
  ["206", "Practice papers"],
  ["4", "Skills marked by AI"],
  ["34", "Destinations"],
  ["55", "Career maps"],
];

// Tiny 32×21 WebP (~330B) of the doorway meadow — paints instantly under the
// full hero while /hero-door.webp (≈206KB) streams in.
const HERO_BLUR_DATA_URL =
  "data:image/webp;base64,UklGRkIBAABXRUJQVlA4IDYBAACwBgCdASogABUAPrVQn0ynJKKiKAqo4BaJbACdMuz10slbJO83z4HGBjDBElIpw575dK/r1UgJaF35zOe1eADtAeqdY07feUuh7qedFzoFQZ7X8wsZVmgfvY1TJ+inTDQE5xprILQZRUI663kzonFEM+6n7B9H2jL7XHQnPURyurUjj+mAs9UeDWOMY34vZd3A2xjI2VkCt4l3RvYWIl9ogU3oL+DMoESM9BDPgyOWPdea3TNBRgLXIYfcnCNwxzesJLnsnbmU3TUiJIyAnBVT+4/+8LzHT6fjqvIkhcJGY6b8oMt7kAB4KT64SoipVPgcGsM4haAugt//MfZ24OeVYDS4gwZMr2RqemfHZAHQUIMhsbX4wZBTbPm9ylsQ1RcA4H6jdPcT2M7jPsrewwkpk7I3LDAA";

export default function ImoraLanding() {
  const { user } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [authView, setAuthView] = useState<"signin" | "signup">("signin");
  const [scrolled, setScrolled] = useState(false);

  const openAuth = (view: "signin" | "signup" = "signup") => {
    setAuthView(view);
    setAuthOpen(true);
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    // A reload or back-nav restores mid-page without a scroll event, which
    // left the white logo sitting on white until the reader scrolled again.
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);


  return (
    <div className="imora-landing relative min-h-screen w-screen overflow-x-clip rail-escape">
      {/* ── Navigation ──────────────────────────────────────────────── */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          scrolled ? "border-b border-line surface-glass !rounded-none" : "border-b border-transparent"
        }`}
      >
        <div className="container-wide flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-[3px] transition-opacity hover:opacity-90">
            <Image
              src="/imora.webp"
              alt="Imora"
              width={64}
              height={64}
              className="h-8 w-8 shrink-0 max-md:h-7 max-md:w-7"
              priority
            />
            <span
              className={`text-[30px] font-black tracking-tight max-md:text-[26px] ${
                scrolled ? "t-ink" : "text-white [text-shadow:0_1px_14px_rgba(7,42,28,0.45)]"
              }`}
            >
              Imora
            </span>
          </Link>

          <div className="flex items-center gap-2">
            {user ? (
              <Link href="/home" className="cta-primary h-9 px-4 text-[13px]">
                Go to dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuth("signup")}
                className="cta-primary h-9 px-4 text-[13px]"
              >
                Get started <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero — full-bleed doorway meadow, headline set in the sky ── */}
        <section
          className="relative flex min-h-[100svh] flex-col overflow-hidden"
          style={{ backgroundImage: `url(${HERO_BLUR_DATA_URL})`, backgroundSize: "cover", backgroundPosition: "bottom" }}
        >
          {/*
            Static pre-compressed WebPs (mobile ~95KB / desktop ~206KB) served
            directly from /public — no /_next/image hop on first paint. Blur is
            the section CSS background; <picture> picks the right file by viewport.
            Page-level <link rel="preload media=...> matches the same breakpoints.
          */}
          <picture className="absolute inset-0">
            <source media="(max-width: 767px)" srcSet="/hero-door-mobile.webp" type="image/webp" />
            <source media="(min-width: 768px)" srcSet="/hero-door.webp" type="image/webp" />
            <img
              src="/hero-door.webp"
              alt=""
              fetchPriority="high"
              decoding="async"
              width={1536}
              height={1024}
              className="absolute inset-0 h-full w-full object-cover object-[center_30%]"
            />
          </picture>
          {/* readability veil over the sky */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-[46%] bg-gradient-to-b from-[rgba(6,46,101,0.3)] to-transparent"
            aria-hidden
          />
          {/* mobile scrim — the text descends into the park on tall narrow screens */}
          <div
            className="pointer-events-none absolute inset-0 lg:hidden bg-[linear-gradient(180deg,rgba(6,46,101,0.32)_0%,rgba(6,46,101,0.1)_45%,rgba(8,44,24,0.42)_100%)]"
            aria-hidden
          />

          <div className="container-wide relative flex flex-1 flex-col items-center pb-14 pt-28 text-center sm:pt-32 lg:pt-64">
            <h1 className="rise rise-1 display max-w-4xl lg:max-w-none text-[clamp(2.8rem,7vw,5rem)] text-white [text-shadow:0_2px_28px_rgba(7,42,28,0.35)]">
              Imora opens a new{" "}
              <WorldWord />
            </h1>

            {/*
              No counts here on purpose. The same 200+ / 2,700+ / 23 / 50 lines
              are already stated below — the Pillars bodies, their fact chips,
              and the closing CTA — and a reader who has not yet been told what
              any of it is *for* reads a number as a spec, not a reason to stay.
              So the hero spends its words on the four decisions and lets the
              page below carry the proof.

              The order of those four is the argument: a band alone is what
              every prep centre in Tashkent already sells, and the sentence has
              to get past it fast. It ends on the job because that is what the
              parent paying for this is actually buying, and no competitor here
              says it out loud. The Uzbek copy keeps that same order in one
              sentence rather than three.
            */}
            <p className="rise rise-2 mt-6 max-w-2xl rounded-2xl bg-[rgba(3,80,150,0.18)] px-6 py-2.5 text-[16.5px] leading-relaxed text-white backdrop-blur-sm md:rounded-full [text-shadow:0_1px_12px_rgba(3,60,120,0.5)]">
              IELTS&apos;dan boshlab, sizga mos davlat va yoʻnalishni tanlash,
              xarajat va muddatlarni solishtirish, mentor bilan ariza
              tayyorlash va kelajakdagi kasbingizni tushunishgacha — Imora
              hammasini bitta joyda birlashtiradi.
            </p>

          </div>

          {/* University row — see university-marks.tsx for the logo slot. */}
          <UniversityRow />
        </section>

        {/* ── What Imora is ───────────────────────────────────────────────
            Scope before mechanics, and the first thing under the hero: the
            hero promises a band, this says the platform also carries you
            through the application, with the gamification layer holding the
            months between them. The feature rows that used to prove each
            piece of it were removed; the comment below is the inventory of
            what they showed. */}
        <Pillars />

        {/* ── Feature rows — REPLACED by the bento grid below ────────────
            The eight feature rows that used to live here (one product tile
            each, tile and copy swapping sides down the page) are gone, along
            with `landing/tiles.tsx`, the `RevealRow` / `RowBackdrop` /
            `RowFoot` helpers and their CSS. What replaced them is the bento
            grid mounted just below (`landing/feature-grid.tsx`); nothing
            about the features themselves changed.

            THE INVENTORY BELOW IS THE POINT OF THIS COMMENT. It is what a
            future rebuild — human or agent — needs, because it is the one
            place the whole product is written down in one screen. Every
            figure in it was pinned against its own data by
            `landing-facts.test.ts` on the day the rows were removed; anything
            re-printed on a marketing surface must be re-pinned there (add it
            to `ALL`), never hand-copied out of this comment.

            WHAT IMORA ACTUALLY SHIPS
            ─────────────────────────
            The spine is five decisions, in this order — get the band, choose
            the major, choose the country, get in, know the job. `Pillars`
            above still tells it; these are the features hanging off each
            step.

            1 · AI marking — `/tests/(exam)/writing`, `/tests/(exam)/speaking`
                Write an essay or record a speaking answer, get a band on all
                four official criteria plus the exact phrases costing marks,
                rewritten. Writing Task 1 and 2, Speaking Parts 1–3. The one
                claim no static page can demonstrate, so it led the old page.

            2 · Reading on real papers — `/tests/(exam)/reading`, `/tests`
                Cambridge 1–19 and 14 partner books, 206 practice papers, 16
                question types, on the exam's own screen. A wrong answer shows
                the sentence that decides it. NOTE: only 76 of the 206 papers
                are Cambridge — never attribute all 206 to Cambridge.

            3 · Listening with a live transcript — `/tests/(exam)/listening`,
                `/drills/listening`, `/podcast`
                Cambridge audio plus 1205 BBC Learning English episodes, with
                word-level karaoke timings; replay any line.

            4 · Writing drills — `/drills/writing`
                7 Task 1 visual types + 5 Task 2 question types (12 total),
                each wanting a different opening and a different set of verbs.
                Answers checked on the spot. See `data/drills/productive/
                task-types.ts`.

            5 · Destinations — `/admission`
                34 country tracks with published fee, entry score and closing
                month, read against the band you have today. 7 of the 29 are
                NOT gated on IELTS (Austria German, Japan JLPT, China HSK, US
                TOEFL, France, Spain, Czechia) — the exam label must always
                travel with the value. Figures come from `admissionFor()` in
                `data/kasb/admission.ts`, never from `data/admission/
                packages.tsx` (that drags 24 lesson bodies into the bundle).
                `/admission/universities` is still an empty Coming Soon shell
                with `robots: noindex` — mark it "soon" if shown, never link
                it from the site-wide footer.

            6 · Career maps — `/job`
                55 fields, 800+ jobs, mapped job by job: what the work is
                like, whether it needs a diploma, where it can be done from,
                and the English level it asks for. Free, no account, Uzbek
                with an EN switch. Read answers through `fieldJobs()` — the
                research is merged over the field module at load, so the
                module's own prose is NOT what the product prints. No salary
                figures on any marketing surface (`PAY_SOURCED` is false).

            7 · Study planner — `/planner`
                Test date + target band in, one route out every morning, cut
                from the skills you are behind on, re-planned on a missed day.

            8 · Streak, XP and levels — `/home`, `/leaderboard`
                Exam 10 XP a correct answer · Drill 5 XP · Lesson 25 XP,
                plus daily streaks and levels. The gamification layer is what
                holds the months between the band and the application.

            9 · Major map & quiz — `/majors`
                85 majors — years to a first paycheck, the subjects that gate
                entry, what each one closes off — joined to the universities
                that teach them by ISCED code. A 12–28-question adaptive quiz
                narrows the map to the 6 best matches. Free, no account.
                Counts come from `MAJORS.length` (85), `SHOWN` in
                `lib/majors/quiz-match.ts` (6) and `MIN_ITEMS`/`MAX_ITEMS` in
                `lib/majors/quiz-deck.ts` (12/28) — never hand-typed.

            Also live and never carried by a landing row: `/roadmap` (one
            IELTS topic per unit, five steps each), `/vocabulary` (decks and
            five review games), `/courses`, `/general`, `/news`.

            Landing copy stays English for now even though `/job` and
            `/admission` content is Uzbek — a known, accepted seam. */}

        {/* ── The five questions ──────────────────────────────────────────
            Objections, right under the journey: that is where a reader first
            wants the thing, so it is where "what is this, which countries, is
            it free" first comes up. It used to sit just above the closing
            card.

            This block is also a fix. The page has shipped `FAQPage` JSON-LD
            since launch describing answers that appeared nowhere on it —
            markup for invisible content, which is a structured data policy
            break and, since FAQ rich results were retired for ordinary sites,
            was buying nothing in return. Both halves now read the one array in
            `src/data/landing-faq.ts`. */}
        <LandingFaq />

        {/* ── How it actually works ───────────────────────────────────────
            The shape the comment above was waiting for. Six of the nine
            inventory items, at mechanic altitude — destinations, the major
            map and career maps (items 5, 9 and 6) are left out because
            Pillars' country, major and job cards already depict them, and the
            same feature drawn twice on one page makes both weaker. See the
            header of feature-grid.tsx. */}
        <FeatureGrid />


        {/* ── What students say — REMOVED ─────────────────────────────────
            A wall of four student quotes sat here, between FeatureGrid and
            the closing CTA. All four were sample text written by us, so the
            section and `landing/testimonials.tsx` are gone rather than left
            to ship unreplaced. If real quotes are collected, this is the seam
            they belong in: after the blocks they are proof of. */}


        {/* ── Free-vs-Pro table — REMOVED ─────────────────────────────────
            A six-row Free/Pro comparison used to sit here, between the
            testimonial and the closing CTA, ending on a "See pricing" button.
            It and `landing/free-vs-pro.tsx` are gone; `/pricing` still carries
            the same comparison in full, and the footer links to it.

            Nothing about the plans changed. If a comparison is wanted on this
            page again, the figures are `PRO_GROUPS` / `FREE_ROWS` in
            `src/app/pricing/page.tsx` and the free ceilings are
            `src/lib/pro/access.ts` and `src/lib/grade-quota.ts` — read them
            from there and re-pin them in `landing-facts.test.ts` (add the new
            file to its `ALL` list), never hand-copied out of a comment. */}

        {/* ── Closing CTA ─────────────────────────────────────────────────
            The page ends on a rooftop garden over the city, in one
            rounded panel with no border and no shadow — the same flat,
            full-bleed treatment as the journey's painted panels. The slab
            card that used to sit here (hairline, 8px offset shadow, mascot
            art) was the last surface on the page still speaking the old
            visual language.

            Headline and button sit in the sky, the way the hero sets its
            own. The four figures ride along the foot over a soft scrim,
            where the hero runs its university row — see CLOSING_FIGURES. */}
        <section className="bg-white pb-24 pt-8 sm:pb-32 sm:pt-12">
          <div className="container-wide">
            <div className="relative isolate overflow-hidden rounded-[28px] bg-[#8fc3f5]">
              {/* eslint-disable-next-line @next/next/no-img-element -- a
                  pre-sized WebP pair, served straight from /public */}
              <img
                src="/landing/cta-rooftop.webp"
                srcSet="/landing/cta-rooftop-mobile.webp 768w, /landing/cta-rooftop.webp 1536w"
                sizes="(min-width: 1280px) 1248px, 100vw"
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 -z-10 h-full w-full object-cover object-bottom"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(6,46,101,0.34)_0%,rgba(6,46,101,0.08)_48%,rgba(8,44,24,0.55)_100%)]"
              />

              <div className="flex flex-col items-center px-6 pb-10 pt-16 text-center sm:px-12 sm:pt-24">
                <h2 className="display max-w-3xl text-balance text-[clamp(2.1rem,5vw,3.6rem)] text-white [text-shadow:0_2px_28px_rgba(7,42,28,0.35)]">
                  Your deadlines are{" "}
                  <span className="accent-serif whitespace-nowrap">already set</span>
                </h2>
                <p className="mt-5 max-w-md text-pretty text-[16px] leading-relaxed text-white/90 [text-shadow:0_1px_12px_rgba(3,60,120,0.5)]">
                  The exam date and the application window won&apos;t move.
                  What you do until then is up to you.
                </p>

                {user ? (
                  <Link href="/home" className="cta-primary mt-8 h-12 px-7 text-[15px]">
                    Go to dashboard <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuth("signup")}
                    className="cta-primary mt-8 h-12 px-7 text-[15px]"
                  >
                    Start free <ArrowRight className="h-4 w-4" />
                  </button>
                )}

                {/* The price anchor. The number is the cheapest plan, pinned
                    against `PLANS` in `landing-facts.test.ts`. */}
                <p className="mt-4 rounded-full bg-[rgba(3,80,150,0.22)] px-4 py-1.5 text-[12.5px] leading-[1.5] text-white/90 backdrop-blur-sm sm:text-[13.5px]">
                  Free to start ·{" "}
                  <Link href="/pricing" className="whitespace-nowrap font-semibold text-white underline underline-offset-4 decoration-white/40 hover:decoration-white">
                    Pro from 59,000 UZS a month
                  </Link>
                </p>

                {/* Spacer: lets the garden show between the button and the
                    figures, so the panel reads as a scene, not a banner. */}
                <div className="h-28 sm:h-44 lg:h-56" aria-hidden />

                <dl className="grid w-full max-w-4xl grid-cols-2 gap-y-6 sm:grid-cols-4">
                  {CLOSING_FIGURES.map(([figure, caption]) => (
                    <div key={caption} className="flex flex-col-reverse items-center">
                      <dt className="mt-1 text-[13px] font-medium text-white/85 [text-shadow:0_1px_10px_rgba(8,44,24,0.6)]">
                        {caption}
                      </dt>
                      <dd className="nums text-[clamp(1.8rem,3.4vw,2.5rem)] font-medium leading-none tracking-[-0.02em] text-white [text-shadow:0_2px_18px_rgba(8,44,24,0.55)]">
                        {figure}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* The hero's paper plane, flown down to the five journey panels by
          the scroll — see landing/journey-flight.tsx. */}
      <JourneyFlight />

      {/* ── Footer ──────────────────────────────────────────────────── */}
      <Footer />

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} initialView={authView} />
    </div>
  );
}
