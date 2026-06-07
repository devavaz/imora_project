"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";

/**
 * Canonical query for the user's basic profile (xp, streak, goals, …).
 * Shared so every consumer hits the same `["profile"]` cache entry instead of
 * each component spinning up its own fetch.
 */
export function useProfile() {
  const { user, sessionSyncing } = useAuth();
  return useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const res = await fetch("/api/profile");
      return res.ok ? res.json() : null;
    },
    enabled: !!user && !sessionSyncing,
    staleTime: 5 * 60 * 1000,
  });
}
