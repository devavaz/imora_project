"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  DotsThree,
  DotsThreeCircle,
  CaretRight,
  Check,
  Sparkle,
  Handshake,
  Gift,
} from "@phosphor-icons/react";
import { NAV_ICON, NEWS_HREF, NEWS_NAV, TRACKS, type Track } from "@/lib/tracks";
import { useUnreadNews } from "@/lib/news";

/**
 * "More" flyout — holds the exam switcher plus low-frequency links.
 *
 * The trigger is the bare word "More": the active exam shows only once the
 * menu is open, as the checked row. Nothing else on screen names the current
 * exam, so a second surface will be needed once Multilevel goes live.
 */
export default function MoreMenu({
  active,
  variant = "sidebar",
}: {
  active: Track;
  variant?: "sidebar" | "compact";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const compact = variant === "compact";
  // This menu is the only way to News at every width — the rail no longer
  // pins its own row — so both triggers have to carry the unread signal, or a
  // published post is invisible until someone opens the menu for another
  // reason. The dot is on the trigger, the count on the row it belongs to.
  const unreadNews = useUnreadNews();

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
          aria-label={unreadNews > 0 ? `More — ${unreadNews} unread` : undefined}
          className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[15px] font-semibold transition-colors ${
            open
              ? "bg-primary/10 text-primary"
              : "text-foreground/80 hover:bg-surface hover:text-foreground"
          }`}
        >
          {/* Duotone circle rather than a bare ellipsis: every other rail icon
              is a duotone glyph, and three hairline dots read as disabled
              next to them. */}
          <DotsThreeCircle
            size={20}
            weight={open ? "fill" : "duotone"}
            className={open ? "text-primary" : NAV_ICON}
          />
          <span className="flex-1 text-left">More</span>
          {unreadNews > 0 && (
            /* Capped at 9 so the pill stays circular on a 180px rail. Sits
               before the caret: the caret says "this opens", the badge says
               "there is something inside" — reversed, the count reads as a
               label on the caret. */
            <span
              aria-label={`${unreadNews} unread`}
              className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-black leading-none text-white"
            >
              {unreadNews > 9 ? "9+" : unreadNews}
            </span>
          )}
          <CaretRight size={12} weight="bold" className="shrink-0 text-muted" />
        </button>
      )}

      {open && (
        <div
          role="menu"
          className={`fixed z-[80] w-[264px] rounded-2xl border border-border bg-white p-1.5 shadow-2xl shadow-black/[0.12] ${
            compact ? "right-3 top-[60px]" : "bottom-3 left-[188px]"
          }`}
        >
          <p className="px-2.5 pb-1 pt-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-muted">
            Studying
          </p>
          {TRACKS.map((track) => {
            const isActive = track.id === active.id;
            const Icon = track.icon;
            return (
              <Link
                key={track.id}
                href={track.home}
                role="menuitem"
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors ${
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-foreground/85 hover:bg-surface"
                }`}
              >
                <Icon
                  size={19}
                  weight={isActive ? "fill" : "duotone"}
                  className={isActive ? "text-primary" : NAV_ICON}
                />
                <span className="min-w-0 flex-1 truncate text-[14px] font-bold">
                  {track.label}
                </span>
                {isActive ? (
                  <Check size={15} weight="bold" className="shrink-0" />
                ) : track.status === "soon" ? (
                  <span className="tag shrink-0 !text-[9px] uppercase text-amber-600">
                    Soon
                  </span>
                ) : null}
              </Link>
            );
          })}

          <div className="my-1 h-px bg-border/70" />

          <p className="px-2.5 pb-1 pt-1 text-[10px] font-black uppercase tracking-[0.14em] text-muted">
            Resources
          </p>
          {[
            { href: NEWS_NAV.href, label: NEWS_NAV.label, icon: NEWS_NAV.icon },
            { href: "/pricing", label: "Upgrade to Pro", icon: Sparkle },
            // Above Partner on purpose: every reader can send an invite, only
            // a teacher can become one.
            { href: "/invite", label: "Invite a friend", icon: Gift },
            { href: "/partners", label: "Become a Partner", icon: Handshake },
          ].map((link) => {
            const Icon = link.icon;
            return (
              <Link
                key={link.href}
                href={link.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-foreground/85 transition-colors hover:bg-surface"
              >
                <Icon size={19} weight="duotone" className={NAV_ICON} />
                <span className="min-w-0 flex-1 truncate text-[14px] font-bold">
                  {link.label}
                </span>
                {link.href === NEWS_HREF && unreadNews > 0 && (
                  <span
                    aria-label={`${unreadNews} unread`}
                    className="flex h-[18px] min-w-[18px] shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-black leading-none text-white"
                  >
                    {unreadNews > 9 ? "9+" : unreadNews}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
