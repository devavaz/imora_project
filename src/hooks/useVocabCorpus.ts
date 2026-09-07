"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { usePro } from "@/hooks/usePro";
import { EMPTY_CORPUS, type VocabCorpus } from "@/lib/vocab/wire";

/**
 * The vocabulary corpus this account may open — one fetch, shared by every
 * deck, review and game surface through the `["vocab-corpus", uid]` entry.
 *
 * This replaces importing the word bodies. The corpus used to be a 600KB
 * TypeScript module bundled into seven client routes; now it is ~80KB of
 * gzipped JSON the browser fetches once, keeps for an hour, and hands to the
 * next game from memory. Keyed by uid so signing in (or Pro arriving on the
 * profile) fetches the wider shape rather than serving the free one from
 * cache, and gated on `sessionSyncing` like `useProfile` — until the
 * `__session` cookie is set, the server would answer for a signed-out reader.
 *
 * `corpus` is never undefined: an empty corpus deals nothing, and every
 * consumer already handles "nothing to deal" for a locked deck.
 *
 * **The tier is part of the key and part of the URL, and both halves are
 * load-bearing.** A uid does not change when Pro is activated — which is what
 * most real payments here are: an admin marking a UzCard transfer paid — so
 * keying on uid alone left the buyer holding the *free* corpus for the hour
 * this query caches. The paywall lifts (that reads the fresh profile) and the
 * newly-opened deck deals nothing: an open deck with zero cards and no
 * explanation, surviving a reload. Putting the tier in the query key refetches
 * it; putting it in the URL is what gets past the browser's own HTTP cache,
 * which holds the same `private, max-age=3600` response under the same address
 * and would otherwise hand react-query the free corpus right back. Pro
 * remains enforced on the server — this parameter selects a cache entry, it
 * does not grant anything.
 */
export function useVocabCorpus(): {
  corpus: VocabCorpus;
  loading: boolean;
  failed: boolean;
} {
  const { user, loading: authLoading, sessionSyncing } = useAuth();
  const { isPro, loading: proLoading } = usePro();
  const tier = isPro ? "pro" : "free";
  const query = useQuery({
    queryKey: ["vocab-corpus", user?.uid ?? "anon", tier],
    queryFn: async (): Promise<VocabCorpus> => {
      const res = await fetch(`/api/vocab/corpus?tier=${tier}`);
      if (!res.ok) throw new Error(`vocab corpus fetch failed: ${res.status}`);
      return res.json();
    },
    // Waiting for Pro to resolve avoids fetching the free corpus first and the
    // paid one a moment later on every load a Pro reader makes.
    enabled: !authLoading && !sessionSyncing && !proLoading,
    staleTime: 60 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    retry: 2,
  });

  return {
    corpus: query.data ?? EMPTY_CORPUS,
    loading: authLoading || sessionSyncing || proLoading || query.isPending,
    failed: query.isError,
  };
}
