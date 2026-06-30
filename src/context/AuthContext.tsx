"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { onIdTokenChanged, signOut as firebaseSignOut } from "firebase/auth";
import { toast } from "@/lib/toast";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionSyncing: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  sessionSyncing: false,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionSyncing, setSessionSyncing] = useState(false);

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (currentUser) => {
      // Set syncing to true if we have a user
      if (currentUser) setSessionSyncing(true);
      
      setUser(currentUser);
      
      try {
        if (currentUser) {
          const idToken = await currentUser.getIdToken();
          // Sync with server session
          const res = await fetch("/api/auth/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ idToken }),
          });
          
          if (res.ok) {
            // Streak/login validation should run at most once per user per day.
            // onIdTokenChanged also fires on ~hourly token refresh and tab
            // refocus, so guard with a localStorage stamp to avoid re-hitting
            // Firestore (a read + occasional write) on every refresh.
            const today = new Date().toISOString().slice(0, 10);
            const stampKey = `get9.dailyLogin.${currentUser.uid}`;
            let alreadyRan = false;
            try {
              alreadyRan = localStorage.getItem(stampKey) === today;
            } catch {}
            if (!alreadyRan) {
              try {
                localStorage.setItem(stampKey, today);
              } catch {}
              // Trigger background streak and login validation
              fetch("/api/profile/daily", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "login" }),
              })
                .then((r) => r.ok ? r.json() : null)
                .then((data) => {
                  if (data?.usedFreeze) {
                    toast.info("Streak freeze used! Your streak is safe.", { duration: 4000 });
                  } else if (data?.streakBrokenReason) {
                    toast.warning(`Streak reset: ${data.streakBrokenReason}. Solve 3 problems daily to keep it!`, { duration: 5000 });
                  }
                })
                .catch(console.error);
            }
          }
        } else {
          // Clear server session
          await fetch("/api/auth/session", { method: "DELETE" });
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
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      // session cookie may already be cleared; ignore
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, sessionSyncing, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
