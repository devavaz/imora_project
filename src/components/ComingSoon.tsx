"use client";

import Link from "next/link";
import { ArrowLeft, type Icon as PhIcon } from "@phosphor-icons/react";
import Navbar from "./Navbar";
import Footer from "./Footer";

type ComingSoonProps = {
  icon: PhIcon;
  title: string;
  description: string;
  iconTint?: string;
  iconBg?: string;
};

export default function ComingSoon({
  icon: Icon,
  title,
  description,
  iconTint = "text-primary",
  iconBg = "bg-primary/10",
}: ComingSoonProps) {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />

      <main className="flex-1 flex items-center justify-center px-6 pt-8 pb-20 max-md:px-4 max-md:pt-[88px]">
        <div className="w-full max-w-[560px] rounded-2xl border border-border/70 bg-white p-10 text-center shadow-[0_8px_40px_rgba(0,0,0,0.05)] max-md:p-7 max-md:rounded-xl">
          <div
            className={`mx-auto flex h-20 w-20 items-center justify-center rounded-3xl ${iconBg} ring-1 ring-black/[0.04] max-md:h-16 max-md:w-16 max-md:rounded-2xl`}
          >
            <Icon size={40} weight="duotone" className={`${iconTint} max-md:!size-[30px]`} />
          </div>

          <div className="mt-5 flex items-center justify-center">
            <span className="rounded-full border border-amber-200/60 bg-amber-50/80 px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-amber-700">
              Coming soon
            </span>
          </div>

          <h1 className="mt-4 text-3xl font-black tracking-tight text-foreground max-md:text-2xl">
            {title}
          </h1>
          <p className="mx-auto mt-3 max-w-[420px] text-sm leading-relaxed text-muted max-md:text-[13px]">
            {description}
          </p>

          <Link
            href="/home"
            className="mt-7 inline-flex items-center gap-1.5 rounded-xl border-[1.5px] border-foreground/15 bg-white px-4 py-2 text-sm font-semibold text-foreground/80 transition-colors hover:border-foreground/40 hover:bg-surface hover:text-foreground"
          >
            <ArrowLeft size={14} weight="bold" />
            Back to Home
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
