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
  const { data, isPending, isError } = useProfile();

  const isPro = profileIsPro(data);
  const hasAdmission = hasAdmissionAccess(data);
  // `isPending` covers the whole first fetch, retry gaps included, so the
  // retry guarantee above holds without watching `isFetching`. Watching it was
  // a real bug: `isFetching` is also true for a *background* refetch of a
  // profile we already hold, so every `invalidateQueries(["profile"])` — which
  // is what finishing any session fires, via `SessionRefresh` — flipped this
  // hook back to `loading` for the length of one request. A gate that swaps its
  // children for a spinner on that (`DrillRunnerLoader` did) unmounts them, and
  // an unmounted drill loses every answer in it. During a refetch the cached
  // profile is still here and still the right answer to give.
  const resolving = !!user && !isError && (isPending || data === undefined);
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
