"use client";

import Link from "next/link";
import { TelegramLogo } from "@phosphor-icons/react";
import { TELEGRAM_SUPPORT_URL } from "@/lib/telegram";

const PRODUCT = [
  { href: "/tests", label: "Mock tests" },
  { href: "/drills", label: "Drills" },
  { href: "/podcast", label: "Podcast Room" },
  { href: "/vocabulary", label: "Vocabulary" },
] as const;

const COMPANY = [
  { href: "/pricing", label: "Pricing" },
  { href: "/pricing#faq", label: "FAQ" },
  { href: "/profile/about", label: "About" },
] as const;

const LEGAL = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/refund-policy", label: "Refund Policy" },
] as const;

function FooterLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="text-[13.5px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
    >
      {label}
    </Link>
  );
}

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative w-full overflow-hidden border-t border-border/60 bg-[#f7f8f6]">
      {/* Soft brand glow — startup “product” feel without noise */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-[min(720px,100%)] -translate-x-1/2 rounded-full bg-brand-primary/[0.07] blur-3xl"
      />

      <div className="relative mx-auto w-full max-w-[1120px] px-6 py-12 md:px-8 md:py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Brand column */}
          <div className="sm:col-span-2 lg:col-span-4">
            <p className="text-[15px] font-semibold tracking-tight text-foreground">
              Get9
            </p>
            <p className="mt-2 max-w-[280px] text-[13.5px] leading-relaxed text-muted-foreground">
              Master IELTS by doing — real Cambridge practice, drills, and AI
              feedback in one place.
            </p>
            <a
              href={TELEGRAM_SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex h-9 items-center gap-2 rounded-full border border-border/80 bg-white px-3.5 text-[13px] font-medium text-foreground shadow-sm transition-all hover:border-brand-primary/40 hover:text-brand-primary"
            >
              <TelegramLogo size={16} weight="fill" className="text-[#2AABEE]" aria-hidden />
              Chat on Telegram
            </a>
          </div>

          {/* Product */}
          <div className="lg:col-span-3 lg:col-start-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
              Product
            </p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {PRODUCT.map((item) => (
                <li key={item.href}>
                  <FooterLink href={item.href} label={item.label} />
                </li>
              ))}
            </ul>
          </div>

          {/* Company */}
          <div className="lg:col-span-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
              Company
            </p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {COMPANY.map((item) => (
                <li key={item.href}>
                  <FooterLink href={item.href} label={item.label} />
                </li>
              ))}
              <li>
                <a
                  href={TELEGRAM_SUPPORT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[13.5px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
                >
                  Support
                </a>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div className="lg:col-span-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70">
              Legal
            </p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {LEGAL.map((item) => (
                <li key={item.href}>
                  <FooterLink href={item.href} label={item.label} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-border/70 pt-6 sm:flex-row">
          <p className="text-[12.5px] text-muted-foreground/80">
            © {year} Get9. All rights reserved.
          </p>
          <p className="flex items-center gap-2 text-[12.5px] text-muted-foreground/70">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full bg-brand-primary shadow-[0_0_0_3px_rgba(46,204,113,0.18)]"
              aria-hidden
            />
            Built for band-score gains
          </p>
        </div>
      </div>
    </footer>
  );
}
