"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import {
  getLocalIntakeSnapshot,
  getServerIntakeSnapshot,
  sanitizeIntake,
  subscribeLocalIntake,
  writeLocalIntake,
  type AdmissionIntake,
} from "@/lib/admission/intake";

const subscribeNever = () => () => {};

/**
 * Resolves the learner's admission intake from the two places it can live.
 *
 * `/admission` is public, so guests must be able to answer — their copy goes to
 * localStorage. Signed-in users get the same answers mirrored onto their
 * Firestore profile so the hub follows them across devices. On sign-in the two
 * are reconciled: a profile copy is written down to localStorage when local is
 * empty, and a local copy is pushed up when the profile has none (the
 * guest-answered-then-registered path).
 *
 * localStorage is the store rather than a seed for component state, so adopting
 * a value is just a write — no setState-in-effect, and two open tabs agree.
 *
 * `ready` gates the questionnaire: rendering it before both sources have
 * settled would flash the modal at someone who already answered.
 */
export function useAdmissionIntake() {
  const { user, loading: authLoading } = useAuth();
  const { data: profile, isError } = useProfile();
  const queryClient = useQueryClient();
  const pushedRef = useRef(false);

  const intake = useSyncExternalStore(
    subscribeLocalIntake,
    getLocalIntakeSnapshot,
    getServerIntakeSnapshot,
  );

  // False during SSR and the hydration render, true after — so we never judge
  // "has no intake" off the server snapshot.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  const patchProfile = useCallback(
    async (next: AdmissionIntake) => {
      queryClient.setQueryData<Record<string, unknown> | null>(["profile"], (old) =>
        old ? { ...old, admissionIntake: next } : old,
      );
      try {
        await fetch("/api/profile", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ admissionIntake: next }),
        });
      } catch {
        /* fire-and-forget: localStorage already holds the answers, and a failed
           write must never trap the user behind the questionnaire */
      }
    },
    [queryClient],
  );

  // Reconcile local ↔ profile once both have settled.
  useEffect(() => {
    if (!hydrated || !user || profile === undefined) return;
    const remote = sanitizeIntake((profile as Record<string, unknown> | null)?.admissionIntake);

    if (remote && !intake) {
      writeLocalIntake(remote);
      return;
    }
    if (intake && !remote && !pushedRef.current) {
      pushedRef.current = true;
      void patchProfile(intake);
    }
  }, [hydrated, user, profile, intake, patchProfile]);

  const save = useCallback(
    async (next: AdmissionIntake) => {
      writeLocalIntake(next);
      pushedRef.current = true;
      if (user) await patchProfile(next);
    },
    [user, patchProfile],
  );

  // A signed-in user isn't settled until their profile has arrived (or failed);
  // a guest is settled as soon as the client has hydrated.
  const ready = hydrated && !authLoading && (!user || profile !== undefined || isError);

  return { intake, ready, save };
}
