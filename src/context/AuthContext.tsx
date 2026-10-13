"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { onIdTokenChanged, signOut as firebaseSignOut } from "firebase/auth";
import { toast } from "@/lib/toast";
import {
  clearSessionStamps,
  hasAnySessionStamp,
  hasFreshSessionStamp,
  mintSessionCookie,
} from "@/lib/session-client";
import { completeGoogleRedirect } from "@/lib/firebase/google-auth";
import { localDateString } from "@/lib/local-day";
import { STREAK_MIN_PROBLEMS } from "@/lib/streak";
import { needsEmailVerification } from "@/lib/email-verification";
import { isOwner } from "@/lib/admin";
// Side effect: renames any leftover `get9.*` browser-storage keys to `imora.*`
// before the first accessor runs. Must stay above every storage reader.
import "@/lib/storage-migration";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionSyncing: boolean;
  /**
   * True when the signed-in user may use owner/admin UI (image upload, etc.).
   * Trusts Firebase custom claim `admin: true` (works for Telegram UIDs with no
   * email) and falls back to the bootstrap owner email for Google/password.
   */
  isAdmin: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  sessionSyncing: false,
  isAdmin: false,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionSyncing, setSessionSyncing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    // Streak/login validation should run at most once per user per day.
    // onIdTokenChanged also fires on ~hourly token refresh and tab refocus,
    // so guard with a localStorage stamp to avoid re-hitting Firestore
    // (a read + occasional write) on every refresh.
    const runDailyLogin = (uid: string) => {
      // Roll the once-per-day guard at the user's local midnight, not UTC, so
      // the streak/login ping fires on the same calendar day the server counts.
      let browserTz: string | undefined;
      try {
        browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      } catch {}
      const today = localDateString(browserTz);
      const stampKey = `imora.dailyLogin.${uid}`;
      try {
        if (localStorage.getItem(stampKey) === today) return;
      } catch {}
      // Trigger background streak tracking. Server is idempotent within a local
      // day; stamp is set only after a successful response so a failed ping retries.
      fetch("/api/profile/daily", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login" }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) return;
          try {
            localStorage.setItem(stampKey, today);
          } catch {}
          if (data.usedFreeze) {
            toast.info("Streak freeze used! Your streak is safe.", { duration: 4000 });
          } else if (data.streakBrokenReason) {
            toast.warning(
              `Streak reset: ${data.streakBrokenReason}. Complete ${STREAK_MIN_PROBLEMS} ${STREAK_MIN_PROBLEMS === 1 ? "activity" : "activities"} daily to keep it!`,
              { duration: 5000 },
            );
          }
        })
        .catch(console.error);
    };

    // Finish Google signInWithRedirect (if popup was blocked last visit).
    void completeGoogleRedirect().catch(() => {});

    const unsubscribe = onIdTokenChanged(auth, async (currentUser) => {
      setUser(currentUser);

      // Resolve admin UI access from custom claim and/or bootstrap owner email.
      // Telegram users have no email — they rely on `admin: true` from set-admin.mjs.
      if (currentUser) {
        let claimAdmin = false;
        try {
          const token = await currentUser.getIdTokenResult();
          claimAdmin = token.claims.admin === true;
        } catch {
          claimAdmin = false;
        }
        setIsAdmin(claimAdmin || isOwner(currentUser.email));
      } else {
        setIsAdmin(false);
      }

      try {
        if (currentUser) {
          // Email/password users must verify before they get a server session.
          if (needsEmailVerification(currentUser)) {
            try {
              const res = await fetch("/api/auth/session", { method: "DELETE" });
              if (res.ok) clearSessionStamps();
            } catch {
              /* ignore — retried while a stamp remains */
            }
            return;
          }

          // The HttpOnly cookie lives 5 days; only re-mint when the stamp has
          // gone stale. Skipping the mint removes two serial network calls
          // (getIdToken refresh + createSessionCookie) from every page load,
          // which unblocks the dashboard queries gated on `sessionSyncing`.
          if (!hasFreshSessionStamp(currentUser.uid)) {
            setSessionSyncing(true);
            if (await mintSessionCookie(currentUser)) {
              runDailyLogin(currentUser.uid);
            }
          } else {
            runDailyLogin(currentUser.uid);
          }
        } else {
          // Clear the server session — but only where one can exist. This
          // branch runs on every page load of every signed-out visitor, the
          // landing and each of the ~890 job pages included, and an
          // unconditional DELETE was a billed function call per view to expire
          // a cookie that was never set. A cookie is only ever minted beside a
          // stamp (`mintSessionCookie`). The stamp is cleared only after the
          // DELETE succeeds: cleared first, a DELETE lost to a dead network
          // leaves the cookie signed in server-side for days with nothing to
          // retry it.
          if (hasAnySessionStamp()) {
            const res = await fetch("/api/auth/session", { method: "DELETE" });
            if (res.ok) clearSessionStamps();
          }
        }
      } catch (err) {
        console.error("Session sync failed:", err);
      } finally {
        setSessionSyncing(false);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const signOut = async () => {
    await firebaseSignOut(auth);
    try {
      const res = await fetch("/api/auth/session", { method: "DELETE" });
      if (res.ok) clearSessionStamps();
      // On failure the stamp survives, and the signed-out branch above
      // retries the DELETE on the next page load.
    } catch {
      // network failure — same retry path
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, sessionSyncing, isAdmin, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
