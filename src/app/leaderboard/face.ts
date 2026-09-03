import { createAvatar } from "@dicebear/core";
import { notionists } from "@dicebear/collection";

/**
 * One face per learner, shared by the field chart and the standing strip so a
 * learner never appears as two different people on the same screen.
 *
 * The account's Auth photo when it has one (mirrored onto the profile doc by
 * resolveProfile), otherwise a deterministic Notion-style doodle generated
 * locally from the uid (DiceBear `notionists`, CC0) — no network fetch, and
 * the same uid always yields the same face.
 */

/* Doodle backgrounds pull from the app's own skill-surface tints, so faces
   without a photo still sit on the palette. */
const DOODLE_BG = ["e9f9f0", "eaf3fb", "fef3e2", "f2edfe", "ffeceb"];

export function doodleFor(uid: string): string {
  return createAvatar(notionists, { seed: uid, backgroundColor: DOODLE_BG }).toDataUri();
}
