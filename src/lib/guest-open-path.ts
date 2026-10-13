/**
 * One path the sign-in gate lets a guest see although `isPublicPath` does not
 * list it — set by a page that only knows it is public once it has rendered.
 *
 * Today that is the 404: `AuthGate` decides from the pathname, and a path that
 * matches no route looks exactly like a private one, so a guest following a
 * dead link met a sign-in wall that could not be dismissed instead of "Page
 * not found".
 *
 * It holds a *path*, not a flag or a mount count. Opening the gate re-parents
 * the page, which unmounts and remounts whatever set this; anything cleared on
 * unmount would close the gate again and flip forever. A path simply stops
 * matching when the reader navigates away.
 */
let openPath: string | null = null;
const listeners = new Set<() => void>();

export function subscribeGuestOpenPath(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getGuestOpenPath(): string | null {
  return openPath;
}

export function openPathToGuests(path: string): void {
  if (openPath === path) return;
  openPath = path;
  for (const l of listeners) l();
}
