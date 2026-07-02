"use client";

import Link from "next/link";
import Image from "next/image";
import { XLogo, InstagramLogo, YoutubeLogo, TelegramLogo } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

interface FooterProps {
  dark?: boolean;
}

export default function Footer({ dark = false }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className={cn(
      "border-t w-full py-12 transition-colors duration-300",
      dark ? "bg-stage border-[#1b3d27]/20 text-[#faf7f0]/85" : "bg-[#f7f8fa] border-border text-foreground"
    )}>
      <div className={cn(
        "mx-auto w-full px-6 md:px-8",
        dark ? "container-wide" : "max-w-[1120px]"
      )}>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
          {/* Brand Column */}
          <div className="md:col-span-2 flex flex-col items-start gap-4">
            <Link href="/" className="flex items-center gap-2 transition-opacity hover:opacity-90">
              <Image
                src="/imora.png"
                alt="Get9"
                width={32}
                height={32}
                className="h-8 w-8 object-contain"
              />
              <span className={cn(
                "text-xl font-black tracking-tight",
                dark ? "text-[#faf7f0]" : "text-foreground"
              )}>
                Get9
              </span>
            </Link>
            <p className={cn(
              "text-[13px] leading-relaxed max-w-[260px]",
              dark ? "text-[#faf7f0]/60" : "text-muted-foreground"
            )}>
              The AI-native IELTS operating system. Built for candidates who are serious about their band.
            </p>
            <div className={cn(
              "rounded-xl border px-3.5 py-2.5 max-w-[260px] text-xs transition-all",
              dark 
                ? "border-emerald-950 bg-emerald-950/20 text-emerald-100/80 hover:border-emerald-900/40" 
                : "border-border bg-white text-muted-foreground hover:bg-white/80 shadow-sm"
            )}>
              <span className="font-bold block mb-0.5">Get9 Pro Plan</span>
              Unlock unlimited mock tests &amp; AI evaluation from{" "}
              <Link href="/pricing" className={cn(
                "font-black underline underline-offset-2",
                dark ? "text-emerald-400 hover:text-emerald-300" : "text-brand-primary hover:text-brand-wine"
              )}>
                83,333 so&apos;m/mo
              </Link>.
            </div>
          </div>

          {/* Column 2: Practice */}
          <div className="flex flex-col gap-3">
            <h4 className={cn(
              "text-[11px] font-bold uppercase tracking-wider",
              dark ? "text-[#faf7f0]/40" : "text-muted-foreground/60"
            )}>
              Practice
            </h4>
            <nav className="flex flex-col gap-2.5 text-[13px]">
              <Link href="/courses" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>Courses</Link>
              <Link href="/tests" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>Mock Tests</Link>
              <Link href="/drills" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>Drills</Link>
              <Link href="/ai" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>AI Feedback</Link>
            </nav>
          </div>

          {/* Column 3: Platform */}
          <div className="flex flex-col gap-3">
            <h4 className={cn(
              "text-[11px] font-bold uppercase tracking-wider",
              dark ? "text-[#faf7f0]/40" : "text-muted-foreground/60"
            )}>
              Platform
            </h4>
            <nav className="flex flex-col gap-2.5 text-[13px]">
              <Link href="/#skills" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>The Engine</Link>
              <Link href="/#grading" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>Live Grading</Link>
              <Link href="/#method" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>The Method</Link>
              <Link href="/pricing" className={cn("font-semibold transition-colors", dark ? "text-[#faf7f0]/90 hover:text-[#faf7f0]" : "text-foreground hover:text-primary")}>Pricing</Link>
            </nav>
          </div>

          {/* Column 4: Contact & Legal */}
          <div className="flex flex-col gap-3">
            <h4 className={cn(
              "text-[11px] font-bold uppercase tracking-wider",
              dark ? "text-[#faf7f0]/40" : "text-muted-foreground/60"
            )}>
              Support &amp; Legal
            </h4>
            <nav className="flex flex-col gap-2.5 text-[13px]">
              <a 
                href="https://t.me/avazbek" 
                target="_blank" 
                rel="noopener noreferrer" 
                className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}
              >
                Contact Support
              </a>
              <Link href="/pricing#faq" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>FAQ</Link>
              <Link href="#" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>Terms of Service</Link>
              <Link href="#" className={cn("transition-colors", dark ? "hover:text-[#faf7f0]" : "hover:text-primary")}>Privacy Policy</Link>
            </nav>
          </div>
        </div>

        {/* Divider */}
        <div className={cn(
          "h-[1px] my-8 w-full",
          dark ? "bg-paper-line/10" : "bg-border/60"
        )} />

        {/* Bottom Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className={cn(
            "text-xs",
            dark ? "text-[#faf7f0]/40" : "text-muted-foreground"
          )}>
            &copy; {year} Get9 Education. All rights reserved.
          </p>

          {/* Socials */}
          <div className="flex items-center gap-3">
            {[
              { Icon: TelegramLogo, label: "Telegram", href: "https://t.me/get9uzbot" },
              { Icon: InstagramLogo, label: "Instagram", href: "#" },
              { Icon: YoutubeLogo, label: "YouTube", href: "#" },
              { Icon: XLogo, label: "Twitter", href: "#" },
            ].map(({ Icon, label, href }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                className={cn(
                  "transition-colors p-2 rounded-xl border",
                  dark
                    ? "border-emerald-950 bg-emerald-950/20 text-[#faf7f0]/50 hover:text-[#faf7f0] hover:bg-emerald-950/40 hover:border-emerald-900/40"
                    : "border-border bg-white text-muted-foreground hover:text-foreground hover:bg-muted/10 shadow-3xs"
                )}
              >
                <Icon size={16} weight="bold" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
