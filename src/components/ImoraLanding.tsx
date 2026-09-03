"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";
import Footer from "@/components/Footer";
import { ArrowRight } from "lucide-react";
import {
  ReadingDecisionTile,
  ListeningKaraokeTile,
  StudyPlannerTile,
  StreakTile,
  AiMarkingTile,
  CountryCompareTile,
  CareerMapTile,
} from "@/components/landing/tiles";
import { UniversityRow } from "@/components/landing/university-marks";
import { Pillars } from "@/components/landing/pillars";
import { Illustration } from "@/components/landing/illustration";

const AuthModal = dynamic(() => import("@/components/AuthModal"), { ssr: false });


/*
  A feature row that tells its tile when it is on screen.

  `globals.css` scopes every tile animation under `tile-play`, so a tile plays
  its move whenever the reader is actually looking at it and renders as a
  finished static frame anywhere else.

  Note this wrapper does NOT imply the `reveal` fade — a row that goes
  transparent until JS runs is a real risk to take deliberately, and only the
  first row (which sets the page's rhythm) takes it.
*/
/*
  The dot field behind a row's copy.

  The copy column runs 180–250px against a 504px tile, so without a ground the
  text hangs in white. A dot grid gives it one without giving it a box: it
  reads as texture at arm's length and resolves into a grid only up close,
  which is the point — it must never compete with the paragraph on top of it.

  Centred on the copy and fading out on every side. See `.row-dots` for why
  that fade is a mask and not a clip, and why pooling it off to one side (the
  first attempt) read as an unrelated smudge rather than a ground.

  It bleeds past the column on both sides. `.imora-landing` already carries
  `overflow-x-hidden` so that costs no horizontal scrollbar, and `Tray` carries
  a `z-10` so the tile occludes anything reaching it — paint order between
  siblings follows the document, not the layout, and the copy column sits
  second in the DOM on half the rows.
*/
function RowBackdrop() {
  return (
    <span
      aria-hidden
      className="row-dots pointer-events-none absolute -inset-x-16 -inset-y-14 select-none"
    />
  );
}

function RevealRow({ className, children }: { className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        /*
          Two classes, because they have opposite lifetimes.

          `revealed` is the page's existing one-way fade — a row that faded
          itself back out on the way past would be a page fighting the reader.
          `tile-play` is a toggle: the tile's move is a demonstration, and a
          demonstration you scrolled past should still be there when you come
          back. Removing it on exit resets every animation to its start, so
          re-entering replays the whole sequence.

          Nothing observed here is off-screen work: an idle row holds no
          animations at all, since every tile rule is scoped under `tile-play`.
        */
        if (entry.isIntersecting) {
          el.classList.add("revealed", "tile-play");
        } else {
          el.classList.remove("tile-play");
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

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
    <div className="imora-landing relative min-h-screen w-screen overflow-x-hidden min-[901px]:-ml-[180px]">
      {/* ── Navigation ──────────────────────────────────────────────── */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
          scrolled ? "border-b border-line surface-glass !rounded-none" : "border-b border-transparent"
        }`}
      >
        <div className="container-wide flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center transition-opacity hover:opacity-90">
            <Image
              src="/imora.webp"
              alt="Imora"
              width={56}
              height={56}
              className="h-14 w-14 -mr-3 object-contain max-md:h-11 max-md:w-11 max-md:-mr-2.5"
              priority
            />
            <span
              className={`text-[26px] font-black tracking-tight max-md:text-[22px] ${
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
                {/*
                  The loop has to clear an *italic* word with two ascenders, so
                  the box is deliberately much larger than the text: at a tight
                  inset the curve drops away from the top edge exactly where the
                  "ld" rise and cuts straight through them. -rotate-2 tilts the
                  right side up to sit with the italic lean.

                  The path closes the ellipse and then keeps going — the last
                  curve is the overshoot, and it rides the outside of the top
                  edge rather than ending over a letter, which is what makes it
                  read as one hand-drawn stroke instead of a stray slash.
                */}
                <svg
                  viewBox="0 0 240 100"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -inset-x-5 -inset-y-2 h-[calc(100%+1rem)] w-[calc(100%+2.5rem)] -rotate-2"
                  aria-hidden
                >
                  <path
                    d="M96 6 C 166 2, 235 18, 236 50 C 237 83, 158 97, 95 95 C 33 93, 4 77, 5 49 C 6 21, 40 8, 96 6 C 134 5, 178 9, 212 19"
                    pathLength={1}
                    className="draw-circle"
                    stroke="var(--green)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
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
            months between them. The feature rows below then prove each piece
            of it exists, one frozen interaction at a time. */}
        <Pillars />

        {/* ── Feature rows — one frozen interaction per row ────────────
            Tile and copy swap sides down the page. AI marking leads: it's
            the one claim nothing else on the page can demonstrate. */}
        <section id="platform" className="scroll-mt-16 bg-white pt-16 sm:pt-20">
          <RevealRow className="reveal container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <div className="relative max-w-md">
              <RowBackdrop />
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                A band score,
                <br className="max-sm:hidden" /> with the reasons
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                Write an essay or record a speaking answer. You get a band on
                all four official criteria, plus the exact phrases costing you
                marks, rewritten.
              </p>
            </div>
            <AiMarkingTile />
          </RevealRow>
        </section>

        <section className="bg-white pb-16 pt-16 sm:pb-20 sm:pt-20">
          <RevealRow className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <ReadingDecisionTile />
            <div className="relative max-w-md">
              <RowBackdrop />
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                Every answer traces
                <br className="max-sm:hidden" /> back to a line
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                You practise on real Cambridge papers, on the same screen
                you&rsquo;ll sit the exam on. Get one wrong and we show you the
                sentence that decides it.
              </p>
            </div>
          </RevealRow>
        </section>

        <section className="bg-white pb-16 sm:pb-20">
          <RevealRow className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <div className="relative max-w-md">
              <RowBackdrop />
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                Nothing goes by
                <br className="max-sm:hidden" /> too fast
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                Real Cambridge and BBC audio, with the transcript lighting up
                as it plays. Replay any line and see the exact second the answer
                went past you.
              </p>
            </div>
            <ListeningKaraokeTile />
          </RevealRow>
        </section>

        {/* ── The guidance half ────────────────────────────────────────────
            Three rows of exam mechanics have just proved Imora can get you a
            band. These two are the rows that say what the band is *for*, and
            they sit here rather than at the foot of the page because a reader
            who leaves after the listening row has to have met them. The tiles
            read the product's own data — the frozen /admission join and a crop
            of a real /kasb field — so neither is a marketing claim. */}
        <section className="bg-white pb-16 sm:pb-20">
          <RevealRow className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <CountryCompareTile />
            <div className="relative max-w-md">
              <RowBackdrop />
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                Half a band is
                <br className="max-sm:hidden" /> a different country
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                23 destinations, each with its real fees, the score it asks
                for and the month it closes — read against the band you have
                today. Seven of them don&rsquo;t run on IELTS at all, and we say
                which.
              </p>
              <Link
                href="/admission"
                className="mt-6 inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-[var(--green-deep)] transition-opacity hover:opacity-70"
              >
                See the destinations <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </RevealRow>
        </section>

        <section className="bg-white pb-16 sm:pb-20">
          <RevealRow className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <div className="relative max-w-md">
              <RowBackdrop />
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                Pick the job first,
                <br className="max-sm:hidden" /> then the degree
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                50 fields, mapped job by job: what the work is really like,
                whether it needs a diploma, and where you can do it from. Every
                job names the English level it asks for. Free, no account.
              </p>
              <Link
                href="/kasb"
                className="mt-6 inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-[var(--green-deep)] transition-opacity hover:opacity-70"
              >
                Open the career maps <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <CareerMapTile />
          </RevealRow>
        </section>

        <section className="bg-white pb-16 sm:pb-20">
          <RevealRow className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <StudyPlannerTile />
            <div className="relative max-w-md">
              <RowBackdrop />
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                A plan that moves
                <br className="max-sm:hidden" /> when you do
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                Give us your test date and target band. Every morning you get
                one route, cut from the skills you&rsquo;re behind on — and it
                re-plans itself when you miss a day.
              </p>
            </div>
          </RevealRow>
        </section>

        <section className="bg-white pb-16 sm:pb-20">
          <RevealRow className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <div className="relative max-w-md">
              <RowBackdrop />
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                The hard part is
                <br className="max-sm:hidden" /> showing up daily
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                So we made that the game. Every correct answer pays XP, every
                day you practise extends your streak, and levels mark how far
                you&rsquo;ve come.
              </p>
            </div>
            <StreakTile />
          </RevealRow>
        </section>

        {/* ── Closing CTA ─────────────────────────────────────────────────
            A sage tray on the white ground rather than a full-bleed band: the
            same tint, radius and copy-beside-art rhythm as the feature rows and
            the concept-card trays up in Pillars, so the page ends inside its own grammar
            instead of introducing a new surface on the last screen. */}
        <section className="bg-white pb-24 sm:pb-32">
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

                  {/* Four facts, one per step of the journey the Pillars block
                      opened with, in the same order. Five would not fit on one
                      line at this size and a wrapped strip reads as a list of
                      features rather than as a spine. */}
                  <p className="mt-5 text-[13px] text-neutral-500">
                    200+ Cambridge mocks · AI marking on all four skills · 23
                    destinations · 50 career maps
                  </p>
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
