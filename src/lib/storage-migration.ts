/**
 * One-time browser-storage key migration: `get9.*` / `get9:*` → `imora.*` /
 * `imora:*`.
 *
 * The Get9 → Imora rename changed every localStorage and sessionStorage key.
 * Plenty of them hold state that exists *only* in the browser and has no
 * server copy — admission lesson notes, saved universities, guest vocab
 * progress, AI conversation history, exam notes, sound preferences. Without
 * this pass those all read as empty for a returning user, which looks exactly
 * like data loss.
 *
 * Runs as a module side effect rather than from a hook so it lands before any
 * accessor is called: every reader in `src/lib` touches storage inside a
 * function (never at module scope), and this module is imported for its side
 * effect by `AuthContext`, the outermost client boundary. Keep both halves of
 * that true — a module-scope `localStorage.getItem` elsewhere could win the
 * race and read a not-yet-migrated key.
 *
 * Idempotent. Safe to delete once returning users have cycled through (the
 * legacy keys are removed as they are copied, so the tail shrinks on its own).
 */

const LEGACY_KEY = /^get9([.:])/;
const MIGRATION_FLAG = "imora.storageMigrated.v1";

type StorageLike = Pick<
  Storage,
  "length" | "key" | "getItem" | "setItem" | "removeItem"
>;

/**
 * Copy every `get9`-prefixed entry in `store` to its `imora` name and drop the
 * original. Returns the number of values actually carried over. Exported for
 * tests — call `migrateLegacyStorage()` in app code.
 */
export function migrateStorageKeys(store: StorageLike): number {
  const legacyKeys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key && LEGACY_KEY.test(key)) legacyKeys.push(key);
  }

  let moved = 0;
  for (const key of legacyKeys) {
    try {
      const value = store.getItem(key);
      const renamed = key.replace(LEGACY_KEY, "imora$1");
      // Anything already written under the new name wins: the user has used a
      // renamed build since, so the legacy copy is the stale one.
      if (value !== null && store.getItem(renamed) === null) {
        store.setItem(renamed, value);
        moved++;
      }
      store.removeItem(key);
    } catch {
      // Quota exceeded mid-copy, or a store the browser has locked. Leave the
      // legacy key alone so the next load can retry it.
    }
  }
  return moved;
}

/** Migrate both browser stores once per device. No-op on the server. */
export function migrateLegacyStorage(): void {
  if (typeof window === "undefined") return;

  try {
    if (window.localStorage.getItem(MIGRATION_FLAG) === "1") return;
  } catch {
    // Storage disabled (private mode, blocked cookies) — nothing to migrate.
    return;
  }

  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      migrateStorageKeys(store);
    } catch {
      /* one store being unavailable must not skip the other */
    }
  }

  try {
    window.localStorage.setItem(MIGRATION_FLAG, "1");
  } catch {
    // Could not stamp it — the pass just repeats next load, which is harmless.
  }
}

migrateLegacyStorage();
