"use client";

import Link from "next/link";
import { XLogo, InstagramLogo, YoutubeLogo } from "@phosphor-icons/react";

const links = [
  { label: "About", href: "#" },
  { label: "Courses", href: "/courses" },
  { label: "Privacy", href: "#" },
  { label: "Terms", href: "#" },
];

const socials = [
  { Icon: XLogo, label: "Twitter", href: "#" },
  { Icon: InstagramLogo, label: "Instagram", href: "#" },
  { Icon: YoutubeLogo, label: "YouTube", href: "#" },
];

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-background py-6">
      <div className="mx-auto flex max-w-[1120px] flex-col items-center gap-3 px-6 text-center">
        <nav className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-[13px] text-muted-foreground">
          {links.map((link) => (
            <span key={link.label} className="flex items-center gap-x-1.5">
              <Link
                href={link.href}
                className="transition-colors hover:text-foreground"
              >
                {link.label}
              </Link>
              <span aria-hidden className="text-muted-foreground/50">•</span>
            </span>
          ))}
          <span>Imora &copy; {year}</span>
        </nav>

        <div className="flex items-center gap-4 text-muted-foreground">
          {socials.map(({ Icon, label, href }) => (
            <Link
              key={label}
              href={href}
              aria-label={label}
              className="transition-colors hover:text-foreground"
            >
              <Icon size={16} weight="regular" />
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
