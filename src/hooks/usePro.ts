"use client";

import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { profileIsPro } from "@/lib/pro/access";

/**
 * Client Pro status from the shared profile query.
 * While auth/profile is resolving → `loading: true` (don't flash paywalls).
 * Logged out → not Pro, not loading.
 *
 * Teacher partners are a separate product (get9partner) — not Pro access here.
 */
export function usePro(): {
  isPro: boolean;
  loading: boolean;
  profile: unknown;
} {
  const { user, loading: authLoading, sessionSyncing } = useAuth();
  const { data, isLoading, isFetching, isPending } = useProfile();

  const isPro = profileIsPro(data);
  const loading =
    authLoading ||
    sessionSyncing ||
    (!!user && (isPending || isLoading || isFetching || data === undefined));

  return {
    isPro,
    loading,
    profile: data,
  };
}
