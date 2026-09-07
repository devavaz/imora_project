"use client";

/**
 * Topics finished on this device.
 *
 * The reel needs to know what it has already dealt, or "shuffle" hands you
 * the museum chart three sessions running. Set ids are unique across the
 * whole drill corpus (`content.test.ts` asserts it), so one store covers
 * every drill rather than one key per type.
 *
 * Device-local on purpose: this is what the reel deals next, not what the
 * reader is credited for. The XP call belongs on the receipt with the rest
 * of the server work — see the TODO in `shell.tsx`.
 */
import { createDoneStore } from "@/lib/lessons/local-done";

const store = createDoneStore("imora:drills:topics:v1");

export const subscribe = store.subscribe;
export const getSnapshot = store.getSnapshot;
export const getServerSnapshot = store.getServerSnapshot;
export const markTopicDone = store.markDone;
