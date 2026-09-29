"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  DotsThree,
  DotsThreeCircle,
  CaretRight,
  Sparkle,
  Handshake,
  Gift,
} from "@phosphor-icons/react";
import {
  NAV_ICON,
  NAV_PANEL,
  NAV_PANEL_LEFT,
  NAV_PANEL_LIGHT,
  RAIL_ICON,
  NEWS_HREF,
  NEWS_NAV,
} from "@/lib/tracks";
import { useUnreadNews } from "@/lib/news";

/**
 * "More" flyout — the low-frequency links, at both widths.
 *
 * It used to open on a **Studying** block in the compact variant: the track
 * switcher, which the mobile top bar had no room to carry as a control of its
 * own. There are no tracks to switch between now — Future is a group in the
 * one rail, English is reached by URL — so the block named a choice that no
 * longer exists, and the `active` prop that fed it went with it.
 */
export default function MoreMenu({
  variant = "sidebar",
  collapsed = false,
}: {
  variant?: "sidebar" | "compact";
  /** Icon-only rail — only for the tooltip; the layout is CSS. */
  collapsed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const compact = variant === "compact";
  // This menu is the only way to News at every width — the rail no longer
  // pins its own row — so both triggers have to carry the unread signal, or a
  // published post is invisible until someone opens the menu for another
  // reason. The dot is on the trigger, the count on the row it belongs to.
  const unreadNews = useUnreadNews();

  /* This component draws on two grounds. The sidebar variant lives in the
     Obsidian rail; the compact one hangs off the mobile top bar, which is
     still white because there is no rail under 901px. Everything below that
     differs between them differs only for that reason. */
  const panelClass = compact ? NAV_PANEL_LIGHT : NAV_PANEL;
  const headerClass = compact ? "text-muted" : "text-[var(--rail-dim)]";
  const iconClass = compact ? NAV_ICON : RAIL_ICON;
  const rowClass = compact
    ? "text-foreground/85 hover:bg-surface"
    : "text-[var(--rail-fg)] hover:bg-[var(--rail-hover)] hover:text-white";
  /* White on `--color-primary` is 2.47:1. On the rail the pill takes the
     accent and puts the navy back on top of it — 8.10:1 — rather than
     carrying the brand green's contrast problem into new chrome. */
  const pillClass = compact
    ? "bg-primary text-white"
    : "bg-[var(--rail-accent)] text-[var(--rail-edge)]";

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef}>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={unreadNews > 0 ? `More — ${unreadNews} unread` : "More"}
          className={`relative flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            open
              ? "bg-primary/10 text-primary"
              : "text-muted hover:bg-surface hover:text-foreground"
          }`}
        >
          <DotsThree size={24} weight="bold" />
          {unreadNews > 0 && (
            /* Bare dot, no count: the number belongs on the row it labels,
               inside the menu. Ringed in the bar's own white so it reads as a
               marker on the button rather than a smudge behind it. */
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-white" />
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={
            unreadNews > 0 ? `More — ${unreadNews} unread` : undefined
          }
          title={collapsed ? "More" : undefined}
          className={`relative flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[15px] font-semibold transition-colors rail-collapsed:justify-center rail-collapsed:px-0 ${
            open
              ? "bg-[var(--rail-active-bg)] text-[var(--rail-active-fg)]"
              : "text-[var(--rail-fg)] hover:bg-[var(--rail-hover)] hover:text-white"
          }`}
        >
          {/* Duotone circle rather than a bare ellipsis: every other rail icon
              is a duotone glyph, and three hairline dots read as disabled
              next to them. */}
          <DotsThreeCircle
            size={20}
            weight={open ? "fill" : "duotone"}
            className={open ? "text-[var(--rail-accent)]" : RAIL_ICON}
          />
          <span className="flex-1 text-left rail-collapsed:sr-only">More</span>
          {unreadNews > 0 && (
            /* Capped at 9 so the pill stays circular in the rail. Sits
               before the caret: the caret says "this opens", the badge says
               "there is something inside" — reversed, the count reads as a
               label on the caret. */
            <span
              aria-label={`${unreadNews} unread`}
              /* Collapsed, the pill rides the icon's corner, badge-style. */
              className={`flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-black leading-none rail-collapsed:absolute rail-collapsed:top-0 rail-collapsed:right-1 ${pillClass}`}
            >
              {unreadNews > 9 ? "9+" : unreadNews}
            </span>
          )}
          <CaretRight
            size={12}
            weight="bold"
            className="shrink-0 text-[var(--rail-dim)] rail-collapsed:hidden"
          />
        </button>
      )}

      {open && (
        <div
          role="menu"
          className={`fixed z-[80] ${panelClass} ${
            compact ? "right-3 top-[60px]" : `bottom-3 ${NAV_PANEL_LEFT}`
          }`}
        >
          <p
            className={`px-2.5 pb-1 pt-1 text-[10px] font-black uppercase tracking-[0.14em] ${headerClass}`}
          >
            Resources
          </p>
          {[
            { href: NEWS_NAV.href, label: NEWS_NAV.label, icon: NEWS_NAV.icon },
            { href: "/pricing", label: "Upgrade to Pro", icon: Sparkle },
            { href: "/partners", label: "Become a Partner", icon: Handshake },
          ].map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors ${rowClass}`}
              >
                <Icon size={19} weight="duotone" className={iconClass} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-bold">
                  {link.label}
                </span>
                {link.href === NEWS_HREF && unreadNews > 0 && (
                  <span
                    aria-label={`${unreadNews} unread`}
                    className={`flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-black leading-none ${pillClass}`}
                  >
                    {unreadNews > 9 ? "9+" : unreadNews}
                  </span>
                )}
              </Link>
            );
          })}
          <div
            aria-disabled="true"
            className={`flex cursor-not-allowed items-center gap-2.5 rounded-xl px-2.5 py-2 opacity-55 ${rowClass}`}
          >
            <Gift size={19} weight="duotone" className={iconClass} />
            <span className="min-w-0 flex-1 truncate text-[14px] font-bold">Invite a friend</span>
            <span className="rounded-full border border-current/20 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide">
              Coming soon
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
