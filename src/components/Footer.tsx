"use client";

import Link from "next/link";
import Image from "next/image";
import { TelegramLogo } from "@phosphor-icons/react";
import { TELEGRAM_SUPPORT_URL } from "@/lib/telegram";

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="w-full border-t border-border bg-background py-8">
      <div className="mx-auto w-full max-w-[1120px] px-6 md:px-8">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="flex items-center gap-2 transition-opacity hover:opacity-90"
            >
              <Image
                src="/imora.png"
                alt="Get9"
                width={24}
                height={24}
                className="h-6 w-6 object-contain"
              />
              <span className="text-sm font-bold tracking-tight text-foreground">
                Get9
              </span>
            </Link>
            <span className="hidden text-xs text-muted-foreground/40 sm:inline">
              ·
            </span>
            <p className="text-xs text-muted-foreground">© {year} Get9</p>
          </div>

          <nav className="flex items-center gap-5 text-xs">
            <Link
              href="/pricing"
              className="text-muted-foreground transition-colors hover:text-brand-primary"
            >
              Pricing
            </Link>
            <Link
              href="/pricing#faq"
              className="text-muted-foreground transition-colors hover:text-brand-primary"
            >
              FAQ
            </Link>
            <a
              href={TELEGRAM_SUPPORT_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Telegram support @askget9"
              className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-brand-primary"
            >
              <TelegramLogo size={14} weight="bold" />
              Support
            </a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
