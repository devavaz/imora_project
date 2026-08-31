/**
 * Server-only: load Part 2 cue cards from Firestore Cambridge catalog.
 */
import {
  getCambridgeBookIndex,
  getCambridgeCatalog,
  type CatalogSpeakingSummary,
} from "@/data/cambridge/queries";
import { hasLocalCambridgeContent } from "@/data/cambridge/local-loader";
import { cached } from "@/lib/content-cache";
import type { CueCard } from "./cues";
import { CUE_CARDS } from "./cues";
import { isPart2, part2ToCueCard } from "./from-cambridge";

function bookTitleMap(
  books: { id: string; title: string }[],
): Map<string, string> {
  return new Map(books.map((b) => [b.id, b.title]));
}

/** Extract Part 2 cues from book-index summaries (cheap). */
function fromSummaries(
  index: Awaited<ReturnType<typeof getCambridgeBookIndex>>,
): CueCard[] {
  const out: CueCard[] = [];
  const titles = bookTitleMap(
    index.map((b) => ({ id: b.id, title: b.title })),
  );

  for (const b of index) {
    if (!b.test_summaries) continue;
    for (const n of b.test_numbers) {
      const sum = b.test_summaries[String(n)];
      const speaking = sum?.speaking;
      if (!Array.isArray(speaking)) continue;
      speaking.forEach((p: CatalogSpeakingSummary, i) => {
        if (!isPart2(p, i)) return;
        const card = part2ToCueCard(
          {
            topic: p.topic ?? "",
            cueCard: p.cueCard,
            questions: p.questions ?? [],
          },
          {
            bookId: b.id,
            testNumber: n,
            bookTitle: titles.get(b.id),
          },
        );
        if (card) out.push(card);
      });
    }
  }
  return out;
}

/** Extract from full test docs (fallback when summaries lack cue text). */
async function fromFullCatalog(): Promise<CueCard[]> {
  const { books, tests } = await getCambridgeCatalog();
  const titles = bookTitleMap(books);
  const out: CueCard[] = [];

  for (const t of tests) {
    const speaking = t.data?.speaking;
    if (!Array.isArray(speaking)) continue;
    speaking.forEach((p, i) => {
      if (!isPart2(p, i)) return;
      const card = part2ToCueCard(p, {
        bookId: t.book_id,
        testNumber: t.test_number,
        bookTitle: titles.get(t.book_id),
      });
      if (card) out.push(card);
    });
  }
  return out;
}

/**
 * Live Part 2 bank. Prefers book summaries; falls back to full tests, then static.
 *
 * Cached for an hour: the bank only changes on a Cambridge re-seed, and the
 * uncached path can walk the full catalog. Admin invalidate still drops it.
 */
export async function loadPart2Cues(): Promise<{
  cues: CueCard[];
  source: "summaries" | "catalog" | "fallback";
}> {
  return cached("speaking:part2-cues", loadPart2CuesUncached, 60 * 60 * 1000, [
    "cambridge-content",
  ]);
}

async function loadPart2CuesUncached(): Promise<{
  cues: CueCard[];
  source: "summaries" | "catalog" | "fallback";
}> {
  try {
    const index = await getCambridgeBookIndex();
    const cues = fromSummaries(index).filter((c) => c.topic.length >= 8);

    // Summaries may still be old (first-line cue only). Expand via full catalog
    // only when local JSON is on disk — Firestore full-catalog scans are too
    // expensive for a cue bank (prefer static fallback instead).
    if (cues.length < 15 && hasLocalCambridgeContent()) {
      const full = await fromFullCatalog();
      if (full.length > cues.length) {
        return { cues: dedupe(full), source: "catalog" };
      }
    }

    if (cues.length > 0) {
      return { cues: dedupe(cues), source: "summaries" };
    }
  } catch (err) {
    console.error("loadPart2Cues failed", err);
  }

  if (hasLocalCambridgeContent()) {
    try {
      const full = await fromFullCatalog();
      if (full.length > 0) return { cues: dedupe(full), source: "catalog" };
    } catch (err) {
      console.error("loadPart2Cues catalog failed", err);
    }
  }

  return { cues: CUE_CARDS, source: "fallback" };
}

function dedupe(cards: CueCard[]): CueCard[] {
  const seen = new Set<string>();
  const out: CueCard[] = [];
  for (const c of cards) {
    const k = c.topic.toLowerCase().replace(/\s+/g, " ").slice(0, 80);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  // Prefer richer banks first (stable by book id)
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
