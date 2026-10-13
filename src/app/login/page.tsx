"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GoogleLogo } from "@phosphor-icons/react";
import { useAuth } from "@/context/AuthContext";
import TelegramCodeEntry from "@/components/TelegramCodeEntry";
import { TypeArt } from "@/components/drills/productive/type-preview";
import { auth } from "@/lib/firebase/client";
import { signInWithGoogle } from "@/lib/firebase/google-auth";
import { mintSessionCookie } from "@/lib/session-client";
import { friendlyAuthError } from "@/lib/auth-errors";
import { needsEmailVerification } from "@/lib/email-verification";

/*
  The panel beside the form.

  A sign-in screen is the one page in the product with nothing to look at and
  every reason to leave, and this one was a centred icon over a code box. What
  it shows now is the work itself — the same `TypeArt` archetypes the Writing
  hub draws, imported rather than redrawn, so the panel cannot go stale while
  the product moves.

  Four, not twelve: the panel is scenery for a form, and a full grid competes
  with the only thing on the page anyone came to do. Two charts and two prose
  pages, which is the whole of what the tab covers.
*/
const PANEL_TYPES: ReadonlyArray<[slug: string, label: string]> = [
  ["bar-chart", "Bar chart"],
  ["line-graph", "Line graph"],
  ["opinion", "Opinion"],
  ["problem-solution", "Problem & solution"],
];

/**
 * Where to land after sign-in: a same-origin path from `?next=`, or /home.
 * Read off `window.location` at call time rather than `useSearchParams` so
 * the page needs no Suspense boundary. Only a bare absolute path is honoured —
 * `//evil.example` is a protocol-relative URL, not a path, and a `next` from
 * the query string is attacker-writable.
 */
function nextPath(): string {
  try {
    const next = new URLSearchParams(window.location.search).get("next");
    return next && next.startsWith("/") && !next.startsWith("//") ? next : "/home";
  } catch {
    return "/home";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already signed in and verified — bounce to the app (or to the page that
  // sent the reader here, e.g. a Writing Lessons cover).
  useEffect(() => {
    if (!loading && user && !needsEmailVerification(user)) {
      router.replace(nextPath());
    }
  }, [loading, user, router]);

  /*
    Google, on the same terms the site's own modal offers it: popup first,
    full-page redirect when the browser blocks one. The cookie is minted here
    rather than left to `AuthContext`'s token listener — the redirect below
    fires the moment `user` lands, and a server render that arrives before the
    cookie does bounces straight back to this page.
  */
  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      const cred = await signInWithGoogle();
      // Null means the reader cancelled, or a redirect sign-in has begun and
      // this page is about to be replaced. Neither is an error to report.
      if (!cred) {
        setBusy(false);
        return;
      }
      if (auth.currentUser) await mintSessionCookie(auth.currentUser);
      router.replace(nextPath());
    } catch (err) {
      setError(friendlyAuthError(err));
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen w-full bg-background rail-escape min-[901px]:w-screen">
      {/* The panel is decorative and secondary, so it is the half that goes
          first when there is no room: below 1024px the form takes the screen
          on its own rather than shrinking to share it. */}
      <aside
        aria-hidden
        className="relative hidden w-[46%] max-w-[560px] flex-col justify-center overflow-hidden border-r border-border/60 bg-surface px-12 lg:flex"
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted/70">
          Writing drills
        </p>
        <h2 className="mt-3 max-w-sm text-[26px] font-semibold leading-[1.2] tracking-[-0.02em] text-foreground">
          Every question type the paper can set you
        </h2>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
          Seven Task 1 visuals and five Task 2 question types, each with its own
          deck and its own first sentence.
        </p>

        <div className="mt-8 grid max-w-sm grid-cols-2 gap-3">
          {PANEL_TYPES.map(([slug, label]) => (
            <div key={slug} className="overflow-hidden rounded-xl border border-border/70 bg-card">
              <div className="flex h-[56px] items-center justify-center border-b border-border/40 px-3 py-2.5">
                <TypeArt slug={slug} />
              </div>
              <p className="truncate px-3 py-2 text-xs font-medium text-foreground/80">{label}</p>
            </div>
          ))}
        </div>
      </aside>

      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-7 text-center">
            <h1 className="text-2xl font-bold tracking-[-0.01em] text-foreground">Sign in to Imora</h1>
            <p className="mt-1.5 text-sm text-muted">
              Your drills, mocks, plan and streak, on every device.
            </p>
          </div>

          <TelegramCodeEntry onSuccess={() => router.replace(nextPath())} />

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted/70">or</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={busy}
            className="btn-ghost flex w-full items-center justify-center gap-2.5 px-4 text-sm font-bold"
          >
            <GoogleLogo size={18} weight="bold" />
            {busy ? "Signing in…" : "Continue with Google"}
          </button>

          {error && (
            <p role="alert" className="mt-3 text-center text-sm text-coral">
              {error}
            </p>
          )}

          <p className="mt-6 text-center text-xs leading-relaxed text-muted/80">
            By continuing you agree to our{" "}
            <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </main>
  );
}
