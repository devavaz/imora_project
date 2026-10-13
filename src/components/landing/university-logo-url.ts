/**
 * Where the university logo sprite is served from (`public/`).
 *
 * Its own module because both sides need it: the sprite component (client)
 * fetches it and `app/page.tsx` (server) preloads it, and a value imported from
 * a `"use client"` file reaches a server component as a reference, not a string.
 */
export const LOGO_SPRITE_URL = "/landing/university-logos.svg";
