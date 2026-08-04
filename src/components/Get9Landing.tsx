"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import Footer from "@/components/Footer";
import { ArrowRight } from "lucide-react";
import {
  ReadingDecisionTile,
  ListeningKaraokeTile,
  StudyPlannerTile,
  StreakTile,
  AiMarkingTile,
} from "@/components/landing/tiles";

const AuthModal = dynamic(() => import("@/components/AuthModal"), { ssr: false });

// ── Scroll-reveal hook ──────────────────────────────────────────────────────
function useReveal<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add("revealed");
          io.unobserve(el);
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

// Tiny 32×22 WebP (~274B) of the park panorama — paints instantly under the
// full hero while /newhero.webp (≈140KB) streams in.
const HERO_BLUR_DATA_URL =
  "data:image/webp;base64,UklGRgoBAABXRUJQVlA4IP4AAAAQBgCdASogABYAPu1sq0+ppiOiMBgIATAdiWwAsR80OniAzkciSwQsiCLxg8pnJOJW3nkQ60z9yoAA+eMSDbrCWYRYky34z9r5eHD1ghBD1BupKVRVf5pZHnf0S/7gxwRJxTK//hWtT7xaYg3s/+wHzC0XC6YmpLLv7gnj9z9ALZc4vEiNOf1QW4AJHmEvIEMs3O/zt0Wjxjmzv0SyznccGWBaeMvQvImQlRqLt8FqQxkGp0X40qXqBU01x6M8D4ZCKBffa+nXvCgvTIibrhzqENN7dkFTs0/r6MmPit6XJ4cFOiRnp/VRlqTpg/H9InriZDuhlM7Qve7kXsa0AA==";

export default function ImoraLanding() {
  const router = useRouter();
  const { user } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [authView, setAuthView] = useState<"signin" | "signup">("signin");
  const [scrolled, setScrolled] = useState(false);

  // Both CTAs land on Sign in; the modal carries its own link across to
  // Sign up for people who don't have an account yet.
  const openAuth = () => {
    setAuthView("signin");
    setAuthOpen(true);
  };
  const goTo = (href: string) => (user ? router.push(href) : openAuth());

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const platformRef = useReveal();

  // Universities — text wordmarks by design; drop a monochrome SVG into
  // /public/universities and add `logo: "/universities/<file>.svg"` to swap one in.
  const universities: { name: string; full: string; logo?: string }[] = [
    { name: "Harvard", full: "Harvard University" },
    { name: "Stanford", full: "Stanford University" },
    { name: "Oxford", full: "University of Oxford" },
    { name: "Cambridge", full: "University of Cambridge" },
    { name: "MIT", full: "Massachusetts Institute of Technology" },
    { name: "Imperial College", full: "Imperial College London" },
    { name: "Carnegie Mellon", full: "Carnegie Mellon University" },
    { name: "ETH Zürich", full: "ETH Zürich" },
    { name: "Toronto", full: "University of Toronto" },
    { name: "Melbourne", full: "University of Melbourne" },
    { name: "UCL", full: "University College London" },
    { name: "NUS", full: "National University of Singapore" },
    { name: "Sydney", full: "University of Sydney" },
  ];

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
              src="/imora.png"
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
              <button onClick={openAuth} className="cta-primary h-9 px-4 text-[13px]">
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
          {/* eslint-disable-next-line @next/next/no-img-element */}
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
              Your IELTS opens
              <br className="max-sm:hidden" /> the{" "}
              <span className="accent-serif relative inline-block whitespace-nowrap px-1">
                world
                <svg
                  viewBox="0 0 240 100"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -inset-x-2 -inset-y-0.5 h-[calc(100%+0.25rem)] w-[calc(100%+1rem)]"
                  aria-hidden
                >
                  <path
                    d="M168 9 C 216 15, 236 34, 231 55 C 224 82, 162 96, 106 92 C 50 88, 8 70, 9 44 C 10 19, 58 4, 122 6 C 148 7, 176 11, 199 20"
                    pathLength={1}
                    className="draw-circle"
                    stroke="var(--green)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </span>
              .
            </h1>

            <p className="rise rise-2 mt-6 max-w-2xl rounded-2xl bg-[rgba(3,80,150,0.18)] px-6 py-2.5 text-[16.5px] leading-relaxed text-white backdrop-blur-sm md:rounded-full [text-shadow:0_1px_12px_rgba(3,60,120,0.5)]">
              200+ real Cambridge mocks, 2,700+ adaptive drills and AI that marks
              all four skills against the official band descriptors.
            </p>

          </div>

          {/* alumni wordmark row — smooth continuous horizontal marquee */}
          <div className="rise rise-4 relative w-full overflow-hidden pb-10 pt-2 [text-shadow:0_1px_3px_rgba(8,44,24,0.55),0_1px_12px_rgba(8,44,24,0.45)] [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
            <div className="marquee-strip flex items-center gap-10 whitespace-nowrap">
              {[...universities, ...universities].map((u, i) => (
                <span
                  key={`${u.name}-${i}`}
                  title={u.full}
                  className="flex shrink-0 items-center gap-2 text-white/90 transition-colors duration-300 hover:text-white"
                >
                  {u.logo ? (
                    <Image
                      src={u.logo}
                      alt={u.full}
                      width={110}
                      height={26}
                      className="h-6 w-auto opacity-80 brightness-0 invert"
                    />
                  ) : (
                    <span className="reading-serif text-[15.5px] font-bold tracking-[0.01em]">
                      {u.name}
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── Feature rows — one frozen interaction per row ────────────
            Tile and copy swap sides down the page. AI marking leads: it's
            the one claim nothing else on the page can demonstrate. */}
        <section id="platform" className="scroll-mt-16 bg-white pt-24 sm:pt-32">
          <div
            ref={platformRef}
            className="reveal container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20"
          >
            <div className="max-w-md">
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                A band score,
                <br className="max-sm:hidden" /> with the reasons
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                Submit an essay or a speaking answer and all four official criteria
                come back scored — along with the exact phrases costing you marks,
                rewritten. The real exam gives you a number and nothing else.
              </p>
            </div>
            <AiMarkingTile />
          </div>
        </section>

        <section className="bg-white pb-20 pt-24 sm:pb-28 sm:pt-32">
          <div className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <ReadingDecisionTile />
            <div className="max-w-md">
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                Every answer traces
                <br className="max-sm:hidden" /> back to a line
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                You practise on real Cambridge papers, on the same screen you&rsquo;ll
                sit the exam on. Get one wrong and we show you the exact sentence
                that decides it — not just the letter you missed.
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white pb-24 sm:pb-32">
          <div className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <div className="max-w-md">
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                Nothing goes by
                <br className="max-sm:hidden" /> too fast
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                Real Cambridge and BBC audio, with the transcript lighting up word
                by word as it plays. Replay any line, type what you hear, and see
                the exact second the answer went past you.
              </p>
            </div>
            <ListeningKaraokeTile />
          </div>
        </section>

        <section className="bg-white pb-24 sm:pb-32">
          <div className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <StudyPlannerTile />
            <div className="max-w-md">
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                A plan that moves
                <br className="max-sm:hidden" /> when you do
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                Tell us your test date and target band, and every morning you get
                one route — cut from the skills you&rsquo;re actually behind on. Miss a
                day and it re-plans itself, so you never open the app wondering
                what to study.
              </p>
            </div>
          </div>
        </section>

        <section className="bg-white pb-24 sm:pb-32">
          <div className="container-wide grid items-center gap-10 lg:grid-cols-2 lg:gap-20">
            <div className="max-w-md">
              <h2 className="text-[clamp(1.7rem,3.1vw,2.45rem)] font-medium leading-[1.16] tracking-[-0.02em] text-neutral-950">
                The hard part is
                <br className="max-sm:hidden" /> showing up daily
              </h2>
              <p className="mt-5 text-[15.5px] leading-[1.6] text-neutral-500">
                So we made that the game. Every correct answer pays XP, every day
                you practise extends the streak, and levels mark how far
                you&rsquo;ve come. Three months of consistency is what a band 7
                actually costs.
              </p>
            </div>
            <StreakTile />
          </div>
        </section>

        {/* ── Closing CTA ─────────────────────────────────────────────────
            Full-bleed sage — the same tint as the tiles' trays, so the page
            ends on the colour it has been using rather than a new one. It's
            also the only place below the hero that isn't white, which is what
            makes it read as the end. */}
        <section className="bg-[#eef4ef] py-24 sm:py-32">
          <div className="container-wide flex flex-col items-center text-center">
            <h2 className="max-w-2xl text-[clamp(1.9rem,4vw,3rem)] font-medium leading-[1.12] tracking-[-0.02em] text-neutral-950">
              Your test date isn&rsquo;t moving.
            </h2>
            <p className="mt-5 max-w-lg text-[16px] leading-[1.6] text-neutral-500">
              Neither should your prep. Start free — your first mock test, drill
              and lesson are on us, no card needed.
            </p>

            {user ? (
              <Link href="/home" className="cta-primary mt-9 h-12 px-7 text-[15px]">
                Go to dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <button onClick={openAuth} className="cta-primary mt-9 h-12 px-7 text-[15px]">
                Start free <ArrowRight className="h-4 w-4" />
              </button>
            )}

            <p className="mt-5 text-[13px] text-neutral-400">
              200+ Cambridge mocks · 2,700+ drills · AI marking on all four skills
            </p>
          </div>
        </section>
      </main>

      {/* ── Footer ──────────────────────────────────────────────────── */}
      <Footer />

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} initialView={authView} />
    </div>
  );
}
