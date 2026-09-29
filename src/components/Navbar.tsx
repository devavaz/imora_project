"use client";

import { useEffect, useState, Suspense, useRef, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  UserCircle,
  Sparkle,
  ShieldCheck,
  SignIn,
  CaretLeft,
} from "@phosphor-icons/react";
import BottomNav from "./BottomNav";
import Banner from "./Banner";
import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import MoreMenu from "@/components/track/MoreMenu";
import NavFlyout from "@/components/track/NavFlyout";
import {
  getTrack,
  isNavGroup,
  RAIL_ICON,
  navSectionsFor,
  trackFromPath,
  type NavSection,
} from "@/lib/tracks";


// Auth modal is rarely opened — keep it out of the initial nav JS chunk.
const AuthModal = dynamic(() => import("./AuthModal"), { ssr: false });

/** Read before paint by the inline script in app/layout.tsx — keep in step. */
const RAIL_STORAGE_KEY = "imora:rail";

/* `data-rail` on <html> is the switch; this lets React read it. */
function subscribeRail(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributeFilter: ["data-rail"] });
  return () => mo.disconnect();
}
const readRail = () => document.documentElement.dataset.rail === "collapsed";


function NavbarContent() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const searchParams = useSearchParams();
  const skillParam = searchParams.get("skill");
  const { user, isAdmin } = useAuth();
  /* The name the student set on /profile, not the Google account's. The two
     drift — a Google name can be a department or a nickname — and the rail
     showing one while /profile shows the other reads as a bug. Same fallback
     order as /profile, so the two can never disagree. */
  const { data: profileData } = useProfile();
  const displayName =
    (profileData as { displayName?: string } | undefined)?.displayName?.trim() ||
    user?.displayName ||
    user?.email?.split("@")[0] ||
    "Profile";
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
  /* Read from `data-rail` on <html>, which the layout script sets before
     hydration. Only the toggle's label and the collapsed rows' tooltips use
     it; all of the layout is CSS keyed on the attribute. */
  const collapsed = useSyncExternalStore(subscribeRail, readRail, () => false);
  const toggleRail = () => {
    const next = !collapsed;
    setOpenGroup(null);
    if (next) document.documentElement.dataset.rail = "collapsed";
    else delete document.documentElement.dataset.rail;
    try {
      if (next) localStorage.setItem(RAIL_STORAGE_KEY, "collapsed");
      else localStorage.removeItem(RAIL_STORAGE_KEY);
    } catch {
      /* private mode: the choice lasts until reload */
    }
  };

  const openSignIn = () => {
    setAuthView("signin");
    setAuthOpen(true);
  };
  const openSignUp = () => {
    setAuthView("signup");
    setAuthOpen(true);
  };

  /**
   * After first paint, warm the handful of routes a reader actually opens
   * next. Prefetching is a *sample*, not a sitemap.
   *
   * This list used to name all fifty career-map fields, which cost **986 KB of
   * RSC payloads on every page load of the entire site** — measured on
   * `/pricing`, a page with one link to `/job` and nothing else to do with
   * it. Fifty fields warmed so that the one a reader might open is instant is
   * a megabyte spent to save a hundred kilobytes, and it was spent on every
   * visit, including the visits that never touched the career map.
   *
   * `/job` is warmed instead: it is the door, and once a reader is standing
   * in it Next's own `<Link>` prefetching warms the fields actually on screen.
   *
   * Warmed once per page load, not once per `router` identity — that
   * dependency changed four times on a cold load, so every route in this list
   * was fetched four times over.
   */
  const warmed = useRef(false);
  useEffect(() => {
    if (warmed.current) return;
    warmed.current = true;

    const routes = [
      "/home",
      "/drills/reading",
      "/drills/listening",
      "/tests",
      "/courses/ielts",
      "/planner",
      "/vocabulary",
      "/admission",
      "/job",
      "/majors",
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
        /* Obsidian. Opaque, not `bg-white/95` with a blur: the rail is the
           app's edge, and a translucent edge shows the page sliding under it —
           harmless when both were white, a smear once they differ. The token
           block in globals.css carries the measured ratios. */
        className="group/rail fixed inset-y-0 left-0 z-[60] hidden w-[var(--rail)] flex-col border-r border-[var(--rail-edge)] bg-[var(--rail-bg)] transition-[width] duration-200 min-[901px]:flex"
        aria-label="Primary navigation"
      >
        {/* Collapse toggle. A pill straddling the rail's right edge, shown
            only while the pointer is inside the rail (or the button has
            keyboard focus) — chrome for chrome, it has no business in the
            reader's eyeline the rest of the time. */}
        <button
          type="button"
          onClick={toggleRail}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="absolute top-1/2 -right-3 z-10 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--rail-panel-edge)] bg-[var(--rail-bg)] text-[var(--rail-fg)] opacity-0 shadow-md transition-opacity duration-150 hover:text-white focus-visible:opacity-100 group-hover/rail:opacity-100"
        >
          <CaretLeft
            size={12}
            weight="bold"
            className={`transition-transform duration-200 ${collapsed ? "rotate-180" : ""}`}
          />
        </button>

        {/* Logo.

            `public/imora.webp` is cropped to the mark's own edges, so the box
            *is* the mark. Every lockup in the app used to render this asset
            through `object-contain` and then pull the wordmark back over the
            letterboxing with a negative margin — the file was 320x480 with the
            mark inside (53,128)-(266,332), so a `h-14 w-14` box drew a 25px
            mark sitting 15px in from its own left edge. That is why the icon
            read as undersized beside a 26px `font-black` word, and why the
            lockup's left edge agreed with the rail's icon column only by
            accident. Size the mark here; do not reintroduce a negative margin.

            **Size the word against the tile, not against the glyph inside
            it.** The mark is an app-icon squircle whose white swoosh is only
            37% of its own height, so matching the wordmark to *that* leaves the
            word looking half-finished. At 28/21 the cap height was 14.9 against
            a 28px tile — 53% — which is what "the text is not the same size as
            the logo" looks like. The pair reads as one size from about 0.6.

            **The mark is a standard step; the word is tuned to it.** A 28px
            mark (`h-7`, the 4px icon scale, one step above the rail's own 20px
            glyphs) sets the size, and the word is whatever puts its caps at a
            defensible fraction of that tile — 26px, cap 18.5, **0.66**. At 24px
            the caps reached only 0.61 and the tile overhung the word top and
            bottom; at 30px the pair matched at 0.67 but the whole lockup
            outweighed the nav beneath it. The tile is what moves on a standard
            step; the word follows it.

            **The gap is 3px, not the 6px it looks like it should be.** A flex
            gap is measured to the text's *origin*, and the "I" of a Geist Black
            "Imora" carries ~2.3px of left side bearing inside its own advance —
            so `gap-1.5` renders as an 8.3px hole (measured off a 2.89x capture)
            and the mark reads as parked beside the word rather than locked to
            it. 3px of gap is ~5.3px of daylight. Set this by measuring ink, not
            by reading the class.

            The lockup measures 16 + 28 + 3 + 73 = 120px of a 200px rail.
            `pl-4` puts the mark's left edge on 16px — the same x as every nav
            glyph below it. */}
        <Link
          href={user ? "/home" : "/"}
          className="flex h-14 shrink-0 items-center gap-[3px] pl-4 transition-opacity hover:opacity-90 rail-collapsed:justify-center rail-collapsed:pl-0"
        >
          <Image
            src="/imora.webp"
            alt="Imora"
            width={56}
            height={56}
            className="h-7 w-7 shrink-0"
            quality={100}
            priority
          />
          {/* The mark is an app-icon squircle and needs nothing on navy; only
              the word inverts. 12.54:1. */}
          <span className="text-[26px] font-black tracking-tight text-white rail-collapsed:sr-only">
            Imora
          </span>
        </Link>

        {/* Nav items */}
        <nav className="flex-1 overflow-y-auto px-2 pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {navSectionsForUser.map((section, sIdx) => (
            <div key={section.header ?? `top-${sIdx}`}>
              {section.header && (
                /* Collapsed, the header gives way to a hairline: the
                   grouping survives, the 10px word would not fit. */
                <p className="px-2 pt-3 pb-1 text-[10px] font-black uppercase tracking-[0.14em] text-[var(--rail-dim)] rail-collapsed:mx-2 rail-collapsed:mt-2 rail-collapsed:mb-1 rail-collapsed:h-px rail-collapsed:overflow-hidden rail-collapsed:bg-[var(--rail-edge)] rail-collapsed:p-0 rail-collapsed:text-transparent">
                  {section.header}
                </p>
              )}
              {/* A headerless section below the first one opens on the same
                  `pt-3` a header would have taken. Without it the Future row
                  butts straight up against the last Learn row and reads as one
                  more Learn destination; with it the row is its own block and
                  needs no header naming it twice. */}
              <ul className={`flex flex-col gap-0.5${!section.header && sIdx > 0 ? " pt-3" : ""}`}>
                {section.items.map((entry) => {
                  /* A group is a rail row that opens a panel instead of
                     navigating — see NavGroup in lib/tracks.ts for which
                     surfaces earn one. */
                  if (isNavGroup(entry)) {
                    return (
                      <li key={entry.label}>
                        <NavFlyout
                          group={entry}
                          collapsed={collapsed}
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
                        title={collapsed ? item.label : undefined}
                        /* Active is a white fill and a white label, with the
                           accent on the icon only. The fill carries the state
                           and the icon carries the brand, so "active" never
                           depends on a hue clearing a contrast bar — which is
                           what the old `bg-primary/10 text-primary` did, at
                           2.47:1 on white and 3.75:1 here. */
                        className={`group flex items-center gap-2 rounded-lg py-2 pl-2 pr-1 text-[15px] font-semibold transition-all rail-collapsed:justify-center rail-collapsed:px-0 ${
                          isActive
                            ? "bg-[var(--rail-active-bg)] text-[var(--rail-active-fg)]"
                            : "text-[var(--rail-fg)] hover:bg-[var(--rail-hover)] hover:text-white"
                        }`}
                      >
                        <Icon
                          size={20}
                          weight={isActive ? "fill" : "duotone"}
                          className={isActive ? "text-[var(--rail-accent)]" : RAIL_ICON}
                        />
                        <div className="flex flex-1 items-center gap-1 min-w-0 rail-collapsed:sr-only">
                          <span className="truncate">{item.label}</span>
                          {item.badge === "new" && (
                            <span className="tag shrink-0 uppercase tracking-wider text-[var(--rail-badge-new)]">
                              New
                            </span>
                          )}
                          {item.badge === "soon" && (
                            /* 9px, no tracking: at 11px the badge pushed
                               "Vocabulary" and "Leaderboard" into an ellipsis
                               in the rail. 9px alone was still 5px short
                               for "Leaderboard" — hence the row's pr-1 and the
                               gap-1 above. "Leaderboard" + "Soon" is now the
                               widest pairing the rail fits, with ~1px spare:
                               a longer badged label needs a wider rail, not
                               another shave here. */
                            <span className="tag shrink-0 !text-[9px] uppercase text-[var(--rail-badge-soon)]">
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
        <div className="shrink-0 border-t border-[var(--rail-edge)] bg-[var(--rail-foot)] px-2.5 pt-2.5 pb-2.5 rail-collapsed:px-2">
          <div className="pb-1">
            {/* News used to sit here as its own pinned row. It is inside More
                now at every width, which is why that trigger carries the unread
                badge — the footer is two rows of chrome above the profile, and
                a third made the rail bottom read as a list of destinations
                rather than the app's edge. */}
            <MoreMenu collapsed={collapsed} />
          </div>

          {user ? (
            <Link
              href="/profile"
              title={collapsed ? "Profile" : undefined}
              className={`flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 transition-colors rail-collapsed:justify-center rail-collapsed:px-0 ${
                pathname === "/profile"
                  ? "bg-[var(--rail-active-bg)] text-[var(--rail-active-fg)]"
                  : "text-[var(--rail-fg)] hover:bg-[var(--rail-hover)] hover:text-white"
              }`}
            >
              {user.photoURL ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.photoURL}
                  alt={displayName}
                  width={28}
                  height={28}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-[var(--rail-panel-edge)]"
                />
              ) : (
                <UserCircle
                  size={26}
                  weight={pathname === "/profile" ? "fill" : "duotone"}
                  className={`shrink-0 ${pathname === "/profile" ? "text-[var(--rail-accent)]" : RAIL_ICON}`}
                />
              )}
              <span className="min-w-0 flex-1 truncate text-sm font-bold rail-collapsed:sr-only">
                {displayName}
              </span>
            </Link>
          ) : (
            <div className="flex flex-col gap-1.5">
              <button
                onClick={openSignUp}
                title={collapsed ? "Sign Up" : undefined}
                className="btn-solid flex w-full items-center justify-center gap-1.5 px-2.5 text-sm font-bold rail-collapsed:px-0"
              >
                <Sparkle size={13} weight="fill" />
                <span className="rail-collapsed:sr-only">Sign Up</span>
              </button>
              {/* Outlined in the rail's own light, filling to white on hover.
                  It was a white-filled button with a near-black border, which
                  on navy reads as the primary action and outranks Sign Up. */}
              <button
                onClick={openSignIn}
                title={collapsed ? "Log In" : undefined}
                className="flex w-full items-center justify-center rounded-lg border-[1.5px] border-[var(--rail-fg)] px-2.5 py-1.5 text-sm font-semibold text-[var(--rail-fg)] transition-colors hover:border-white hover:bg-white hover:text-[var(--rail-bg)] rail-collapsed:px-0"
              >
                <SignIn size={16} weight="bold" className="hidden rail-collapsed:block" />
                <span className="rail-collapsed:sr-only">Log In</span>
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
              className="flex items-center gap-[3px] transition-opacity hover:opacity-80"
            >
              <Image
                src="/imora.webp"
                alt="Imora"
                width={56}
                height={56}
                className="h-7 w-7 shrink-0"
                quality={100}
                priority
              />
              <span className="text-[26px] font-black tracking-tight text-foreground">
                Imora
              </span>
            </Link>

            <div className="flex items-center gap-2">
              <MoreMenu variant="compact" />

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
                className="btn-ghost btn-ghost-sm inline-flex items-center px-4 text-xs font-bold"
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
        {/* Painted, not `bg-background`: this fallback holds the rail's space
            for a frame or two before the nav resolves, and a white slab that
            then turns navy is a flash of the wrong chrome. */}
        <aside className="fixed inset-y-0 left-0 z-[60] hidden w-[var(--rail)] border-r border-[var(--rail-edge)] bg-[var(--rail-bg)] min-[901px]:block" />
        <div className="sticky top-0 z-[60] w-full h-[56px] bg-white/90 border-b border-border min-[901px]:hidden" />
      </>
    }>
      <NavbarContent />
    </Suspense>
  );
}
