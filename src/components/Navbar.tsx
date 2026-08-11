"use client";

import { useEffect, useState, Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  SunHorizon,
  UserCircle,

  BookOpenText,
  Cards,
  Exam,
  Sparkle,
  ChatTeardropText,
  CalendarCheck,
  GraduationCap,
  Buildings,
  Headphones,
  MicrophoneStage,
  ChartLineUp,
  Trophy,
  ShieldCheck,
  Newspaper,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import BottomNav from "./BottomNav";
import Banner from "./Banner";
import { useAuth } from "@/context/AuthContext";


// Auth modal is rarely opened — keep it out of the initial nav JS chunk.
const AuthModal = dynamic(() => import("./AuthModal"), { ssr: false });

type NavItem = {
  href: string;
  label: string;
  icon: PhIcon;
  tint: string;
  badge?: "new" | "soon";
  match?: (path: string, skill: string | null) => boolean;
};

type NavSection = {
  header?: string;
  items: NavItem[];
};

const navSections: NavSection[] = [
  {
    items: [
      { href: "/home", label: "Today", icon: SunHorizon, tint: "text-amber-500" },
      { href: "/planner", label: "Study Plan", icon: CalendarCheck, tint: "text-violet-500" },
    ],
  },
  {
    header: "Practice",
    items: [
      { href: "/drills/reading",   label: "Reading Drills",   icon: BookOpenText, tint: "text-primary", match: (p) => p.startsWith("/drills/reading") || (p.startsWith("/drills") && !p.startsWith("/drills/listening") && !p.startsWith("/drills/dictation")) },
      { href: "/drills/listening", label: "Listening Drills", icon: Headphones,   tint: "text-cyan-500", match: (p) => p.startsWith("/drills/listening") || p.startsWith("/drills/dictation") || p.includes("skill=listening") },
      { href: "/tests", label: "Mock Tests", icon: Exam, tint: "text-blue", match: (p) => p.startsWith("/tests") },
    ],
  },
  {
    header: "Learn",
    items: [
      { href: "/courses", label: "Lessons", icon: GraduationCap, tint: "text-emerald-500", match: (p) => p.startsWith("/courses") },
      { href: "/vocabulary", label: "Vocabulary", icon: Cards, tint: "text-amber-500", match: (p) => p.startsWith("/vocabulary") },
      { href: "/podcast", label: "Podcast Room", icon: MicrophoneStage, tint: "text-cyan-500", match: (p) => p.startsWith("/podcast") },
      { href: "/articles", label: "Articles", icon: Newspaper, tint: "text-red-500", badge: "soon", match: (p) => p.startsWith("/articles") },
      { href: "/ai", label: "AI Tutor", icon: ChatTeardropText, tint: "text-blue" },
    ],
  },
  {
    header: "Progress",
    items: [
      { href: "/progress/attempts", label: "My Progress", icon: ChartLineUp, tint: "text-violet-500" },
      { href: "/leaderboard", label: "Leaderboard", icon: Trophy, tint: "text-amber-500" },
    ],
  },
  {
    header: "Admission",
    items: [
      { href: "/admission", label: "Admission", icon: Buildings, tint: "text-rose-500", badge: "new", match: (p) => p === "/admission" },
      { href: "/admission/universities", label: "Universities", icon: GraduationCap, tint: "text-amber-500", match: (p) => p.startsWith("/admission/universities") },
    ],
  },
];

function NavbarContent() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const skillParam = searchParams.get("skill");
  const { user, isAdmin } = useAuth();
  const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001";
  const navSectionsForUser: NavSection[] = isAdmin
    ? [
        ...navSections,
        {
          header: "Admin",
          items: [
            {
              href: adminUrl,
              label: "Admin",
              icon: ShieldCheck,
              tint: "text-foreground",
              match: () => false,
            },
          ],
        },
      ]
    : navSections;
  const [authOpen, setAuthOpen] = useState(false);
  const [authView, setAuthView] = useState<"signin" | "signup">("signin");

  const openSignIn = () => {
    setAuthView("signin");
    setAuthOpen(true);
  };
  const openSignUp = () => {
    setAuthView("signup");
    setAuthOpen(true);
  };

  // After first paint, warm the routes users open most — makes nav feel instant.
  useEffect(() => {
    const routes = [
      "/home",
      "/drills/reading",
      "/drills/listening",
      "/tests",
      "/courses/all",
      "/planner",
      "/vocabulary",
      "/admission",
    ];
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      for (const href of routes) {
        try {
          router.prefetch(href);
        } catch {
          /* prefetch is best-effort */
        }
      }
    };
    // Prefer idle; fall back so mobile Safari still prefetches.
    const ric = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      }
    ).requestIdleCallback;
    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    if (typeof ric === "function") {
      idleId = ric(run, { timeout: 2500 });
    } else {
      timeoutId = setTimeout(run, 1200);
    }
    return () => {
      cancelled = true;
      if (idleId != null) {
        (
          window as Window & { cancelIdleCallback?: (id: number) => void }
        ).cancelIdleCallback?.(idleId);
      }
      if (timeoutId != null) clearTimeout(timeoutId);
    };
  }, [router]);

  return (
    <>
      {/* ── Desktop sidebar ── */}
      <aside
        className="fixed inset-y-0 left-0 z-[60] hidden w-[180px] flex-col border-r border-border/70 bg-white/95 backdrop-blur-xl min-[901px]:flex"
        aria-label="Primary navigation"
      >
        {/* Logo */}
        <Link
          href={user ? "/home" : "/"}
          className="flex h-[72px] shrink-0 items-center pl-0 transition-opacity hover:opacity-90"
        >
          <Image
            src="/imora.webp"
            alt="Imora"
            width={72}
            height={72}
            className="h-14 w-14 -mr-3 object-contain"
            quality={100}
            priority
          />
          <span className="text-[26px] font-black tracking-tight text-foreground">
            Imora
          </span>
        </Link>



        {/* Nav items */}
        <nav className="flex-1 overflow-y-auto px-2 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {navSectionsForUser.map((section, sIdx) => (
            <div key={section.header ?? `top-${sIdx}`}>
              {section.header && (
                <p className="px-2 pt-3 pb-1 text-[10px] font-black uppercase tracking-[0.14em] text-muted">
                  {section.header}
                </p>
              )}
              <ul className="flex flex-col gap-0.5">
                {section.items.map((item) => {
                  const isActive = item.match ? item.match(pathname, skillParam) : pathname === item.href;
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`group flex items-center gap-2 rounded-lg px-2 py-2 text-[15px] font-semibold transition-all ${
                          isActive
                            ? "bg-primary/10 text-primary"
                            : "text-foreground/80 hover:bg-surface hover:text-foreground"
                        }`}
                      >
                        <Icon
                          size={20}
                          weight={isActive ? "fill" : "duotone"}
                          className={isActive ? "text-primary" : item.tint}
                        />
                        <div className="flex flex-1 items-center gap-1.5 min-w-0">
                          <span className="truncate">{item.label}</span>
                          {item.badge === "new" && (
                            <span className="tag shrink-0 uppercase tracking-wider text-blue">
                              New
                            </span>
                          )}
                          {item.badge === "soon" && (
                            <span className="tag shrink-0 uppercase tracking-wider text-amber-600">
                              Soon
                            </span>
                          )}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

        </nav>

        {/* Pinned bottom section */}
        <div className="shrink-0 border-t border-border/60 bg-surface/40 px-2.5 pt-2.5 pb-2.5">

          {user ? (
            <Link
              href="/profile"
              className={`flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 transition-colors ${
                pathname === "/profile"
                  ? "bg-primary/10 text-primary"
                  : "text-foreground/85 hover:bg-white hover:text-foreground"
              }`}
            >
              {user.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.photoURL}
                  alt={user.displayName || "Profile"}
                  width={28}
                  height={28}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-border"
                />
              ) : (
                <UserCircle
                  size={26}
                  weight={pathname === "/profile" ? "fill" : "duotone"}
                  className={`shrink-0 ${pathname === "/profile" ? "text-primary" : "text-foreground/70"}`}
                />
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-bold">
                {user.displayName?.split(" ")[0] || "Profile"}
              </span>
            </Link>
          ) : (
            <div className="flex flex-col gap-1.5">
              <button
                onClick={openSignUp}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 py-2 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98]"
              >
                <Sparkle size={13} weight="fill" />
                Sign Up
              </button>
              <button
                onClick={openSignIn}
                className="w-full rounded-lg border-[1.5px] border-foreground/85 bg-white px-2.5 py-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-foreground hover:text-white"
              >
                Log In
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* ── Mobile top bar ── */}
      <div className="sticky top-0 z-[60] w-full min-[901px]:hidden">
        <nav className="w-full border-b border-border bg-white/90 backdrop-blur-xl">
          <div className="flex h-[56px] w-full items-center justify-between px-4">
            <Link
              href={user ? "/home" : "/"}
              className="flex items-center transition-opacity hover:opacity-80"
            >
              <Image
                src="/imora.webp"
                alt="Logo"
                width={72}
                height={56}
                className="-ml-1 -mr-2 h-[56px] w-[72px] object-contain"
                quality={100}
                priority
              />
              <span className="relative z-10 text-[24px] font-black tracking-tight text-foreground">
                Imora
              </span>
            </Link>

            {user ? (
              <Link
                href="/profile"
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-all ${
                  pathname === "/profile"
                    ? "bg-primary/10 text-primary"
                    : "text-muted hover:bg-surface hover:text-foreground"
                }`}
              >
                <UserCircle size={24} weight={pathname === "/profile" ? "fill" : "duotone"} />
              </Link>
            ) : (
              <button
                onClick={openSignIn}
                className="rounded-full border-[1.5px] border-foreground px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-foreground hover:text-white"
              >
                Sign in
              </button>
            )}
          </div>
        </nav>
        <Banner />
      </div>

      {/* Desktop banner directly under main area (top of content) */}
      <div className="hidden min-[901px]:block">
        <Banner />
      </div>

      <BottomNav />

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        initialView={authView}
      />
    </>
  );
}

export default function Navbar() {
  return (
    <Suspense fallback={
      <>
        <aside className="fixed inset-y-0 left-0 z-[60] hidden w-[180px] border-r border-border/70 bg-background min-[901px]:block" />
        <div className="sticky top-0 z-[60] w-full h-[56px] bg-white/90 border-b border-border min-[901px]:hidden" />
      </>
    }>
      <NavbarContent />
    </Suspense>
  );
}
