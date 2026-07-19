"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import Footer from "@/components/Footer";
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

const AuthModal = dynamic(() => import("@/components/AuthModal"), { ssr: false });

const GREEN = "#2ecc71";

// Tiny 32×22 WebP (~274B) of the park panorama — paints instantly under the
// full hero while /newhero.webp (≈140KB) streams in.
const HERO_BLUR_DATA_URL =
  "data:image/webp;base64,UklGRgoBAABXRUJQVlA4IP4AAAAQBgCdASogABYAPu1sq0+ppiOiMBgIATAdiWwAsR80OniAzkciSwQsiCLxg8pnJOJW3nkQ60z9yoAA+eMSDbrCWYRYky34z9r5eHD1ghBD1BupKVRVf5pZHnf0S/7gxwRJxTK//hWtT7xaYg3s/+wHzC0XC6YmpLLv7gnj9z9ALZc4vEiNOf1QW4AJHmEvIEMs3O/zt0Wjxjmzv0SyznccGWBaeMvQvImQlRqLt8FqQxkGp0X40qXqBU01x6M8D4ZCKBffa+nXvCgvTIibrhzqENN7dkFTs0/r6MmPit6XJ4cFOiRnp/VRlqTpg/H9InriZDuhlM7Qve7kXsa0AA==";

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
      {Number(val.toFixed(decimals)).toLocaleString("en-US", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
      {suffix}
    </span>
  );
}

/* ═══ The skill deck — one card, all four skills marked live ═══════════════
   The hero interactive cycles Listening → Reading → Writing → Speaking so
   the first thing a visitor sees is the whole exam, not one module. */

function PanelListening() {
  const answer = "9.30 am";
  const [typed, setTyped] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    let iv: ReturnType<typeof setInterval> | undefined;
    const t = setTimeout(() => {
      let i = 0;
      iv = setInterval(() => {
        i++;
        setTyped(answer.slice(0, i));
        if (i >= answer.length) {
          if (iv) clearInterval(iv);
          setDone(true);
        }
      }, 95);
    }, 800);
    return () => {
      clearTimeout(t);
      if (iv) clearInterval(iv);
    };
  }, []);

  const bars = [38, 62, 46, 78, 54, 88, 40, 66, 52, 82, 44, 70, 58, 90, 48, 64, 36, 74, 50, 60, 42, 68];
  return (
    <div className="flex h-full flex-col justify-between p-5">
      <div className="flex items-baseline justify-between text-[11px] font-semibold t-faint">
        <span>Section 2 · Note completion</span>
        <span className="nums">Q14 of 40</span>
      </div>
      <div className="flex h-12 items-end gap-[5px]">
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
      </div>
      <div className="rounded-xl border border-line bg-paper-2 px-4 py-3 text-[13.5px] t-ink">
        <span className="t-soft">Ferry departs at: </span>
        <span className="font-bold">{typed}</span>
        {!done && <span className="caret-blink ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 bg-[var(--green)]" />}
        {done && (
          <span className="fade-in ml-2 inline-flex items-center gap-1 rounded-full bg-tint px-2 py-0.5 text-[10.5px] font-bold t-green">
            <Check className="h-3 w-3" /> correct
          </span>
        )}
      </div>
      <div className="text-[11.5px] t-faint">
        Synced audio · auto-scrolling questions · instant transcript review
      </div>
    </div>
  );
}

function PanelReading() {
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPicked(true), 1500);
    return () => clearTimeout(t);
  }, []);
  const lines = [100, 90, 96, 78, 94, 62];
  return (
    <div className="grid h-full grid-cols-[1fr_1.1fr] gap-5 p-5">
      <div className="flex flex-col justify-between py-1">
        <div className="text-[11px] font-semibold t-faint">Passage 2 · paragraph C</div>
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
      </div>
      <div className="flex flex-col justify-between border-l border-line py-1 pl-5">
        <div className="flex items-baseline justify-between text-[11px] font-semibold t-faint">
          <span>Q7 · T / F / NG</span>
          <span className="nums">18:42 left</span>
        </div>
        {["True", "False", "Not Given"].map((o, i) => (
          <span
            key={o}
            className={`flex items-center gap-2.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors duration-300 ${
              picked && i === 0
                ? "border-transparent bg-tint t-green"
                : "border-line t-soft"
            }`}
          >
            <span
              className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border ${
                picked && i === 0 ? "border-transparent bg-[var(--green)]" : "border-line-strong"
              }`}
            >
              {picked && i === 0 && <Check className="h-2.5 w-2.5 text-white" />}
            </span>
            {o}
          </span>
        ))}
      </div>
    </div>
  );
}

function PanelWriting() {
  const [step, setStep] = useState(0); // 0 typing pause · 1 flagged · 2 upgraded
  useEffect(() => {
    const t1 = setTimeout(() => setStep(1), 1000);
    const t2 = setTimeout(() => setStep(2), 2500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);
  return (
    <div className="flex h-full flex-col justify-between p-5">
      <div className="flex items-baseline justify-between text-[11px] font-semibold t-faint">
        <span>Task 2 · marked as you type</span>
        <span className="nums">247 words</span>
      </div>
      <p className="reading-serif text-[14.5px] leading-relaxed t-ink">
        I believe the benefits{" "}
        {step < 2 ? (
          <span
            className={
              step === 1
                ? "rounded-[3px] bg-[#ff6b6b]/12 px-0.5 font-semibold text-[#d6453f] underline decoration-[#ff6b6b]/60 decoration-wavy underline-offset-2"
                : ""
            }
          >
            far outweigh
          </span>
        ) : (
          <span className="fade-in rounded-[3px] bg-tint px-0.5 font-semibold t-green">
            substantially eclipse
          </span>
        )}{" "}
        the drawbacks for learners worldwide.
        <span className="caret-blink ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-[var(--green)]" />
      </p>
      <div className="flex items-center gap-3">
        <span className="w-28 shrink-0 text-[10.5px] font-semibold t-faint">Lexical resource</span>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-[rgba(12,23,17,0.08)]">
          <div
            className="h-full rounded-full"
            style={{
              width: `${((step >= 2 ? 7.5 : 6.5) / 9) * 100}%`,
              background: `linear-gradient(90deg, #38d97f, ${GREEN})`,
              transition: "width 0.9s cubic-bezier(0.16,1,0.3,1)",
            }}
          />
        </div>
        <span className={`nums w-7 shrink-0 text-right text-[11px] font-bold ${step >= 2 ? "t-green" : "t-ink"}`}>
          {(step >= 2 ? 7.5 : 6.5).toFixed(1)}
        </span>
      </div>
      <div className="flex min-h-[1.1rem] items-start gap-2 text-[11.5px] leading-snug">
        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 t-green" />
        {step === 1 ? (
          <span className="fade-in t-ink">
            <span className="font-bold text-[#d6453f]">&ldquo;far outweigh&rdquo;</span> is imprecise — it caps
            Lexical resource at 6.5.
          </span>
        ) : step >= 2 ? (
          <span className="fade-in t-ink">
            <span className="font-bold t-green">Upgraded.</span> Precision vocabulary lifts the band to 7.5.
          </span>
        ) : (
          <span className="t-faint">Marking against all four band descriptors&hellip;</span>
        )}
      </div>
    </div>
  );
}

function PanelSpeaking() {
  return (
    <div className="flex h-full flex-col justify-between p-5">
      <div className="flex items-baseline justify-between text-[11px] font-semibold t-faint">
        <span>Part 2 · cue card, 2 minutes</span>
        <span className="nums">01:24</span>
      </div>
      <div className="flex items-center gap-5">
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
        <div className="flex-1">
          <div className="flex items-baseline justify-between text-[10px] font-semibold t-faint">
            <span>Fluency · live</span>
            <span className="nums text-[13px] font-bold t-ink">92%</span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[rgba(12,23,17,0.08)]">
            <span
              className="shimmer block h-full w-[92%] rounded-full"
              style={{ background: `linear-gradient(90deg, #38d97f, ${GREEN})` }}
            />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between text-[10px] font-semibold t-faint">
            <span>Pacing · 142 wpm</span>
            <span className="nums text-[13px] font-bold t-ink">88%</span>
          </div>
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[rgba(12,23,17,0.08)]">
            <span
              className="block h-full w-[88%] rounded-full"
              style={{ background: `linear-gradient(90deg, #38d97f, ${GREEN})` }}
            />
          </div>
        </div>
      </div>
      <div className="text-[11.5px] t-faint">
        A virtual examiner scoring fluency, lexis, grammar and pronunciation live
      </div>
    </div>
  );
}

function SkillDeck() {
  const tabs = [
    { name: "Listening", short: "L", icon: Headphones, band: "8.0", panel: <PanelListening /> },
    { name: "Reading", short: "R", icon: BookOpen, band: "7.5", panel: <PanelReading /> },
    { name: "Writing", short: "W", icon: PenTool, band: "7.0", panel: <PanelWriting /> },
    { name: "Speaking", short: "S", icon: Mic, band: "7.5", panel: <PanelSpeaking /> },
  ];
  const [active, setActive] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setActive((a) => (a + 1) % tabs.length), 4800);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <div className="surface overflow-hidden">
      {/* chrome */}
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-2.5 text-[12.5px] font-semibold t-soft">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--green)] opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--green)]" />
          </span>
          Full mock · marked live
        </div>
        <span className="eyebrow text-[9px]">Get9 examiner</span>
      </div>

      {/* skill rail */}
      <div className="grid grid-cols-4 border-b border-line">
        {tabs.map((t, i) => {
          const Icon = t.icon;
          return (
            <button
              key={t.name}
              onClick={() => setActive(i)}
              aria-pressed={i === active}
              className={`relative flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-bold transition-colors duration-300 ${
                i === active ? "bg-tint t-green" : "t-faint hover:text-[var(--ink)]"
              } ${i > 0 ? "border-l border-line" : ""}`}
            >
              <Icon className="h-3 w-3" />
              <span className="max-sm:hidden">{t.name}</span>
              <span className="sm:hidden">{t.short}</span>
              {i === active && (
                <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--green)]" />
              )}
            </button>
          );
        })}
      </div>

      {/* live panel — keyed so each skill's demo restarts on entry */}
      <div key={active} className="fade-in h-[218px]">
        {tabs[active].panel}
      </div>

      {/* the report card — all four bands, always visible */}
      <div className="flex items-end justify-between border-t border-line px-5 py-4">
        <div className="flex gap-5 sm:gap-6">
          {tabs.map((t, i) => (
            <div key={t.name}>
              <div className="text-[9.5px] font-bold uppercase tracking-[0.14em] t-faint">{t.short}</div>
              <div
                className={`nums mt-0.5 text-[15px] font-bold transition-colors duration-300 ${
                  i === active ? "t-green" : "t-ink"
                }`}
              >
                {t.band}
              </div>
            </div>
          ))}
        </div>
        <div className="text-right">
          <div className="eyebrow text-[9px]">Overall band</div>
          <div className="display nums mt-0.5 text-[2.1rem] leading-none t-ink">7.5</div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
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
  const libraryRef = useReveal();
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

  const library = [
    {
      num: "200+",
      t: "Full mock tests",
      d: "33 Cambridge and partner volumes rebuilt question-by-question inside the CBT engine — every passage, recording and answer key, exactly as the exam sets them.",
      meta: "Authentic exam material",
    },
    {
      num: "2,700+",
      t: "Adaptive drills",
      d: "Every format the exam uses — from True/False/Not Given to map labelling — sliced from real tests into drills that attack your weakest question types first.",
      meta: "16 question types · hardest first",
    },
    {
      num: "280+",
      t: "Karaoke episodes",
      d: "BBC 6 Minute English and VOA episodes with word-synced transcripts — tap any word to jump straight to it, at real speed with real speakers and named voices.",
      meta: "Fresh episodes weekly",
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

  // Universities — text wordmarks by design; drop a monochrome SVG into
  // /public/universities and add `logo: "/universities/<file>.svg"` to swap one in.
  const universities: { name: string; full: string; logo?: string }[] = [
    { name: "Harvard", full: "Harvard University" },
    { name: "Stanford", full: "Stanford University" },
    { name: "Carnegie Mellon", full: "Carnegie Mellon University" },
    { name: "Oxford", full: "University of Oxford" },
    { name: "Cambridge", full: "University of Cambridge" },
    { name: "Imperial College", full: "Imperial College London" },
    { name: "Toronto", full: "University of Toronto" },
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
            <span
              className={`text-[26px] font-black tracking-tight max-md:text-[22px] ${
                scrolled ? "t-ink" : "text-white [text-shadow:0_1px_14px_rgba(7,42,28,0.45)]"
              }`}
            >
              Get9
            </span>
          </Link>

          <nav
            className={`hidden items-center gap-8 text-[14px] font-medium md:flex ${
              scrolled ? "t-soft" : "text-white/85 [text-shadow:0_1px_12px_rgba(7,42,28,0.45)]"
            }`}
          >
            {[
              ["#skills", "The engine"],
              ["#library", "The library"],
              ["#grading", "Live marking"],
              ["#method", "The method"],
              ["#results", "Results"],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className={`transition-colors ${scrolled ? "hover:text-[var(--ink)]" : "hover:text-white"}`}
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <Link href="/home" className="cta-primary h-9 px-4 text-[13px]">
                Go to dashboard <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>

                <button onClick={openSignUp} className="cta-primary h-9 px-4 text-[13px]">
                  Get started <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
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
            <h1 className="rise rise-1 display max-w-4xl text-[clamp(2.6rem,6vw,4.5rem)] text-white [text-shadow:0_2px_28px_rgba(7,42,28,0.35)]">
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

          {/* alumni wordmark row — set into the lawn, typographic by design */}
          <div className="rise rise-4 container-wide relative pb-10 [text-shadow:0_1px_3px_rgba(8,44,24,0.55),0_1px_12px_rgba(8,44,24,0.45)]">
            <div className="flex flex-wrap items-center justify-center gap-x-9 gap-y-3.5">
              {universities.map((u) => (
                <span
                  key={u.name}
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

        {/* ── Folio stat strip ────────────────────────────────────────── */}
        <section className="border-b border-line bg-white/50">
          <div className="container-wide grid grid-cols-2 md:grid-cols-4">
            {[
              { e: 200, suffix: "+", l: "full mock tests, rebuilt to the pixel" },
              { e: 2700, suffix: "+", l: "adaptive drills across 16 question types" },
              { e: 280, suffix: "+", l: "karaoke listening episodes" },
              { e: 94, suffix: "%", l: "hit their target band" },
            ].map((s, i) => (
              <div
                key={i}
                className={`py-7 max-md:px-2 md:px-8 ${i > 0 ? "md:border-l md:border-line" : ""} ${i % 2 === 1 ? "max-md:border-l max-md:border-line max-md:pl-6" : ""} md:first:pl-0`}
              >
                <div className="display text-[clamp(1.5rem,2.6vw,2.1rem)] t-ink">
                  <Counter end={s.e} suffix={s.suffix} />
                </div>
                <div className="mt-1 text-[12px] t-faint">{s.l}</div>
              </div>
            ))}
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

        {/* ── The library — more paper than the exam hall ─────────────── */}
        <section id="library" className="scroll-mt-16 border-t border-line bg-paper-2 py-24 sm:py-32">
          <div ref={libraryRef} className="reveal container-wide">
            <div className="max-w-2xl">
              <div className="eyebrow">The library</div>
              <h2 className="display mt-3 text-[clamp(1.9rem,4vw,3rem)] t-ink">
                More practice than the <span className="accent-serif t-green">exam hall.</span>
              </h2>
              <p className="mt-4 max-w-lg text-[15px] leading-relaxed t-soft">
                Every test is authentic exam material — not AI-invented passages.
                Extracted, checked and rebuilt question-by-question, so nothing on
                exam day feels new.
              </p>
            </div>

            <div className="mt-14 grid gap-12 md:grid-cols-3 md:gap-0">
              {library.map((c, i) => (
                <div
                  key={c.t}
                  className={`reveal reveal-delay-${i} md:px-10 md:first:pl-0 md:last:pr-0 ${
                    i > 0 ? "md:border-l md:border-line" : ""
                  }`}
                >
                  <div className="display nums num-ghost text-[3.6rem] leading-none">{c.num}</div>
                  <h3 className="display mt-5 text-[1.4rem] t-ink">{c.t}</h3>
                  <p className="mt-2.5 text-[14.5px] leading-relaxed t-soft">{c.d}</p>
                  <div className="mt-5 text-[11px] font-bold uppercase tracking-[0.14em] t-green">
                    {c.meta}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── The dark act — a full mock, marked in one sitting ───────── */}
        <section id="grading" className="bg-stage relative scroll-mt-16 overflow-hidden py-24 sm:py-32">
          <div className="aurora right-[-10rem] top-[-6rem] h-[28rem] w-[36rem] opacity-30" />
          <div className="aurora bottom-[-10rem] left-[-12rem] h-[24rem] w-[30rem] opacity-20" />

          <div
            ref={reportRef}
            className="reveal container-wide relative grid items-center gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-20"
          >
            <div className="max-w-md">
              <div className="eyebrow t-green-lit">Live AI marking</div>
              <h2 className="display mt-3 text-[clamp(1.9rem,4vw,3rem)] t-paper">
                A full mock, marked before you{" "}
                <span className="accent-serif t-green-lit">stand up.</span>
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed t-paper-soft">
                Real centres make you wait 13 days for a result. Get9 scores Listening
                and Reading against the key the second you submit, and puts Writing and
                Speaking in front of an AI examiner trained on the official band
                descriptors — so every mock ends with a full four-skill report.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {["Listening · instant", "Reading · instant", "Writing · AI examiner", "Speaking · AI examiner"].map((c) => (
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
                  "Listening & Reading scored against the key on submit",
                  "Writing & Speaking marked on all four band descriptors",
                  "Every lost mark becomes a drill in tomorrow's route",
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
                Take a marked mock test <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {/* the deck — the live examiner, tilted like a document on a desk */}
            <div className="reveal reveal-delay-1 relative transition-transform duration-700 lg:-rotate-1 lg:hover:rotate-0">
              <div className="breathe">
                <SkillDeck />
              </div>

              <div className="float-slow absolute -left-9 -bottom-7 hidden surface px-4 py-3 lg:block">
                <div className="text-[10px] t-faint">Mock tests completed</div>
                <div className="flex items-center gap-1.5">
                  <span className="display nums text-[18px] t-green">12</span>
                  <ArrowUpRight className="h-3 w-3 t-green" />
                </div>
              </div>
              <div className="float-fast absolute -right-6 -top-6 hidden surface px-4 py-3 lg:block">
                <div className="text-[10px] t-faint">Overall this month</div>
                <div className="flex items-center gap-1.5">
                  <span className="nums text-[12px] t-faint">6.5</span>
                  <ArrowRight className="h-3 w-3 t-green" />
                  <span className="display nums text-[18px] t-green">7.5</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── The method — three ruled columns ────────────────────────── */}
        <section id="method" className="scroll-mt-16 border-b border-line py-24 sm:py-32">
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
              {["No card required", "Real Cambridge tests", "Instant AI band feedback"].map((t) => (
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
      <Footer />

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} initialView={authView} />
    </div>
  );
}
