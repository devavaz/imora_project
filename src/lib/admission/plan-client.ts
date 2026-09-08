"use client";

/**
 * One client cache for admission plan ticks, shared by the lesson body and the
 * steps panel beside it — a step ticked in the article has to already be ticked
 * in the panel, and the other way round.
 *
 * ## Two stores, on purpose
 *
 * localStorage is written first and always: a checkbox must move on the tap,
 * signed in or not, on a train with no signal. The account document is what
 * survives a new phone, which is the whole reason this exists — these are
 * deadlines and portal steps, and losing them with a browser profile is the
 * failure the old device-only note pad shipped with.
 *
 * On the first signed-in load of a device, ticks that exist only locally are
 * pushed up once (stamped, so it happens once ever). The merge is a union and
 * never deletes: a tick that reached only one store is a tick the reader made,
 * and resurrecting one they later cleared elsewhere is a far cheaper mistake
 * than dropping work they did offline. After that stamp the server leads and
 * localStorage is its mirror.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/AuthContext";

export const ADMISSION_PLAN_QUERY_KEY = ["admissionPlan"] as const;

const STORE_KEY = "imora.admission.plan.v1";
const MERGED_KEY = "imora.admission.plan.merged.v1";

export type PlanItems = Record<string, true>;

export interface PackageProgress {
  done: number;
  total: number;
}

export interface PlanSnapshot {
  items: PlanItems;
  packages: Record<string, PackageProgress>;
  open: number;
}

const EMPTY: PlanSnapshot = { items: {}, packages: {}, open: 0 };

export function readLocalPlan(): PlanItems {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: PlanItems = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v === true) out[k] = true;
    }
    return out;
  } catch {
    return {}; // corrupt JSON or storage disabled
  }
}

function writeLocalPlan(items: PlanItems): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(items));
  } catch {
    /* quota or private mode — the tick still stands for this session */
  }
}

async function fetchPlan(): Promise<PlanSnapshot> {
  const res = await fetch("/api/admission/plan", { credentials: "same-origin" });
  if (!res.ok) throw new Error(`http-${res.status}`);
  const json = (await res.json()) as Partial<PlanSnapshot>;
  return {
    items: json.items ?? {},
    packages: json.packages ?? {},
    open: json.open ?? 0,
  };
}

async function postPlan(body: Record<string, unknown>): Promise<PlanSnapshot> {
  const res = await fetch("/api/admission/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`http-${res.status}`);
  const json = (await res.json()) as Partial<PlanSnapshot>;
  return {
    items: json.items ?? {},
    packages: json.packages ?? {},
    open: json.open ?? 0,
  };
}

export interface AdmissionPlanApi {
  /** Union of what the account holds and what this device has ticked. */
  items: PlanItems;
  packages: Record<string, PackageProgress>;
  open: number;
  loading: boolean;
  signedIn: boolean;
  isTicked: (key: string) => boolean;
  toggle: (key: string, done: boolean) => void;
}

export function useAdmissionPlan(): AdmissionPlanApi {
  const qc = useQueryClient();
  const { user, sessionSyncing } = useAuth();
  const signedIn = !!user && !sessionSyncing;

  const { data, isLoading } = useQuery<PlanSnapshot>({
    queryKey: ADMISSION_PLAN_QUERY_KEY,
    queryFn: fetchPlan,
    enabled: signedIn,
    staleTime: 60_000,
  });

  // Local ticks are state, not a ref: signed out they are the only ticks there
  // are, so they have to re-render the boxes drawing them. Read in an effect
  // rather than an initialiser because the server has no localStorage and a
  // first client render that differed from it would trip hydration — the same
  // reason `useAdmissionProgress` starts empty one module over.
  const [localItems, setLocalItems] = useState<PlanItems>({});
  useEffect(() => {
    const hydrate = () => setLocalItems(readLocalPlan());
    hydrate();
  }, []);

  const { mutate } = useMutation<PlanSnapshot, Error, { keys: string[]; done: boolean }>({
    mutationFn: (vars) => postPlan(vars),
    onSuccess: (fresh) => qc.setQueryData(ADMISSION_PLAN_QUERY_KEY, fresh),
    // A failed write leaves the optimistic tick standing and localStorage
    // holding it. Refetching would drop it back off under the reader's finger
    // for a reason they cannot see; the next successful write reconciles.
    onError: () => {},
  });

  // One-time upward merge of ticks made before signing in.
  const merging = useRef(false);
  useEffect(() => {
    if (!signedIn || !data || merging.current) return;
    if (typeof window === "undefined") return;
    if (window.localStorage.getItem(MERGED_KEY)) return;

    const orphans = Object.keys(readLocalPlan()).filter((key) => !data.items[key]);
    try {
      window.localStorage.setItem(MERGED_KEY, new Date().toISOString());
    } catch {
      /* can't stamp — better to skip the merge than to repeat it every load */
      return;
    }
    if (orphans.length === 0) return;
    merging.current = true;
    mutate({ keys: orphans.slice(0, 500), done: true });
  }, [signedIn, data, mutate]);

  const server = data ?? EMPTY;
  // Signed out there is no server half, so the device's map is the whole
  // answer. Signed in, the union covers the gap between a tap and its response.
  const items: PlanItems = { ...localItems, ...server.items };

  const toggle = useCallback(
    (key: string, done: boolean) => {
      // Read straight from storage rather than from `localItems`: two taps
      // inside one render would both start from the same stale snapshot and the
      // second would drop the first.
      const next = readLocalPlan();
      if (done) next[key] = true;
      else delete next[key];
      setLocalItems(next);
      writeLocalPlan(next);

      if (!signedIn) return;

      qc.setQueryData<PlanSnapshot>(ADMISSION_PLAN_QUERY_KEY, (old) => {
        const base = old ?? EMPTY;
        const optimistic = { ...base.items };
        if (done) optimistic[key] = true;
        else delete optimistic[key];
        // `packages`/`open` are the server's to recount — it is the only side
        // that knows a package's total. They land with the response.
        return { ...base, items: optimistic };
      });

      mutate({ keys: [key], done });
    },
    [mutate, qc, signedIn],
  );

  return {
    items,
    packages: server.packages,
    open: server.open,
    loading: signedIn && isLoading,
    signedIn,
    isTicked: (key: string) => items[key] === true,
    toggle,
  };
}
