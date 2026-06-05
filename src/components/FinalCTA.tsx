"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle, Rocket } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import AuthModal from "./AuthModal";

export default function FinalCTA() {
  const { user } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);

  return (
    <section className="relative overflow-hidden px-8 py-32 max-md:px-5 max-md:py-20">
      {/* Animated background orbs */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-[300px] h-[300px] rounded-full bg-primary/8 blur-[100px] animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-[250px] h-[250px] rounded-full bg-emerald-400/6 blur-[80px] animate-pulse [animation-delay:1.5s]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] rounded-full bg-primary/4 blur-[120px]" />
      </div>

      <div className="relative mx-auto max-w-[680px] text-center">
        {/* Eyebrow */}
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5 backdrop-blur-sm">
          <Rocket size={14} weight="duotone" className="text-primary" />
          <span className="text-xs font-semibold text-primary">
            Free to start — no credit card required
          </span>
        </div>

        <h2 className="text-[clamp(2rem,5vw,3.25rem)] font-black leading-[1.1] tracking-tight text-foreground">
          Ready to raise
          <br />
          your band?
        </h2>

        <p className="mx-auto mt-5 max-w-[440px] text-lg leading-relaxed text-muted max-md:text-base">
          Join thousands of students who transformed their IELTS band scores
          with adaptive, focused practice.
        </p>

        {/* Stats row */}
        <div className="mt-10 flex items-center justify-center gap-10 max-md:gap-6 max-sm:flex-col max-sm:gap-4">
          <div className="text-center">
            <p className="text-3xl font-black text-foreground max-md:text-2xl">12K+</p>
            <p className="mt-0.5 text-xs text-muted">Active students</p>
          </div>
          <div className="h-8 w-px bg-border max-sm:hidden" />
          <div className="text-center">
            <p className="text-3xl font-black text-primary max-md:text-2xl">+1.5</p>
            <p className="mt-0.5 text-xs text-muted">Avg. band boost</p>
          </div>
          <div className="h-8 w-px bg-border max-sm:hidden" />
          <div className="text-center">
            <p className="text-3xl font-black text-foreground max-md:text-2xl">4.9/5</p>
            <p className="mt-0.5 text-xs text-muted">Student rating</p>
          </div>
        </div>

        {/* CTA Buttons */}
        <div className="mt-10 flex items-center justify-center gap-4 max-md:flex-col max-md:gap-3">
          {user ? (
            <Link
              href="/home"
              className="group relative inline-flex items-center justify-center overflow-hidden rounded-full bg-primary px-10 py-4.5 text-base font-semibold text-white shadow-[0_4px_24px_rgba(46,204,113,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_40px_rgba(46,204,113,0.5)] active:translate-y-0 max-md:w-full max-md:max-w-[320px]"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-700" />
              <span className="relative">Open dashboard</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="group relative inline-flex items-center justify-center overflow-hidden rounded-full bg-primary px-10 py-4.5 text-base font-semibold text-white shadow-[0_4px_24px_rgba(46,204,113,0.35)] transition-all hover:-translate-y-0.5 hover:shadow-[0_8px_40px_rgba(46,204,113,0.5)] active:translate-y-0 max-md:w-full max-md:max-w-[320px]"
            >
              <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-200%] group-hover:translate-x-[200%] transition-transform duration-700" />
              <span className="relative">Start practicing — it&apos;s free</span>
            </button>
          )}
        </div>

        {/* Trust signals */}
        <div className="mt-10 flex items-center justify-center gap-8 text-xs text-muted max-md:gap-5 max-sm:flex-col max-sm:gap-3">
          <span className="flex items-center gap-1.5">
            <CheckCircle size={16} weight="duotone" className="text-primary" />
            No credit card needed
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle size={16} weight="duotone" className="text-primary" />
            Cancel anytime
          </span>
          <span className="flex items-center gap-1.5">
            <CheckCircle size={16} weight="duotone" className="text-primary" />
            Full IELTS coverage
          </span>
        </div>
      </div>

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        initialView="signup"
      />
    </section>
  );
}
