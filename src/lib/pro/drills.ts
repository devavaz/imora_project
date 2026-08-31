/**
 * Drill Pro gate. Loads the drill body (TTS or daily) — not the Cambridge
 * catalog. Item and submit APIs import from here.
 */
import { getDrillById } from "@/data/drills/queries";
import { isDrillIdFree } from "@/data/drills/list";
import { getSessionIsPro } from "@/lib/pro/session";

/**
 * Whether the current session may load / score a drill (item + submit APIs).
 * Free sample ids always pass; Pro always passes.
 * Development: always allow (same as test packs).
 */
export async function canAccessDrill(
  drillId: string,
): Promise<{ allowed: boolean; isPro: boolean; isFree: boolean; found: boolean }> {
  const drill = await getDrillById(drillId);
  if (!drill) {
    return { allowed: false, isPro: false, isFree: false, found: false };
  }

  if (process.env.NODE_ENV === "development") {
    return { allowed: true, isPro: true, isFree: true, found: true };
  }

  const isFree = await isDrillIdFree(drill);
  if (isFree) return { allowed: true, isPro: false, isFree: true, found: true };

  const isPro = await getSessionIsPro();
  return { allowed: isPro, isPro, isFree: false, found: true };
}
