"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import AuthModal from "@/components/AuthModal";
import {
  ArrowRight,
  ArrowUpRight,
  Sparkles,
  Headphones,
  BookOpen,
  PenTool,
  Mic,
  Check,
  Star,
  Quote,
} from "lucide-react";

const GREEN = "#2ecc71";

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

// ── Count-up on view ────────────────────────────────────────────────────────
function Counter({
  end,
  decimals = 0,
  prefix = "",
  suffix = "",
  duration = 1600,
}: {
  end: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}) {
  const [val, setVal] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const started = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true;
          const step = 16;
          const inc = end / (duration / step);
          let cur = 0;
          const t = setInterval(() => {
            cur = Math.min(cur + inc, end);
            setVal(cur);
            if (cur >= end) clearInterval(t);
          }, step);
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [end, duration]);
  return (
    <span ref={ref} className="nums">
      {prefix}
      {val.toFixed(decimals)}
      {suffix}
    </span>
  );
}

// ── The examiner's slip — hero interactive that grades itself ───────────────
function ExaminerSlip() {
  const full =
    "In recent years, technology has transformed the way students learn. I believe the benefits ";
  const [text, setText] = useState("");
  const [step, setStep] = useState(0); // 0 typing · 1 flagged · 2 upgraded · 3 hold

  useEffect(() => {
    if (step === 0) {
      setText("");
      let i = 0;
      const iv = setInterval(() => {
        setText(full.slice(0, i));
        i++;
        if (i > full.length) {
          clearInterval(iv);
          setStep(1);
        }
      }, 36);
      return () => clearInterval(iv);
    }
    const hold = { 1: 2300, 2: 3400, 3: 1700 }[step] ?? 2000;
    const t = setTimeout(() => setStep((s) => (s + 1) % 4), hold);
    return () => clearTimeout(t);
  }, [step]);

  const band = step >= 2 ? 7.5 : 7.0;
  const marks = [
    { k: "Task response", v: 7.0 },
    { k: "Coherence", v: 7.5 },
    { k: "Lexical resource", v: step >= 2 ? 7.5 : 6.5, live: true },
    { k: "Grammar", v: 7.0 },
  ];

  return (
    <div className="surface overflow-hidden">
      {/* chrome */}
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5 text-[12.5px] font-semibold t-soft">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--green)] opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--green)]" />
          </span>
          Writing · Task 2
        </div>
        <span className="eyebrow text-[9px]">Get9 examiner</span>
      </div>

      {/* the essay, set like exam paper */}
      <div className="reading-serif min-h-[148px] p-5 text-[15.5px] leading-relaxed t-ink">
        <p className="inline">
          {text}
          {step === 1 && (
            <span className="rounded-[3px] bg-[#ff6b6b]/12 px-0.5 font-semibold text-[#d6453f] underline decoration-[#ff6b6b]/60 decoration-wavy underline-offset-2">
              far outweigh
            </span>
          )}
          {step >= 2 && (
            <span className="fade-in rounded-[3px] bg-tint px-0.5 font-semibold t-green">
              substantially eclipse
            </span>
          )}
          {step >= 2 && " the drawbacks for learners worldwide."}
          <span className="caret-blink ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-[var(--green)]" />
        </p>
      </div>

      {/* coach line */}
      <div className="flex min-h-[3.6rem] items-start gap-2 border-y border-line bg-paper-2 px-5 py-3">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 t-green" />
        {step === 1 ? (
          <span className="fade-in text-[12px] leading-snug t-ink">
            <span className="font-bold text-[#d6453f]">&ldquo;far outweigh&rdquo;</span> is
            imprecise — it caps Lexical resource at 6.5.
          </span>
        ) : step >= 2 ? (
          <span className="fade-in text-[12px] leading-snug t-ink">
            <span className="font-bold t-green">Upgraded.</span> Precision vocabulary lifts
            Lexical resource to 7.5.
          </span>
        ) : (
          <span className="text-[12px] leading-snug t-faint">
            Marking live against all four band descriptors&hellip;
          </span>
        )}
      </div>

      {/* descriptor meters */}
      <div className="space-y-2.5 px-5 py-4">
        {marks.map((m) => (
          <div key={m.k} className="flex items-center gap-3">
            <span className="w-28 shrink-0 text-[10.5px] font-semibold t-faint">{m.k}</span>
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-[rgba(12,23,17,0.08)]">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${(m.v / 9) * 100}%`,
                  background: `linear-gradient(90deg, #38d97f, ${GREEN})`,
                  transition: "width 0.9s cubic-bezier(0.16,1,0.3,1)",
                }}
              />
            </div>
            <span
              className={`nums w-7 shrink-0 text-right text-[11px] font-bold ${
                m.live && step >= 2 ? "t-green" : "t-ink"
              }`}
            >
              {m.v.toFixed(1)}
            </span>
          </div>
        ))}
      </div>

      {/* predicted band */}
      <div className="flex items-end justify-between border-t border-line px-5 py-4">
        <div>
          <div className="eyebrow text-[9px]">Predicted band</div>
          <div className="display nums mt-1 text-[2.6rem] leading-none t-ink">
            <span key={band} className="stamp-in inline-block">
              {band.toFixed(1)}
            </span>
          </div>
        </div>
        {step >= 2 ? (
          <span className="fade-in nums mb-1 flex items-center gap-1 rounded-full bg-tint px-2.5 py-1 text-[11px] font-bold t-green">
            <ArrowUpRight className="h-3 w-3" /> +0.5 this session
          </span>
        ) : (
          <span className="nums mb-1 text-[11px] font-semibold t-faint">target 8.0</span>
        )}
      </div>
    </div>
  );
}

// ── Skill vignettes — miniature live UI fragments (decorative) ──────────────
function VignetteListening() {
  const bars = [38, 62, 46, 78, 54, 88, 40, 66, 52, 82, 44, 70, 58, 90, 48, 64, 36, 74, 50, 60];
  return (
    <span className="flex h-full items-end gap-[5px]">
      {bars.map((h, i) => (
        <span
          key={i}
          className="eq-bar block w-[5px] rounded-full"
          style={{
            height: `${h}%`,
            background: i % 4 === 1 ? "var(--green)" : "rgba(12,23,17,0.1)",
            animationDelay: `${(i % 7) * 0.13}s`,
          }}
        />
      ))}
    </span>
  );
}

function VignetteReading() {
  const lines = [100, 88, 94, 76, 96, 64];
  const answers = [80, 95, 70, 88];
  return (
    <span className="grid h-full grid-cols-[1.1fr_1fr] gap-4">
      <span className="flex flex-col justify-between py-0.5">
        {lines.map((w, i) => (
          <span
            key={i}
            className="relative block h-[5px] rounded-full bg-[rgba(12,23,17,0.07)]"
            style={{ width: `${w}%` }}
          >
            {i === 2 && (
              <span className="mark-grow absolute -inset-y-[2px] left-0 block w-full rounded-[4px] bg-[rgba(46,204,113,0.3)]" />
            )}
          </span>
        ))}
      </span>
      <span className="flex flex-col justify-between border-l border-line py-0.5 pl-4">
        {answers.map((w, i) => (
          <span key={i} className="flex items-center gap-2">
            <span
              className={`block h-3 w-3 shrink-0 rounded-full ${
                i === 1 ? "bg-[var(--green)]" : "border border-line-strong"
              }`}
            />
            <span
              className="block h-[5px] rounded-full bg-[rgba(12,23,17,0.07)]"
              style={{ width: `${w}%` }}
            />
          </span>
        ))}
      </span>
    </span>
  );
}

function VignetteWriting() {
  return (
    <span className="flex h-full flex-col justify-center gap-3">
      <span className="block h-[5px] w-[92%] rounded-full bg-[rgba(12,23,17,0.08)]" />
      <span className="flex items-center gap-2">
        <span className="block h-[5px] w-[30%] rounded-full bg-[rgba(12,23,17,0.08)]" />
        <span className="fix-bar block h-[9px] w-[22%] rounded-[4px]" />
        <span className="block h-[5px] flex-1 rounded-full bg-[rgba(12,23,17,0.08)]" />
      </span>
      <span className="flex items-center gap-2">
        <span className="block h-[5px] w-[44%] rounded-full bg-[rgba(12,23,17,0.08)]" />
        <span className="caret-blink block h-3.5 w-[2px] bg-[var(--green)]" />
        <span className="nums ml-auto rounded-full bg-tint px-2 py-0.5 text-[10px] font-bold t-green">
          LR +1.0
        </span>
      </span>
    </span>
  );
}

function VignetteSpeaking() {
  return (
    <span className="flex h-full items-center gap-5">
      <span className="relative flex h-14 w-14 shrink-0 items-center justify-center">
        <span className="ring-out absolute inset-0 rounded-full border border-[var(--green)]" />
        <span
          className="ring-out absolute inset-0 rounded-full border border-[var(--green)]"
          style={{ animationDelay: "1.3s" }}
        />
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[var(--green)]">
          <Mic className="h-4 w-4 text-white" />
        </span>
      </span>
      <span className="block flex-1">
        <span className="flex items-baseline justify-between text-[10px] font-semibold t-faint">
          <span>Fluency · live</span>
          <span className="nums text-[13px] font-bold t-ink">92%</span>
        </span>
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-[rgba(12,23,17,0.08)]">
          <span
            className="shimmer block h-full w-[92%] rounded-full"
            style={{ background: `linear-gradient(90deg, #38d97f, ${GREEN})` }}
          />
        </span>
        <span className="mt-2.5 flex items-baseline justify-between text-[10px] font-semibold t-faint">
          <span>Pacing · 142 wpm</span>
          <span className="nums text-[13px] font-bold t-ink">88%</span>
        </span>
        <span className="mt-2 block h-1 overflow-hidden rounded-full bg-[rgba(12,23,17,0.08)]">
          <span
            className="block h-full w-[88%] rounded-full"
            style={{ background: `linear-gradient(90deg, #38d97f, ${GREEN})` }}
          />
        </span>
      </span>
    </span>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
export default function Get9Landing() {
  const router = useRouter();
  const { user } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [authView, setAuthView] = useState<"signin" | "signup">("signin");
  const [scrolled, setScrolled] = useState(false);

  const openSignIn = () => {
    setAuthView("signin");
    setAuthOpen(true);
  };
  const openSignUp = () => {
    setAuthView("signup");
    setAuthOpen(true);
  };
  const goPrimary = () => (user ? router.push("/home") : openSignUp());

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const engineRef = useReveal();
  const reportRef = useReveal();
  const routeRef = useReveal();
  const proofRef = useReveal();
  const ctaRef = useReveal();

  const skills = [
    {
      n: "01",
      icon: Headphones,
      name: "Listening",
      meta: "4 sections · 40 questions",
      line: "Synced audio with auto-scrolling question sets and instant transcript review.",
      vignette: <VignetteListening />,
    },
    {
      n: "02",
      icon: BookOpen,
      name: "Reading",
      meta: "3 passages · 60 minutes",
      line: "The exact CBT split-pane — highlight, flag and navigate 40 questions in real time.",
      vignette: <VignetteReading />,
    },
    {
      n: "03",
      icon: PenTool,
      name: "Writing",
      meta: "Task 1 + Task 2 · live bands",
      line: "A focused workspace that grades coherence, lexis and grammar as you type.",
      vignette: <VignetteWriting />,
    },
    {
      n: "04",
      icon: Mic,
      name: "Speaking",
      meta: "3 parts · instant report",
      line: "A virtual examiner with live pacing, fluency and pronunciation analysis.",
      vignette: <VignetteSpeaking />,
    },
  ];

  const report = [
    {
      k: "Task response",
      from: "6.5",
      to: "7.0",
      note: "Position held through both body paragraphs",
    },
    {
      k: "Coherence & cohesion",
      from: "6.5",
      to: "7.5",
      note: "Paragraph progression repaired in 4 edits",
    },
    {
      k: "Lexical resource",
      from: "6.0",
      to: "7.5",
      note: "“far outweigh” → “substantially eclipse”",
    },
    {
      k: "Grammatical range",
      from: "6.5",
      to: "7.0",
      note: "Complex clauses up, slips down",
    },
  ];

  const steps = [
    {
      n: "01",
      t: "Diagnose",
      d: "A 20-minute adaptive placement reads all four skills and pins down your true starting band — not the one you hope for.",
      meta: "Day zero · all four skills",
    },
    {
      n: "02",
      t: "Route",
      d: "Every morning the plan rebuilds itself, attacking the question types that cost you the most marks first.",
      meta: "Rebuilt every morning",
    },
    {
      n: "03",
      t: "Improve",
      d: "Every graded answer becomes tomorrow's drill. Mistakes don't repeat — they retire.",
      meta: "Compounds daily",
    },
  ];

  const transforms = [
    { from: "5.5", to: "7.0", name: "Arman K.", w: 8 },
    { from: "6.0", to: "7.5", name: "Sara A.", w: 6 },
    { from: "6.5", to: "8.0", name: "Nilufar R.", w: 10 },
    { from: "5.0", to: "6.5", name: "Diyor T.", w: 7 },
    { from: "6.0", to: "8.0", name: "Madina S.", w: 11 },
    { from: "5.5", to: "7.5", name: "Bekzod U.", w: 9 },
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
              alt="Get9"
              width={56}
              height={56}
              className="h-14 w-14 -mr-3 object-contain max-md:h-11 max-md:w-11 max-md:-mr-2.5"
              priority
            />
            <span className="text-[26px] font-black tracking-tight t-ink max-md:text-[22px]">Get9</span>
          </Link>

          <nav className="hidden items-center gap-8 text-[14px] font-medium t-soft md:flex">
            <a href="#skills" className="transition-colors hover:text-[var(--ink)]">The engine</a>
            <a href="#grading" className="transition-colors hover:text-[var(--ink)]">Live grading</a>
            <a href="#method" className="transition-colors hover:text-[var(--ink)]">The method</a>
            <a href="#results" className="transition-colors hover:text-[var(--ink)]">Results</a>
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <Link href="/home" className="cta-primary h-9 px-4 text-[13px]">
                Go to dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <button onClick={openSignIn} className="rounded-full px-4 py-2 text-[13px] font-semibold t-soft transition-colors hover:text-[var(--ink)] max-md:hidden">
                  Sign in
                </button>
                <button onClick={openSignUp} className="cta-primary h-9 px-4 text-[13px]">
                  Get started <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero — the examiner is already marking ──────────────────── */}
        <section className="relative grain">
          <div className="aurora left-1/2 top-[-8rem] h-[34rem] w-[min(74rem,96vw)] -translate-x-1/2" />
          <div className="pointer-events-none absolute inset-0 dot-grid [mask-image:radial-gradient(ellipse_62%_52%_at_42%_24%,#000,transparent)]" />

          <div className="container-wide relative pb-16 pt-28 sm:pt-32 lg:pb-20">
            <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_minmax(360px,430px)] lg:gap-20">
              <div>
                <div className="rise rise-1 chip px-3 py-1.5 text-[11px] font-semibold t-green">
                  <Sparkles className="h-3 w-3" />
                  The AI-native IELTS operating system
                </div>
                <h1 className="rise rise-2 display mt-6 text-[clamp(2.7rem,5vw,4.3rem)] t-ink">
                  Walk in already knowing your{" "}
                  <span className="accent-serif t-green">score.</span>
                </h1>
                <p className="rise rise-3 mt-6 max-w-lg text-[17px] leading-relaxed t-soft">
                  Get9 rebuilds the real computer-based IELTS, grades every word you
                  write and speak like an examiner, and turns the marks you lose into
                  tomorrow&apos;s training route.
                </p>

                <div className="rise rise-4 mt-8 flex flex-wrap items-center gap-3">
                  <button onClick={goPrimary} className="cta-primary h-12 px-6 text-[15px]">
                    {user ? "Resume your route" : "Start free"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <a href="#skills" className="cta-ghost h-12 px-5 text-[15px]">
                    Explore the engine
                    <ArrowRight className="h-3.5 w-3.5 t-green" />
                  </a>
                </div>

                <div className="rise rise-5 mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] t-faint">
                  {["No card required", "Real CBT exam engine", "Instant AI band feedback"].map((t) => (
                    <span key={t} className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 t-green" />
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              {/* the slip — tilted like a document on a desk */}
              <div className="rise rise-4 relative transition-transform duration-700 lg:rotate-[1.2deg] lg:hover:rotate-0">
                <div className="breathe">
                  <ExaminerSlip />
                </div>

                <div className="float-slow absolute -left-9 -bottom-7 hidden surface px-4 py-3 lg:block">
                  <div className="text-[10px] t-faint">Speaking · fluency</div>
                  <div className="flex items-center gap-1.5">
                    <span className="display nums text-[18px] t-green">92%</span>
                    <ArrowUpRight className="h-3 w-3 t-green" />
                  </div>
                </div>
                <div className="float-fast absolute -right-6 -top-6 hidden surface px-4 py-3 lg:block">
                  <div className="text-[10px] t-faint">Reading this week</div>
                  <div className="flex items-center gap-1.5">
                    <span className="nums text-[12px] t-faint">7.0</span>
                    <ArrowRight className="h-3 w-3 t-green" />
                    <span className="display nums text-[18px] t-green">8.0</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* folio stat strip */}
          <div className="border-y border-line bg-white/50">
            <div className="container-wide grid grid-cols-2 md:grid-cols-4">
              {[
                { e: 94, suffix: "%", l: "hit their target band" },
                { e: 12400, suffix: "+", l: "active candidates" },
                { e: 1.4, decimals: 1, prefix: "+", l: "avg. band-score gain" },
                { e: 14, suffix: " days", l: "median route to +0.5" },
              ].map((s, i) => (
                <div
                  key={i}
                  className={`py-7 max-md:px-2 md:px-8 ${i > 0 ? "md:border-l md:border-line" : ""} ${i % 2 === 1 ? "max-md:border-l max-md:border-line max-md:pl-6" : ""} md:first:pl-0`}
                >
                  <div className="display text-[clamp(1.5rem,2.6vw,2.1rem)] t-ink">
                    <Counter end={s.e} decimals={s.decimals} prefix={s.prefix} suffix={s.suffix} />
                  </div>
                  <div className="mt-1 text-[12px] t-faint">{s.l}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Results tape ────────────────────────────────────────────── */}
        <section aria-label="Documented band jumps" className="border-b border-line py-3.5">
          <div className="marquee-mask overflow-hidden">
            <div className="marquee-strip items-center gap-12 px-6" style={{ animationDuration: "46s" }}>
              {[...transforms, ...transforms].map((t, i) => (
                <span
                  key={i}
                  className="flex shrink-0 items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.16em] t-faint"
                >
                  {t.name}
                  <span className="nums">{t.from}</span>
                  <ArrowRight className="h-3 w-3 t-green" />
                  <span className="nums t-green">{t.to}</span>
                  <span className="font-semibold normal-case tracking-normal">in {t.w} weeks</span>
                  <span className="ml-7 h-1 w-1 rounded-full bg-[var(--line-strong)]" />
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* ── The exam engine — ruled vignette grid ───────────────────── */}
        <section id="skills" className="scroll-mt-16 py-24 sm:py-32">
          <div ref={engineRef} className="reveal container-wide">
            <div className="grid items-end gap-8 lg:grid-cols-[1fr_minmax(0,24rem)]">
              <div>
                <div className="eyebrow">The exam engine</div>
                <h2 className="display mt-3 max-w-xl text-[clamp(1.9rem,4vw,3rem)] t-ink">
                  The real test, rebuilt to the <span className="accent-serif t-green">pixel.</span>
                </h2>
              </div>
              <p className="text-[15px] leading-relaxed t-soft lg:pb-1.5">
                Four modules, one engine — each a faithful rebuild of the computer-based
                exam, each watched by an examiner-grade AI.
              </p>
            </div>

            <div className="mt-12 grid border-l border-t border-line md:grid-cols-2">
              {skills.map((s, i) => {
                const Icon = s.icon;
                return (
                  <button
                    key={s.name}
                    onClick={goPrimary}
                    className={`reveal reveal-delay-${Math.min(i, 3)} group relative border-b border-r border-line p-7 text-left transition-colors duration-500 hover:bg-white/70 sm:p-9`}
                  >
                    <span className="flex items-baseline justify-between">
                      <span className="eyebrow text-[10px]">{s.n}</span>
                      <span className="nums text-[11px] font-semibold t-faint">{s.meta}</span>
                    </span>

                    <span className="mt-5 flex items-center gap-3.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tint transition-colors duration-300 group-hover:bg-[var(--green)]">
                        <Icon className="h-[18px] w-[18px] t-green transition-colors duration-300 group-hover:text-white" />
                      </span>
                      <span className="display text-[clamp(1.5rem,2.6vw,1.9rem)] t-ink">{s.name}</span>
                      <ArrowUpRight className="ml-auto h-4 w-4 t-faint transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--green-deep)]" />
                    </span>

                    <span className="mt-3 block max-w-md text-[13.5px] leading-relaxed t-soft">
                      {s.line}
                    </span>

                    <span className="mt-7 block h-24" aria-hidden>
                      {s.vignette}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ── The dark act — the examiner's report ────────────────────── */}
        <section id="grading" className="bg-stage relative scroll-mt-16 overflow-hidden py-24 sm:py-32">
          <div className="aurora right-[-10rem] top-[-6rem] h-[28rem] w-[36rem] opacity-30" />
          <div className="aurora bottom-[-10rem] left-[-12rem] h-[24rem] w-[30rem] opacity-20" />

          <div
            ref={reportRef}
            className="reveal container-wide relative grid items-center gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-20"
          >
            <div className="max-w-md">
              <div className="eyebrow t-green-lit">Live AI grading</div>
              <h2 className="display mt-3 text-[clamp(1.9rem,4vw,3rem)] t-paper">
                Feedback in days? Try{" "}
                <span className="accent-serif t-green-lit">keystrokes.</span>
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed t-paper-soft">
                Every sentence you write and every answer you speak is marked against the
                four official band descriptors the moment it leaves your hands. Get9 flags
                the exact words costing you marks, shows the upgrade, and moves your
                predicted band in real time.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {["Task response", "Coherence", "Lexical resource", "Grammar"].map((c) => (
                  <span
                    key={c}
                    className="rounded-full border border-paper-line px-3 py-1 text-[11px] font-semibold t-paper-faint"
                  >
                    {c}
                  </span>
                ))}
              </div>

              <ul className="mt-7 space-y-3">
                {[
                  "Inline corrections mapped to band descriptors",
                  "Live coherence, lexical, grammar & task scores",
                  "A predicted band that updates with every edit",
                ].map((f) => (
                  <li key={f} className="flex items-start gap-3 text-[14.5px] t-paper-soft">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[rgba(46,204,113,0.16)]">
                      <Check className="h-3 w-3 t-green-lit" />
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
              <button onClick={goPrimary} className="cta-primary mt-8 h-11 px-5 text-[14px]">
                Try the writing workspace <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="reveal reveal-delay-1 lg:-rotate-1">
              <div className="surface overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-6 py-4">
                  <div>
                    <div className="eyebrow text-[9px]">Examiner&apos;s report</div>
                    <div className="mt-0.5 text-[13.5px] font-bold t-ink">Writing · Task 2</div>
                  </div>
                  <div className="nums text-[11px] font-semibold t-faint">Session 042 · 38 min</div>
                </div>

                {report.map((r) => (
                  <div
                    key={r.k}
                    className="flex items-center justify-between gap-4 border-b border-line px-6 py-4"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold t-ink">{r.k}</div>
                      <div className="mt-0.5 truncate text-[12px] t-faint">{r.note}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="nums text-[12px] t-faint">{r.from}</span>
                      <ArrowRight className="h-3 w-3 t-green" />
                      <span className="display nums text-[17px] t-green">{r.to}</span>
                    </div>
                  </div>
                ))}

                <div className="flex items-center justify-between bg-paper px-6 py-5">
                  <div>
                    <div className="eyebrow text-[9px]">Overall band</div>
                    <div className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold t-green">
                      <ArrowUpRight className="h-3.5 w-3.5" /> +1.0 since first diagnostic
                    </div>
                  </div>
                  <div className="display nums text-[2.8rem] leading-none t-ink">
                    <span className="stamp-late inline-block">7.5</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── The method — three ruled columns ────────────────────────── */}
        <section id="method" className="scroll-mt-16 border-b border-line bg-paper-2 py-24 sm:py-32">
          <div ref={routeRef} className="reveal container-wide">
            <div className="max-w-2xl">
              <div className="eyebrow">The method</div>
              <h2 className="display mt-3 text-[clamp(1.9rem,4vw,3rem)] t-ink">
                A route, not <span className="accent-serif t-green">a maze.</span>
              </h2>
              <p className="mt-4 max-w-lg text-[15px] leading-relaxed t-soft">
                Random practice plateaus. Get9 runs the loop the best tutors run — every
                single day, across all four skills.
              </p>
            </div>

            <div className="mt-14 grid gap-12 md:grid-cols-3 md:gap-0">
              {steps.map((s, i) => (
                <div
                  key={s.n}
                  className={`reveal reveal-delay-${i} md:px-10 md:first:pl-0 md:last:pr-0 ${
                    i > 0 ? "md:border-l md:border-line" : ""
                  }`}
                >
                  <div className="display nums num-ghost text-[3.6rem] leading-none">{s.n}</div>
                  <h3 className="display mt-5 text-[1.4rem] t-ink">{s.t}</h3>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed t-soft">{s.d}</p>
                  <div className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] t-green">
                    {s.meta}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Proof — pull quote and the results ledger ───────────────── */}
        <section id="results" className="scroll-mt-16 py-24 sm:py-32">
          <div ref={proofRef} className="reveal container-wide">
            <div className="grid gap-14 lg:grid-cols-[1.15fr_1fr] lg:gap-20">
              <figure>
                <div className="eyebrow">Documented results</div>
                <Quote className="mt-6 h-8 w-8 text-[var(--green)] opacity-30" />
                <blockquote className="reading-serif mt-4 text-[clamp(1.45rem,2.6vw,2.15rem)] leading-[1.35] t-ink">
                  Get9 was the first platform that showed me where I lost marks — down to
                  the sentence. Writing went 6.0 to 7.5 in six weeks.
                </blockquote>
                <figcaption className="mt-7 flex items-center gap-4">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-tint text-[13px] font-bold t-green">
                    SA
                  </div>
                  <div>
                    <div className="text-[14px] font-bold t-ink">Sara Abdullayeva</div>
                    <div className="text-[12px] t-faint">Uzbekistan · University admission</div>
                  </div>
                  <div className="ml-auto flex gap-0.5">
                    {Array.from({ length: 5 }).map((_, j) => (
                      <Star key={j} className="h-3.5 w-3.5 fill-[#f5b301] text-[#f5b301]" />
                    ))}
                  </div>
                </figcaption>
              </figure>

              <div>
                <div className="flex items-baseline justify-between border-b border-line-strong pb-3 text-[10px] font-bold uppercase tracking-[0.16em] t-faint">
                  <span>Candidate</span>
                  <span>Route → exam day</span>
                </div>
                {transforms.map((t) => (
                  <div
                    key={t.name}
                    className="flex items-center justify-between border-b border-line py-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-tint text-[11px] font-bold t-green">
                        {t.name.split(" ").map((x) => x[0]).join("")}
                      </span>
                      <span className="text-[13.5px] font-semibold t-ink">{t.name}</span>
                      <span className="nums text-[11px] t-faint">{t.w} wks</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="nums text-[12px] t-faint">{t.from}</span>
                      <ArrowRight className="h-3 w-3 t-green" />
                      <span className="display nums text-[17px] t-green">{t.to}</span>
                    </div>
                  </div>
                ))}
                <div className="mt-3 text-[11px] t-faint">
                  Band gains verified at exam day · beta cohort
                </div>
              </div>
            </div>

            <div className="mt-14 grid gap-5 md:grid-cols-2">
              {[
                {
                  q: "The speaking room catches every hesitation and gives a pacing score. Nothing else prepared me like that.",
                  n: "Arman Khojaev",
                  c: "Kazakhstan · UK visa",
                },
                {
                  q: "The daily route kept me consistent when motivation dipped. Band 8 felt impossible — until it wasn't.",
                  n: "Nilufar Raximova",
                  c: "Uzbekistan · Medical registration",
                },
              ].map((t, i) => (
                <div key={i} className={`reveal reveal-delay-${i + 1} surface lift p-6`}>
                  <p className="text-[14px] leading-relaxed t-ink">&ldquo;{t.q}&rdquo;</p>
                  <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-tint text-[12px] font-bold t-green">
                      {t.n.split(" ").map((x) => x[0]).join("")}
                    </div>
                    <div>
                      <div className="text-[13px] font-bold t-ink">{t.n}</div>
                      <div className="text-[11px] t-faint">{t.c}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Final CTA ───────────────────────────────────────────────── */}
        <section className="relative overflow-hidden py-28 sm:py-36">
          <div className="aurora bottom-[-12rem] left-1/2 h-[32rem] w-[min(60rem,94vw)] -translate-x-1/2" />
          <div
            className="display nums num-ghost pointer-events-none absolute right-[-1rem] top-1/2 -translate-y-1/2 select-none text-[clamp(9rem,24vw,17rem)] leading-none opacity-40 max-md:hidden"
            aria-hidden
          >
            9.0
          </div>

          <div ref={ctaRef} className="reveal container-tight relative text-center">
            <div className="mx-auto chip px-3 py-1.5 text-[11px] font-semibold t-green">
              <Sparkles className="h-3 w-3" /> Your exam date is closer than you think
            </div>
            <h2 className="display mx-auto mt-6 max-w-2xl text-[clamp(2.2rem,5vw,3.6rem)] t-ink">
              The version of you who scores{" "}
              <span className="accent-serif t-green">Band 7.5</span> starts today.
            </h2>
            <p className="mx-auto mt-5 max-w-md text-[16px] leading-relaxed t-soft">
              The candidates who reach their band aren&apos;t more talented — they just
              have a better system.
            </p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <button onClick={goPrimary} className="cta-primary h-13 px-7 text-[15px]">
                {user ? "Continue your route" : "Start your route — free"}
                <ArrowRight className="h-4.5 w-4.5" />
              </button>
              <button
                onClick={() => (user ? router.push("/home") : openSignIn())}
                className="cta-ghost h-13 px-6 text-[15px]"
              >
                {user ? "Open dashboard" : "Sign in"}
              </button>
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12.5px] t-faint">
              {["No card required", "Real CBT exam engine", "Instant AI band feedback"].map((t) => (
                <span key={t} className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 t-green" />
                  {t}
                </span>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ──────────────────────────────────────────────────── */}
      <footer className="overflow-hidden border-t border-paper-line bg-stage">
        <div className="container-wide pt-12">
          <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xs">
              <div className="flex items-center">
                <Image
                  src="/imora.png"
                  alt="Get9"
                  width={36}
                  height={36}
                  className="-mr-2 h-9 w-9 object-contain"
                />
                <span className="text-[18px] font-black tracking-tight t-paper">Get9</span>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed t-paper-faint">
                The AI-native IELTS operating system. Built for candidates who are serious
                about their band.
              </p>
            </div>
            <nav className="flex flex-wrap gap-x-8 gap-y-3 text-[13px] t-paper-soft">
              <a href="#skills" className="transition-colors hover:text-[var(--paper)]">The engine</a>
              <a href="#grading" className="transition-colors hover:text-[var(--paper)]">Live grading</a>
              <a href="#method" className="transition-colors hover:text-[var(--paper)]">The method</a>
              <a href="#results" className="transition-colors hover:text-[var(--paper)]">Results</a>
            </nav>
          </div>
          <div className="hairline-paper my-8" />
          <div className="flex flex-col items-center justify-between gap-3 pb-2 text-[12px] t-paper-faint sm:flex-row">
            <span>© {new Date().getFullYear()} Get9 Education. All rights reserved.</span>
            <span className="flex items-center gap-1.5">
              Crafted for <span className="font-semibold t-green-lit">focused ambition</span>
            </span>
          </div>
          <div
            className="watermark watermark-paper display mt-6 -mb-[0.18em] text-center text-[clamp(4.5rem,15vw,11rem)] leading-[0.82] tracking-[-0.04em]"
            aria-hidden
          >
            GET9
          </div>
        </div>
      </footer>

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} initialView={authView} />
    </div>
  );
}
