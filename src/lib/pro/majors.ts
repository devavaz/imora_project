/**
 * Majors-map Pro gate.
 *
 * The board itself stays open: it is the discovery surface, just as the
 * career hub is. Opening a plate reveals a useful overview and facts, while
 * the deeper reading is free for one named cluster and Pro for the rest.
 *
 * Keep the free cluster named rather than deriving it from board order. The
 * board's order is taxonomy, not access policy, and changing one must never
 * silently change the other.
 */
import type { ClusterSlug } from "@/data/majors/layout";
import { FREE_MAJOR_CLUSTERS } from "@/lib/pro/access";

const FREE_CLUSTER_SLUGS = ["ict"] as const satisfies readonly ClusterSlug[];

export const FREE_MAJOR_CLUSTER_SLUGS: ReadonlySet<ClusterSlug> = new Set(
  FREE_CLUSTER_SLUGS.slice(0, FREE_MAJOR_CLUSTERS),
);

export function isMajorClusterFree(slug: ClusterSlug): boolean {
  return FREE_MAJOR_CLUSTER_SLUGS.has(slug);
}
