"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import Footer from "@/components/Footer";
import { ArrowRight } from "lucide-react";
import { UniversityRow } from "@/components/landing/university-marks";
import { Pillars } from "@/components/landing/pillars";
import { Testimonials } from "@/components/landing/testimonials";
import { FeatureGrid } from "@/components/landing/feature-grid";
import { Illustration } from "@/components/landing/illustration";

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
  ["29", "Destinations"],
  ["55", "Career maps"],
];

// Tiny 32×22 WebP (~274B) of the park panorama — paints instantly under the
// full hero while /newhero.webp (≈140KB) streams in.
const HERO_BLUR_DATA_URL =
  "data:image/webp;base64,UklGRgoBAABXRUJQVlA4IP4AAAAQBgCdASogABYAPu1sq0+ppiOiMBgIATAdiWwAsR80OniAzkciSwQsiCLxg8pnJOJW3nkQ60z9yoAA+eMSDbrCWYRYky34z9r5eHD1ghBD1BupKVRVf5pZHnf0S/7gxwRJxTK//hWtT7xaYg3s/+wHzC0XC6YmpLLv7gnj9z9ALZc4vEiNOf1QW4AJHmEvIEMs3O/zt0Wjxjmzv0SyznccGWBaeMvQvImQlRqLt8FqQxkGp0X40qXqBU01x6M8D4ZCKBffa+nXvCgvTIibrhzqENN7dkFTs0/r6MmPit6XJ4cFOiRnp/VRlqTpg/H9InriZDuhlM7Qve7kXsa0AA==";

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
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);


  return (
    <div className="imora-landing relative min-h-screen w-screen overflow-x-hidden rail-escape">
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
        {/* ── Hero — full-bleed park panorama, headline set in the sky ── */}
        <section
          className="relative flex min-h-[100svh] flex-col overflow-hidden"
          style={{ backgroundImage: `url(${HERO_BLUR_DATA_URL})`, backgroundSize: "cover", backgroundPosition: "bottom" }}
        >
          {/*
            Static pre-compressed WebPs (mobile ~47KB / desktop ~140KB) served
            directly from /public — no /_next/image hop on first paint. Blur is
            the section CSS background; <picture> picks the right file by viewport.
            Page-level <link rel="preload media=...> matches the same breakpoints.
          */}
          <picture className="absolute inset-0">
            <source media="(max-width: 767px)" srcSet="/newhero-mobile.webp" type="image/webp" />
            <source media="(min-width: 768px)" srcSet="/newhero.webp" type="image/webp" />
            <img
              src="/newhero.webp"
              alt=""
              fetchPriority="high"
              decoding="async"
              width={1920}
              height={1280}
              className="absolute inset-0 h-full w-full object-cover object-bottom"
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

          <div className="container-wide relative flex flex-1 flex-col items-center pb-14 pt-40 text-center sm:pt-48 lg:pt-56">
            <h1 className="rise rise-1 display max-w-4xl text-[clamp(2.8rem,7vw,5rem)] text-white [text-shadow:0_2px_28px_rgba(7,42,28,0.35)]">
              Imora opens
              <br className="max-sm:hidden" /> a new{" "}
              <span className="accent-serif relative inline-block whitespace-nowrap px-1">
                world
              </span>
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
              says it out loud.
            */}
            <p className="rise rise-2 mt-6 max-w-2xl rounded-2xl bg-[rgba(3,80,150,0.18)] px-6 py-2.5 text-[16.5px] leading-relaxed text-white backdrop-blur-sm md:rounded-full [text-shadow:0_1px_12px_rgba(3,60,120,0.5)]">
              Get the band on real Cambridge papers. See which countries it
              opens, what they cost and when they close. Build the application
              with a mentor — and know the job waiting at the end of the degree
              before you choose it.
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

        {/* ── What it did for someone ──────────────────────────────────────
            Pillars is us describing the journey. This is the one block on the
            page where the claim comes from outside the company, which is why
            it follows immediately: the reader has just been told what Imora
            intends to do, and the next thing they meet is somebody saying
            whether it worked.

            It is running on SAMPLE TEXT. See the `PLACEHOLDER` flag at the top
            of testimonials.tsx — the section prints a visible tag saying so
            until real, consented quotes replace it. */}
        <Testimonials />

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
            The spine is four decisions, in this order — get the band, choose
            the country, get in, know the job. `Pillars` above still tells it;
            these are the features hanging off each step.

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
                Cambridge audio plus 378 BBC Learning English episodes, with
                word-level karaoke timings; replay any line.

            4 · Writing drills — `/drills/writing`
                7 Task 1 visual types + 5 Task 2 question types (12 total),
                each wanting a different opening and a different set of verbs.
                Answers checked on the spot. See `data/drills/productive/
                task-types.ts`.

            5 · Destinations — `/admission`
                29 country tracks with published fee, entry score and closing
                month, read against the band you have today. 7 of the 29 are
                NOT gated on IELTS (Austria German, Japan JLPT, China HSK, US
                TOEFL, France, Spain, Czechia) — the exam label must always
                travel with the value. Figures come from `admissionFor()` in
                `data/kasb/admission.ts`, never from `data/admission/
                packages.tsx` (that drags 24 lesson bodies into the bundle).
                `/admission/universities` is still an empty Coming Soon shell
                with `robots: noindex` — mark it "soon" if shown, never link
                it from the site-wide footer.

            6 · Career maps — `/kasb`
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

            Also live and never carried by a landing row: `/grammar` (the
            grammar spine and its exercise engine), `/vocabulary` (decks and
            five review games), `/courses`, `/general`, `/news`.

            Landing copy stays English for now even though `/kasb` and
            `/admission` content is Uzbek — a known, accepted seam. */}

        {/* ── How it actually works ───────────────────────────────────────
            The shape the comment above was waiting for. Eight of the nine
            inventory items, at mechanic altitude — destinations and career
            maps are left out because Pillars cards 2 and 4 already depict
            them, and the same feature drawn twice on one page makes both
            weaker. See the header of feature-grid.tsx. */}
        <FeatureGrid />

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
            A sage tray on the white ground rather than a full-bleed band: the
            same tint, radius and copy-beside-art rhythm as the concept-card
            trays up in Pillars, so the page ends inside its own grammar
            instead of introducing a new surface on the last screen. It
            follows Testimonials directly, which is why it carries its own top
            padding — the block that used to supply that gap is gone. */}
        <section className="bg-white pb-24 pt-16 sm:pb-32 sm:pt-20">
          <div className="container-wide">
            <div className="rounded-2xl bg-[#eef4ef] px-7 py-12 sm:px-14 sm:py-16">
              {/*
                Flex, not a 2-col grid, precisely because the art can vanish:
                `empty:hidden` catches the wrapper when Illustration renders null
                (see illustration.tsx) and the copy simply takes the tray back —
                a grid would hold a dead half-row instead.
              */}
              <div className="flex flex-col items-start gap-10 lg:flex-row lg:items-center lg:justify-between lg:gap-16">
                <div className="max-w-xl">
                  <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                    Your test date isn&rsquo;t moving.
                  </h2>
                  <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-600">
                    Neither is the application deadline. Start free — your first
                    mock test, drill and lesson are on us, and the career maps
                    are open to everyone, no card needed.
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

                  {/* The same four facts the page has always closed on, set as
                      values rather than prose — see CLOSING_FIGURES. A sentence
                      makes four claims the eye reads as one; a ladder makes the
                      scale of each one visible, which is the only reason to
                      print a number at all. Two columns on a phone, four from
                      `sm`: a wrapped one-line strip read as a list of features
                      rather than as a spine, and a grid does not wrap. */}
                  <dl className="mt-9 grid max-w-md grid-cols-2 gap-x-8 gap-y-6 sm:max-w-lg sm:grid-cols-4 sm:gap-x-6">
                    {CLOSING_FIGURES.map(([figure, caption]) => (
                      <div key={caption}>
                        <dd className="fig text-[30px] sm:text-[33px]">{figure}</dd>
                        <dt className="src mt-2">{caption}</dt>
                      </div>
                    ))}
                  </dl>
                </div>

                {/*
                  Wider and shorter than the other art boxes on purpose: this
                  slot holds three mascots side by side (~1.77:1), so a box cut
                  for a single upright figure would letterbox it down to about
                  100px of actual drawing. The cap keeps it below the copy
                  column's `max-w-xl` — mascot art is the second thing in the
                  tray, never the largest.

                  Each width is its height x 1.77, i.e. the art's own ratio.
                  `object-contain` fits to whichever axis binds first, so a box
                  wider than that leaves dead space inside the flex row that
                  reads as a gap between the copy and the art rather than as
                  padding around it.
                */}
                <div className="h-[160px] w-full max-w-[290px] shrink-0 self-center empty:hidden sm:h-[215px] sm:max-w-[390px] lg:h-[240px] lg:max-w-[430px]">
                  <Illustration name="cta-graduation" alt="" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ──────────────────────────────────────────────────── */}
      <Footer />

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} initialView={authView} />
    </div>
  );
}
