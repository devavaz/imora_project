"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  GraduationCap,
  TrendUp,
  Users,
} from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";

const AuthModal = dynamic(() => import("./AuthModal"), { ssr: false });

function MiniChart() {
  const bars = [
    { height: 16, color: "bg-gray-300" },
    { height: 24, color: "bg-gray-300" },
    { height: 32, color: "bg-gray-400" },
    { height: 40, color: "bg-primary/70" },
    { height: 48, color: "bg-primary" },
  ];

  return (
    <div className="absolute -left-24 -top-3 flex animate-float flex-col items-center gap-2 max-md:-left-12 max-md:scale-80 max-sm:hidden">
      <div className="rounded-xl border border-border bg-white/80 backdrop-blur-sm px-3.5 py-3 shadow-lg shadow-primary/5">
        <div className="flex items-end gap-1.5 h-12">
          {bars.map((bar, i) => (
            <div
              key={i}
              className={`w-2.5 rounded-sm ${bar.color} transition-all`}
              style={{ height: `${bar.height}px` }}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-center gap-1">
          <TrendUp size={12} weight="bold" className="text-primary" />
          <span className="text-[11px] font-bold text-primary">8.0</span>
        </div>
      </div>
    </div>
  );
}

function Snippets() {
  const items = [
    { text: "paraphrasing", color: "text-blue", bg: "bg-blue/5 border-blue/20" },
    { text: "linking words", color: "text-coral", bg: "bg-coral/5 border-coral/20" },
    { text: "skimming & scanning", color: "text-primary", bg: "bg-primary/5 border-primary/20" },
  ];

  return (
    <div className="absolute -right-[110px] top-1/2 flex -translate-y-1/2 animate-float-reverse flex-col gap-2.5 max-md:relative max-md:right-auto max-md:top-auto max-md:mt-5 max-md:translate-y-0 max-md:flex-row max-md:flex-wrap max-md:justify-center max-md:animate-none">
      {items.map((item, i) => (
        <span
          key={item.text}
          className={`rounded-xl border ${item.bg} px-4 py-2 text-xs font-semibold shadow-sm whitespace-nowrap ${item.color} backdrop-blur-sm`}
          style={{ animationDelay: `${i * 0.15}s` }}
        >
          {item.text}
        </span>
      ))}
    </div>
  );
}

function FloatingOrbs() {
  return (
    <>
      <div className="absolute top-[15%] -right-8 h-4 w-4 rounded-full bg-coral/60 blur-[1px] animate-pulse-dot max-md:hidden" />
      <div className="absolute bottom-[10%] -left-12 h-3 w-3 rounded-full bg-primary/60 blur-[1px] animate-pulse-dot [animation-delay:1s]" />
      <div className="absolute bottom-0 -right-[55px] h-5 w-5 rounded-full bg-blue/50 blur-[1px] animate-pulse-dot [animation-delay:0.5s] max-md:hidden" />
      {/* Soft glow orbs */}
      <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-[400px] h-[200px] bg-primary/8 rounded-full blur-[80px] pointer-events-none max-md:hidden" />
    </>
  );
}

function SocialProof() {
  const stats = [
    { icon: Users, value: "12,000+", label: "Students" },
    { icon: TrendUp, value: "+1.5", label: "Avg. band gain" },
    { icon: GraduationCap, value: "94%", label: "Hit target band" },
  ];

  return (
    <div className="animate-reveal-up-4 mt-12 flex items-center justify-center gap-8 max-md:mt-8 max-md:gap-4 max-sm:flex-col max-sm:gap-3">
      {stats.map((stat, i) => (
        <div key={i} className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/8">
            <stat.icon size={16} weight="duotone" className="text-primary" />
          </div>
          <div className="text-left">
            <p className="text-sm font-black text-foreground leading-tight">{stat.value}</p>
            <p className="text-[11px] text-muted">{stat.label}</p>
          </div>
          {i < stats.length - 1 && (
            <div className="ml-4 h-8 w-px bg-border max-sm:hidden" />
          )}
        </div>
      ))}
    </div>
  );
}

export default function Hero() {
  const { user } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <main className="flex flex-1 items-center justify-center px-8 pt-6 text-center max-md:px-4 max-md:pt-[64px] max-md:pb-6">
      <div className="w-full max-w-[900px]">
        {/* Eyebrow badge */}
        <div className="animate-reveal-up mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5 backdrop-blur-sm">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
          </span>
          <span className="text-xs font-semibold text-primary">
            Free to start — no credit card required
          </span>
        </div>

        {/* Title + Decorations */}
        <div className="animate-reveal-up-1 relative inline-block mb-8">
          <MiniChart />

          <h1 className="text-[clamp(3.5rem,10vw,7.5rem)] font-black leading-[0.95] tracking-tighter text-foreground whitespace-nowrap max-md:text-[clamp(2.75rem,12vw,4.5rem)] max-md:whitespace-normal max-sm:text-[2.75rem]">
            Master&nbsp;
            <span className="animate-text-gradient bg-gradient-to-r from-primary via-emerald-400 to-primary bg-clip-text text-transparent">
              IELTS
            </span>
          </h1>

          <Snippets />
          <FloatingOrbs />
        </div>

        {/* Subtitle */}
        <p className="animate-reveal-up-2 mx-auto mb-10 max-w-[520px] text-[clamp(1rem,2.5vw,1.25rem)] leading-relaxed text-muted max-md:mb-8 max-md:text-base">
          Interactive practice that builds confidence and band scores.
          <br />
          Excel in Listening, Reading, Writing, and Speaking.
        </p>

        {/* CTAs */}
        <div className="animate-reveal-up-3 flex items-center justify-center gap-4 flex-wrap max-md:flex-col max-md:gap-3">
          {user ? (
            <Link
              href="/home"
              className="group relative inline-flex items-center justify-center overflow-hidden rounded-full bg-primary px-9 py-4 text-base font-semibold text-white shadow-[0_4px_20px_rgba(46,204,113,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_32px_rgba(46,204,113,0.45)] active:translate-y-0 max-md:w-full max-md:max-w-[320px] max-md:px-7 max-md:py-3.5"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-700" />
              <span className="relative">Open dashboard</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="group relative inline-flex items-center justify-center overflow-hidden rounded-full bg-primary px-9 py-4 text-base font-semibold text-white shadow-[0_4px_20px_rgba(46,204,113,0.3)] transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_32px_rgba(46,204,113,0.45)] active:translate-y-0 max-md:w-full max-md:max-w-[320px] max-md:px-7 max-md:py-3.5"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-700" />
              <span className="relative">Start practicing</span>
            </button>
          )}
        </div>

        {/* Social Proof */}
        <SocialProof />
      </div>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        initialView="signup"
      />
    </main>
  );
}
