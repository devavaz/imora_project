/**
 * Pure half of the attempts contract — the page size and the module list, with
 * no `server-only` loader behind them, so the client list can import the values
 * (the types it takes from `attempts.ts`, which type imports erase).
 */
export const ATTEMPT_MODULES = ["reading", "listening", "writing", "speaking"] as const;
export type AttemptModule = (typeof ATTEMPT_MODULES)[number];
export const ATTEMPTS_PAGE_SIZE = 8;

export function parseModule(value: string | null | undefined): AttemptModule {
  return (ATTEMPT_MODULES as readonly string[]).includes(value ?? "")
    ? (value as AttemptModule)
    : "reading";
}
