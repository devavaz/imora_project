/**
 * Constants both halves of the note feature need.
 *
 * Split out so the API route does not have to import `lesson-notes`, which is
 * a `"use client"` module full of React hooks — importing it from a route
 * handler pulls a client module into the server graph for the sake of one
 * number.
 */

/** Guards against a runaway paste filling the origin's storage quota. */
export const MAX_NOTE_LENGTH = 20_000;
