"use client";

import { useEffect, useState, Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  UserCircle,
  Sparkle,
  ShieldCheck,
} from "@phosphor-icons/react";
import BottomNav from "./BottomNav";
import Banner from "./Banner";
import { useAuth } from "@/context/AuthContext";
import MoreMenu from "@/components/track/MoreMenu";
import NavFlyout from "@/components/track/NavFlyout";
import {
  getTrack,
  isNavGroup,
  navSectionsFor,
  trackFromPath,
  type NavSection,
} from "@/lib/tracks";


// Auth modal is rarely opened — keep it out of the initial nav JS chunk.
const AuthModal = dynamic(() => import("./AuthModal"), { ssr: false });


function NavbarContent() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const skillParam = searchParams.get("skill");
  const { user, isAdmin } = useAuth();
  const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL || "http://localhost:3001";
  const activeTrack = getTrack(trackFromPath(pathname));
  const trackSections: NavSection[] = navSectionsFor(activeTrack);
  const navSectionsForUser: NavSection[] = isAdmin
    ? [
        ...trackSections,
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
    : trackSections;
  const [authOpen, setAuthOpen] = useState(false);
  const [authView, setAuthView] = useState<"signin" | "signup">("signin");
  /* Which flyout group is open, held here rather than in each NavFlyout so
     hovering from one group row to the next swaps panels instead of stacking
     them. Groups are keyed by label; they are unique within a rail. */
  const [openGroup, setOpenGroup] = useState<string | null>(null);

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
      "/kasb/it",
      "/kasb/moliya",
      "/kasb/tibbiyot",
      "/kasb/talim",
      "/kasb/turizm",
      "/kasb/qurilish",
      "/kasb/huquq",
      "/kasb/marketing",
      "/kasb/logistika",
      "/kasb/sanoat",
      "/kasb/kadrlar",
      "/kasb/jurnalistika",
      "/kasb/dizayn",
      "/kasb/energetika",
      "/kasb/aviatsiya",
      "/kasb/psixologiya",
      "/kasb/tadqiqot",
      "/kasb/ekologiya",
      "/kasb/dengiz",
      "/kasb/oyin",
      "/kasb/kino",
      "/kasb/veterinariya",
      "/kasb/moda",
      "/kasb/diplomatiya",
      "/kasb/sport",
      "/kasb/arxitektura",
      "/kasb/aktuar",
      "/kasb/musiqa",
      "/kasb/kosmik",
      "/kasb/mehmonxona",
      "/kasb/sotsial",
      "/kasb/patent",
      "/kasb/oziqovqat",
      "/kasb/yadro",
      "/kasb/farmatsevt",
      "/kasb/radiologiya",
      "/kasb/klimat",
      "/kasb/robotika",
      "/kasb/gemmologiya",
      "/kasb/bioinformatika",
      "/kasb/logopediya",
      "/kasb/geologiya",
      "/kasb/kiberxavfsizlik",
      "/kasb/shahar",
      "/kasb/okyanografiya",
      "/kasb/sanat",
      "/kasb/perfuziya",
      "/kasb/tarjimon",
      "/kasb/fotografiya",
      "/kasb/dietologiya",
      "/news",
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
                {section.items.map((entry) => {
                  /* A group is a rail row that opens a panel instead of
                     navigating — see NavGroup in lib/tracks.ts for which
                     surfaces earn one. */
                  if (isNavGroup(entry)) {
                    return (
                      <li key={entry.label}>
                        <NavFlyout
                          group={entry}
                          skill={skillParam}
                          openId={openGroup}
                          onOpenChange={setOpenGroup}
                        />
                      </li>
                    );
                  }
                  const item = entry;
                  const isActive = item.match ? item.match(pathname, skillParam) : pathname === item.href;
                  const Icon = item.icon;
                  return (
                    /* Keyed by label, not href: several "soon" items in a
                       section share the track-hub href. */
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        className={`group flex items-center gap-2 rounded-lg py-2 pl-2 pr-1 text-[15px] font-semibold transition-all ${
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
                        <div className="flex flex-1 items-center gap-1 min-w-0">
                          <span className="truncate">{item.label}</span>
                          {item.badge === "new" && (
                            <span className="tag shrink-0 uppercase tracking-wider text-blue">
                              New
                            </span>
                          )}
                          {item.badge === "soon" && (
                            /* 9px, no tracking: at 11px the badge pushed
                               "Vocabulary" and "Leaderboard" into an ellipsis
                               on a 180px rail. 9px alone was still 5px short
                               for "Leaderboard" — hence the row's pr-1 and the
                               gap-1 above. "Leaderboard" + "Soon" is now the
                               widest pairing the rail fits, with ~1px spare:
                               a longer badged label needs a wider rail, not
                               another shave here. */
                            <span className="tag shrink-0 !text-[9px] uppercase text-amber-600">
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
          <div className="pb-1">
            {/* News used to sit here as its own pinned row. It is inside More
                now at every width, which is why that trigger carries the unread
                badge — the footer is two rows of chrome above the profile, and
                a third made the rail bottom read as a list of destinations
                rather than the app's edge. */}
            <MoreMenu active={activeTrack} />
          </div>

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
                alt="Imora"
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

            <div className="flex items-center gap-2">
              <MoreMenu active={activeTrack} variant="compact" />

              {user ? (
              <Link
                href="/profile"
                aria-label="Profile"
                className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-full transition-all ${
                  pathname === "/profile"
                    ? "bg-primary/10 text-primary"
                    : "text-muted hover:bg-surface hover:text-foreground"
                }`}
              >
                {user.photoURL ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.photoURL}
                    alt=""
                    width={36}
                    height={36}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <UserCircle size={24} weight={pathname === "/profile" ? "fill" : "duotone"} />
                )}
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
