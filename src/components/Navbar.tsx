"use client";

import { useEffect, useRef, useState, useSyncExternalStore, Suspense } from "react";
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
  Headphones,
  MicrophoneStage,
  ChartLineUp,
  Trophy,
  CaretDown,
  Check,
  ShieldCheck,
  YoutubeLogo,
  type Icon as PhIcon,
} from "@phosphor-icons/react";
import BottomNav from "./BottomNav";
import Banner from "./Banner";
import { useAuth } from "@/context/AuthContext";
import { isOwner } from "@/lib/admin";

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
      { href: "/videos", label: "Study Videos", icon: YoutubeLogo, tint: "text-red-500", match: (p) => p.startsWith("/videos") },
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
];

const products = [
  { key: "sat", label: "Academic", available: true },
  { key: "ielts", label: "General Training", available: true },
] as const;

type ProductKey = typeof products[number]["key"];

const PRODUCT_STORAGE_KEY = "get9.product";

function subscribeProduct(notify: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === PRODUCT_STORAGE_KEY) notify();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function readProduct(): ProductKey {
  try {
    const stored = window.localStorage.getItem(PRODUCT_STORAGE_KEY);
    if (stored === "sat" || stored === "ielts") return stored;
  } catch {
    /* private mode */
  }
  return "sat";
}

function NavbarContent() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const skillParam = searchParams.get("skill");
  const { user } = useAuth();
  const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001";
  const navSectionsForUser: NavSection[] = isOwner(user?.email)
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
  // Server snapshot "sat" matches SSR; client reads localStorage after hydrate.
  const product = useSyncExternalStore(subscribeProduct, readProduct, () => "sat" as const);
  const [productOpenMobile, setProductOpenMobile] = useState(false);
  const mobileSwitcherRef = useRef<HTMLDivElement | null>(null);

  const openSignIn = () => {
    setAuthView("signin");
    setAuthOpen(true);
  };
  const openSignUp = () => {
    setAuthView("signup");
    setAuthOpen(true);
  };

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (mobileSwitcherRef.current && !mobileSwitcherRef.current.contains(target)) {
        setProductOpenMobile(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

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

  const selectProduct = (key: ProductKey, available: boolean) => {
    if (!available) return;
    try {
      localStorage.setItem(PRODUCT_STORAGE_KEY, key);
    } catch {
      /* private mode */
    }
    // Same-tab updates don't fire the storage event — notify subscribers manually.
    window.dispatchEvent(
      new StorageEvent("storage", { key: PRODUCT_STORAGE_KEY, newValue: key }),
    );
    setProductOpenMobile(false);
    if (key === "ielts") {
      router.push("/ielts");
    } else if (key === "sat" && pathname === "/ielts") {
      router.push("/home");
    }
  };

  const activeProductLabel = products.find((p) => p.key === product)?.label ?? "Academic";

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
            src="/imora.png"
            alt="Get9"
            width={72}
            height={72}
            className="h-14 w-14 -mr-3 object-contain"
            quality={100}
            priority
          />
          <span className="text-[26px] font-black tracking-tight text-foreground">
            Get9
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
                            <span className="shrink-0 rounded-full bg-blue/10 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-blue">
                              New
                            </span>
                          )}
                          {item.badge === "soon" && (
                            <span className="shrink-0 rounded-full bg-amber-100/60 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-700">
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
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-2.5 py-2 text-sm font-bold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.98]"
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
            <div className="flex items-center gap-2">
              <Link
                href={user ? "/home" : "/"}
                className="flex items-center transition-opacity hover:opacity-80"
              >
                <Image
                  src="/imora.png"
                  alt="Logo"
                  width={72}
                  height={56}
                  className="-ml-1 -mr-2 h-[56px] w-[72px] object-contain"
                  quality={100}
                  priority
                />
                <span className="relative z-10 text-[24px] font-black tracking-tight text-foreground">
                  Get9
                </span>
              </Link>

              <div ref={mobileSwitcherRef} className="relative">
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={productOpenMobile}
                  onClick={() => setProductOpenMobile((v) => !v)}
                  className={`flex items-center gap-1 rounded-full border border-border/70 bg-white px-2.5 py-1 text-xs font-bold text-foreground transition-colors hover:border-foreground/30 hover:bg-surface ${
                    productOpenMobile ? "border-foreground/30 bg-surface" : ""
                  }`}
                >
                  <span className="tracking-tight">{activeProductLabel}</span>
                  <CaretDown
                    size={10}
                    weight="bold"
                    className={`text-muted transition-transform ${productOpenMobile ? "rotate-180 text-foreground" : ""}`}
                  />
                </button>

                {productOpenMobile && (
                  <div
                    role="listbox"
                    className="absolute left-0 top-full z-[70] mt-1 w-[160px] origin-top-left animate-[slideUp_0.16s_ease-out] rounded-xl border border-border/70 bg-white p-1 shadow-[0_12px_40px_rgba(0,0,0,0.10),0_2px_8px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.02]"
                  >
                    {products.map((p) => {
                      const isActive = p.key === product;
                      return (
                        <button
                          key={p.key}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          disabled={!p.available}
                          onClick={() => selectProduct(p.key, p.available)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm font-bold transition-colors ${
                            isActive
                              ? "bg-primary/10 text-primary"
                              : p.available
                                ? "text-foreground/85 hover:bg-surface hover:text-foreground"
                                : "cursor-not-allowed text-muted"
                          }`}
                        >
                          <span>{p.label}</span>
                          {isActive ? (
                            <Check size={13} weight="bold" className="text-primary" />
                          ) : !p.available ? (
                            <span className="rounded-full bg-amber-100/60 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-700">
                              Soon
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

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
    <Suspense fallback={<div className="w-[180px] shrink-0 bg-background border-r border-border min-h-screen hidden min-[901px]:block" />}>
      <NavbarContent />
    </Suspense>
  );
}
