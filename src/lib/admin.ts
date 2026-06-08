// Owner-only gate. The admin surface (page + nav link) is shown only to this
// email. Server routes re-check this — never trust the client.
export const OWNER_EMAIL = "avazbeksj@gmail.com";

export function isOwner(email?: string | null): boolean {
  return (email ?? "").toLowerCase() === OWNER_EMAIL;
}
