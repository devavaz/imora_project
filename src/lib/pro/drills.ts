/**
 * Drill Pro gate. Loads the drill body (TTS or daily) — not the Cambridge
 * catalog. Item and submit APIs import from here.
 */
import { getDrillById } from "@/data/drills/queries";
import { isDrillIdFree } from "@/data/drills/list";
import { getUser } from "@/lib/auth-server";
import { readUserPro } from "@/lib/pro/session";
import type { Drill } from "@/data/drills/types";

export interface DrillAccess {
  allowed: boolean;
  isPro: boolean;
  isFree: boolean;
  found: boolean;
  /**
   * The drill this decision was made about.
   *
   * Handed back because the gate had to load it to decide, and both callers
   * then loaded it a second time — two full row reads per submit, on the one
   * path every learner hits at the end of every drill, with a window between
   * them where an admin edit could make the two copies disagree.
   */
  drill: Drill | null;
  /**
   * True when Pro could not be read at all (the profile store was unreachable),
   * as opposed to read and found wanting. A caller refusing a learner their own
   * score should answer 503 on this, never 403 — see `readUserPro`.
   */
  degraded: boolean;
}

/**
 * Whether the current session may load / score a drill (item + submit APIs).
 * Free sample ids always pass; Pro always passes.
 * Development: always allow (same as test packs).
 */
export async function canAccessDrill(drillId: string): Promise<DrillAccess> {
  const drill = await getDrillById(drillId);
  if (!drill) {
    return { allowed: false, isPro: false, isFree: false, found: false, drill: null, degraded: false };
  }

  if (process.env.NODE_ENV === "development") {
    return { allowed: true, isPro: true, isFree: true, found: true, drill, degraded: false };
  }

  const isFree = await isDrillIdFree(drill);
  if (isFree) {
    return { allowed: true, isPro: false, isFree: true, found: true, drill, degraded: false };
  }

  const user = await getUser();
  if (!user) {
    return { allowed: false, isPro: false, isFree: false, found: true, drill, degraded: false };
  }
  const { isPro, degraded } = await readUserPro(user.uid);
  return { allowed: isPro, isPro, isFree: false, found: true, drill, degraded };
}
