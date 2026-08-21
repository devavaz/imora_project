"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserCircle } from "@phosphor-icons/react";
import { getTrack, trackFromPath } from "@/lib/tracks";

/**
 * Mobile bottom bar. Items come from the active track so switching exams does
 * not leave IELTS destinations sitting under a DTM sidebar; Profile is always
 * last. Laid out with flex rather than a fixed column count because tracks
 * carry different numbers of items.
 */
export default function BottomNav() {
  const pathname = usePathname() ?? "";
  const track = getTrack(trackFromPath(pathname));

  const items = [
    ...track.mobileItems,
    { href: "/profile", label: "Profile", icon: UserCircle, tint: "", match: undefined },
  ];

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border/80 bg-white/95 px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2 backdrop-blur-xl min-[901px]:hidden"
    >
      <div className="mx-auto flex max-w-[430px] gap-1">
        {items.map((item) => {
          const isActive = item.match
            ? item.match(pathname, null)
            : pathname === item.href;
          const Icon = item.icon;

          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2.5 text-[10px] font-bold transition-all ${
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-muted hover:bg-surface hover:text-foreground"
              }`}
            >
              <Icon size={20} weight={isActive ? "fill" : "duotone"} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
