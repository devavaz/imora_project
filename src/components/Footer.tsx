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
    <footer className="w-full border-t border-border/60 bg-[#f7f8f6] py-5">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col items-center justify-between gap-4 px-6 text-[13px] text-muted-foreground md:flex-row">
        {/* Left: Brand & Copyright */}
        <p className="font-medium text-foreground">
          © {year} Imora. All rights reserved.
        </p>

        {/* Right: Quick Links */}
        <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-6">
          <Link href="/terms" className="transition-colors hover:text-foreground">
            Terms
          </Link>
          <Link href="/privacy" className="transition-colors hover:text-foreground">
            Privacy
          </Link>
          <Link href="/refund-policy" className="transition-colors hover:text-foreground">
            Refunds
          </Link>
          <a
            href={TELEGRAM_SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-[#2AABEE] transition-opacity hover:opacity-80"
          >
            <TelegramLogo size={15} weight="fill" />
            Support
          </a>
        </div>
      </div>
    </footer>
  );
}
