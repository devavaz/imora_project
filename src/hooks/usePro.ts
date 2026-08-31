"use client";

import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { profileIsPro, hasAdmissionAccess } from "@/lib/pro/access";

/**
 * Client Pro status from the shared profile query.
 * While auth/profile is resolving → `loading: true` (don't flash paywalls).
 * Logged out → not Pro, not loading.
 *
 * `loading` must stay true for the whole retry sequence: a half-second blip on
 * /api/profile used to resolve as `null` and paywall a paying user instantly.
 * It must also go false once the query has definitively failed, or the gate
 * spins forever. Access is enforced server-side regardless — this hook only
 * decides which UI to show.
 *
 * Teacher partners are a separate product (get9partner) — not Pro access here.
 */
export function usePro(): {
  isPro: boolean;
  loading: boolean;
  failed: boolean;
  profile: unknown;
  hasAdmission: boolean;
} {
  const { user, loading: authLoading, sessionSyncing } = useAuth();
  const { data, isLoading, isFetching, isPending, isError } = useProfile();

  const isPro = profileIsPro(data);
  const hasAdmission = hasAdmissionAccess(data);
  const resolving =
    !!user && !isError && (isPending || isLoading || isFetching || data === undefined);
  const loading = authLoading || sessionSyncing || resolving;

  return {
    isPro,
    hasAdmission,
    loading,
    // Verification could not be completed — the caller may prefer a retry
    // prompt over a paywall, since this user may well be Pro.
    failed: !!user && isError,
    profile: data,
  };
}
