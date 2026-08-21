"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";

/** Signed out — a real answer, not a failure. Never retried. */
class NotAuthenticated extends Error {}

/**
 * Canonical query for the user's basic profile (xp, streak, goals, isPro, …).
 * Shared so every consumer hits the same `["profile"]` cache entry instead of
 * each component spinning up its own fetch.
 *
 * The fetch MUST throw on a failed response. `usePro` reads this query and
 * treats a null profile as "not Pro", so swallowing a 500/429 into `null`
 * silently paywalls a paying user — and because the provider sets
 * refetchOnWindowFocus/refetchOnReconnect false, nothing would re-fetch and
 * the lockout would last the whole session. Throwing lets react-query retry.
 */
export function useProfile() {
  const { user, sessionSyncing } = useAuth();
  return useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const res = await fetch("/api/profile");
      if (res.status === 401) throw new NotAuthenticated();
      if (!res.ok) throw new Error(`profile fetch failed: ${res.status}`);
      return res.json();
    },
    enabled: !!user && !sessionSyncing,
    staleTime: 5 * 60 * 1000,
    // Pro gating hangs off this query, so ride out transient blips rather than
    // dropping a paying user to the paywall on one failed request.
    retry: (count, error) => !(error instanceof NotAuthenticated) && count < 3,
    retryDelay: (count) => Math.min(1000 * 2 ** count, 8000),
    refetchOnReconnect: true,
  });
}
