"use client";

/**
 * Cleared lessons on The Road, kept in localStorage.
 *
 * The mechanics are shared with every other lesson surface — see
 * `createDoneStore` in `@/lib/lessons/local-done` for why this is an external
 * store rather than state seeded in an effect. This module is just the named
 * instance for The Road, kept so its callers address it by name.
 */
import { createDoneStore } from "@/lib/lessons/local-done";

const store = createDoneStore("imora:general:grammar:v1");

export const subscribe = store.subscribe;
export const getSnapshot = store.getSnapshot;
export const getServerSnapshot = store.getServerSnapshot;
/** Kept as `markCleared` — a Road lesson is *cleared*, not merely read. */
export const markCleared = store.markDone;
