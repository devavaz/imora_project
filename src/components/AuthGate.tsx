"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { needsEmailVerification } from "@/lib/email-verification";

const AuthModal = dynamic(() => import("./AuthModal"), { ssr: false });

/**
 * Routes guests may open without signing in.
 * Everything else shows a required AuthModal and hides page content.
 */
const PUBLIC_EXACT = new Set([
  "/",
  "/login",
  "/pricing",
  "/admission",
  // Teacher & academy partner sales page — must be reachable by logged-out visitors
  "/partners",
  // Email verification / password reset handler (Firebase action links)
  "/auth/action",
  // Marketing / legal surfaces that should stay crawlable
  "/profile/about",
]);

const SESSION_STAMP_PREFIX = "get9.sessionMint.";
const SESSION_STAMP_MAX_AGE_MS = 20 * 60 * 60 * 1000;

function isPublicPath(pathname: string | null): boolean {
  if (!pathname) return false;
  if (PUBLIC_EXACT.has(pathname)) return true;
  if (pathname.startsWith("/pricing/")) return true;
  if (pathname.startsWith("/admission/")) return true;
  return false;
}

/** True if this browser recently minted a session (returning signed-in user). */
function hasRecentSessionStamp(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(SESSION_STAMP_PREFIX)) continue;
      const at = Number(localStorage.getItem(key));
      if (at > 0 && Date.now() - at < SESSION_STAMP_MAX_AGE_MS) return true;
    }
  } catch {
    /* private mode */
  }
  return false;
}

function LockedShell({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <>
      {/* Keep page content under the modal so backdrop-blur has something to
          frost (same look as Get Started on the landing). Block interaction. */}
      <div
        aria-hidden
        // @ts-expect-error React 19 supports inert; types may lag in some setups
        inert=""
        className="pointer-events-none min-h-screen select-none"
      >
        {children}
      </div>
      {modal}
    </>
  );
}

/**
 * App-wide sign-in gate. Renders children only for authenticated users
 * (or on public routes). Guests and unverified email/password accounts see
 * a non-dismissible auth modal.
 */
export default function AuthGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const publicRoute = isPublicPath(pathname);

  // Server snapshot is always false so SSR HTML matches hydration. Client
  // snapshot reads localStorage after hydrate (avoids React #418). Reading
  // localStorage during render previously made returning users hydrate
  // `children` while the server HTML was the loading spinner.
  const hasSessionStamp = useSyncExternalStore(
    () => () => {},
    hasRecentSessionStamp,
    () => false,
  );

  if (publicRoute) {
    return <>{children}</>;
  }

  // Returning users: show the page while Firebase finishes hydrating so /home
  // doesn't flash a spinner on every client navigation (stamp already known).
  if (loading) {
    if (hasSessionStamp) {
      return <>{children}</>;
    }
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background min-[901px]:-ml-[180px] min-[901px]:w-screen">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-brand-primary border-t-transparent"
          aria-label="Loading"
        />
      </div>
    );
  }

  if (!user) {
    return (
      <LockedShell
        modal={
          <AuthModal
            isOpen
            required
            initialView="signin"
            onClose={() => {
              /* required: modal stays open until sign-in */
            }}
          />
        }
      >
        {children}
      </LockedShell>
    );
  }

  if (needsEmailVerification(user)) {
    return (
      <LockedShell
        modal={
          <AuthModal
            isOpen
            required
            initialView="verify"
            onClose={() => {
              /* required: modal stays open until email is verified */
            }}
          />
        }
      >
        {children}
      </LockedShell>
    );
  }

  return <>{children}</>;
}
