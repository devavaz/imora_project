"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  GraduationCap,
  SunHorizon,
  UserCircle,
  Headphones,
  Exam,
} from "@phosphor-icons/react";

const navItems = [
  { href: "/home", label: "Today", icon: SunHorizon },
  { href: "/tests", label: "Practice", icon: Exam, match: (p: string) => p.startsWith("/tests") || p.startsWith("/drills") },
  { href: "/courses", label: "Lessons", icon: GraduationCap, match: (p: string) => p.startsWith("/courses") },
  { href: "/podcast", label: "Podcast", icon: Headphones, match: (p: string) => p.startsWith("/podcast") },
  { href: "/profile", label: "Profile", icon: UserCircle },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-border/80 bg-white/95 px-3 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2 backdrop-blur-xl min-[901px]:hidden">
      <div className="mx-auto grid max-w-[430px] grid-cols-5 gap-1">
        {navItems.map((item) => {
          const isActive = item.match ? item.match(pathname) : pathname === item.href;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 rounded-2xl px-2 py-2.5 text-[10px] font-bold transition-all ${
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
