"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { useEffect, useState } from "react";

import { SESSION_RECORDED_EVENT } from "@/lib/activity/record";

/**
 * Everything a finished session moves — XP, the streak, skill bands, and the
 * ticks Today's Plan now applies itself — is recorded on a page that is not
 * the dashboard. This listener lives above the router so it hears that whether
 * or not `/home` is mounted: with the dashboard open it refetches, and with it
 * closed it marks the cache stale so the next visit does.
 *
 * It used to sit inside `home-client.tsx`, which meant the one case it had to
 * cover — finish a drill, go back to the dashboard — was the one it could not:
 * nothing was listening, and the 5-minute `staleTime` then served the copy
 * from before the session for as long as it held.
 */
function SessionRefresh() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const onSession = () => {
      // Prefix keys: `["home", uid]` and every planner copy, whoever is signed in.
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      void queryClient.invalidateQueries({ queryKey: ["planner"] });
    };
    window.addEventListener(SESSION_RECORDED_EVENT, onSession);
    return () => window.removeEventListener(SESSION_RECORDED_EVENT, onSession);
  }, [queryClient]);
  return null;
}

export default function QueryProvider({ children }: { children: React.ReactNode }) {
  // Ensure we only create a new client once per session on the client side
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5, // Data stays fresh for 5 minutes
            gcTime: 1000 * 60 * 30, // Keep unused cache 30m for instant back-nav
            refetchOnWindowFocus: false, // Don't refetch just because user switched tabs
            refetchOnReconnect: false, // Avoid surprise refetches on flaky mobile nets
            retry: 1, // Only retry once on failure
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SessionRefresh />
      {children}
      {process.env.NODE_ENV === "development" && (
        <ReactQueryDevtools initialIsOpen={false} />
      )}
    </QueryClientProvider>
  );
}
