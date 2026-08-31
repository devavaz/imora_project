/**
 * Server-only: load real catalog content for the study planner.
 * Books from Firestore `cambridge_books`; reading drills from `drills`;
 * listening drills from the TTS/listening manifest.
 */
import { getCambridgeBookIndex } from "@/data/cambridge/queries";
import {
  DRILL_TYPES,
  LISTENING_DRILL_TYPES,
} from "@/data/drills/constants";
import { getDailyDrillsListPage } from "@/data/drills/list";
import { getDailyDrillTypeCounts } from "@/data/drills/counts";
import { getTtsListeningSummaries } from "@/data/tts/summaries";
import type { QuestionType } from "@/data/cambridge/types";
import { cached } from "@/lib/content-cache";
import type { PlanContentCatalog } from "./plan";

const MAX_READING_DRILLS = 120;

/** Pretty book label for task titles. */
export function formatBookLabel(id: string, title?: string | null): string {
  if (title?.trim()) {
    return title
      .replace(/^Cambridge IELTS\s*/i, "Cambridge ")
      .replace(/\s+Academic\s*$/i, "")
      .trim();
  }
  if (id.startsWith("cambridge-")) return `Cambridge ${id.replace("cambridge-", "")}`;
  return id
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/**
 * Build the planner content catalog from live data.
 * Falls back to empty arrays on partial failure so generate still works.
 *
 * Assembling this walks book index + several drill list pages. Cached for an
 * hour — generate is rare, and the pieces already live behind content-cache.
 */
export async function loadPlanContentCatalog(): Promise<PlanContentCatalog> {
  return cached("planner:content-catalog", loadPlanContentCatalogUncached, 60 * 60 * 1000, [
    "cambridge-content",
  ]);
}

async function loadPlanContentCatalogUncached(): Promise<PlanContentCatalog> {
  const catalog: PlanContentCatalog = {
    tests: [],
    readingDrills: [],
    listeningDrills: [],
  };

  // ── Books / full tests (Firestore cambridge_books) ────────────────────────
  try {
    const books = await getCambridgeBookIndex();
    for (const b of books) {
      const label = formatBookLabel(b.id, b.title);
      for (const n of b.test_numbers ?? []) {
        if (!Number.isFinite(n) || n < 1) continue;
        catalog.tests.push({
          bookId: b.id,
          bookTitle: label,
          testNumber: n,
        });
      }
    }
  } catch (err) {
    console.error("planner.content: books failed", err);
  }

  // ── Reading drills (Firestore `drills` by type) ───────────────────────────
  try {
    const counts = await getDailyDrillTypeCounts();
    const typesWithContent = DRILL_TYPES.filter((t) => (counts[t.type] ?? 0) > 0);

    // Fetch up to 50 cards per type, stop at MAX_READING_DRILLS.
    for (const t of typesWithContent) {
      if (catalog.readingDrills.length >= MAX_READING_DRILLS) break;
      const pageSize = Math.min(50, MAX_READING_DRILLS - catalog.readingDrills.length);
      const page = await getDailyDrillsListPage(t.type as QuestionType, {
        page: 1,
        pageSize,
      });
      for (const card of page.cards) {
        catalog.readingDrills.push({
          id: card.id,
          slug: t.slug,
          label: t.label,
          title: card.title || t.label,
        });
      }
    }
  } catch (err) {
    console.error("planner.content: reading drills failed", err);
  }

  // ── Listening drills (TTS / owned scripts) ────────────────────────────────
  try {
    const slugByType = new Map(LISTENING_DRILL_TYPES.map((t) => [t.type, t] as const));
    const drills = getTtsListeningSummaries();
    for (const d of drills) {
      const meta = slugByType.get(d.questionType);
      if (!meta) continue;
      catalog.listeningDrills.push({
        id: d.id,
        slug: meta.slug,
        label: meta.label,
        title: d.title?.trim() || meta.label,
      });
    }
  } catch (err) {
    console.error("planner.content: listening drills failed", err);
  }

  return catalog;
}
