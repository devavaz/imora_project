/**
 * Server-only: load real catalog content for the study planner.
 *
 * Five corpora, one shape. Books come from the Cambridge shelf, reading drills
 * from Neon, listening drills from the TTS manifest, and lessons from the
 * grammar road plus the published course curriculum. The last of those is new:
 * the product's ~330 skill lessons and 77 grammar nodes could not appear in a
 * study plan at all, which meant the plan could tell a reader to drill a
 * question type but never to learn the rule behind the marks they were losing.
 *
 * Everything here is a *projection*. No lesson body, no passage, no answer key
 * — just enough to schedule and deep-link.
 */
import { getCambridgeBookIndex } from "@/data/cambridge/queries";
import {
  DRILL_TYPES,
  LISTENING_DRILL_TYPES,
} from "@/data/drills/constants";
import { getDailyDrillsListPage } from "@/data/drills/list";
import { getDailyDrillTypeCounts } from "@/data/drills/counts";
import { getTtsListeningSummaries } from "@/data/tts/summaries";
import { NODES } from "@/app/grammar/nodes";
import { writtenCurriculumIds } from "@/data/curriculum/bodies.server";
import { getSections } from "@/data/courses/ielts-curriculum.server";
import { courseLessonKey, curriculumLessonKey } from "@/lib/lessons/keys";
import type { QuestionType } from "@/data/cambridge/types";
import { cached } from "@/lib/content-cache";
import { isDrillDifficulty } from "@/data/drills/types";
import type {
  PlanCatalogDrill,
  PlanCatalogLesson,
  PlanContentCatalog,
  Skill,
} from "./types";

/**
 * Breadth, not depth.
 *
 * This used to be a flat cap of 120 filled type by type, 50 at a time — so the
 * catalog held True/False/Not Given, Yes/No/Not Given and half of Matching
 * Headings, and nothing else. Since the generator walked it in order, *every*
 * reading drill in a four-week plan was the same question type, and the weak
 * type a reader actually needed was usually not in the catalog at all. A cap
 * per type is what makes the seventeen types reachable.
 */
const PER_TYPE = 24;
const MAX_READING_DRILLS = 420;

/** The 1-based positions in a paper that a reader could actually answer. */
function answerable<T>(list: T[] | undefined, usable: (item: T) => boolean): number[] {
  if (!Array.isArray(list)) return [];
  const out: number[] = [];
  list.forEach((item, i) => {
    if (usable(item)) out.push(i + 1);
  });
  return out;
}

/** Which section of the listening paper a drill imitates, from its id. */
const SECTION_IN_ID = /(?:^|-)s([1-4])-/;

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
 * Assembling this walks the book index, several drill list pages and the
 * curriculum document. Cached for an hour — generate is rare, and the pieces
 * already live behind content-cache.
 */
export async function loadPlanContentCatalog(): Promise<PlanContentCatalog> {
  return cached("planner:content-catalog:v2", loadPlanContentCatalogUncached, 60 * 60 * 1000, [
    "cambridge-content",
  ]);
}

async function loadPlanContentCatalogUncached(): Promise<PlanContentCatalog> {
  const catalog: PlanContentCatalog = {
    tests: [],
    readingDrills: [],
    listeningDrills: [],
    lessons: [],
  };

  // ── Books / full tests ────────────────────────────────────────────────────
  // `parts` is read from the per-test summary rather than assumed. 53 of the
  // 206 tests on the shelf carry no Reading paper and `gold-1` carries 45
  // tests with Listening alone; assuming four papers per test is what minted
  // links into books that never had them.
  try {
    const books = await getCambridgeBookIndex();
    for (const b of books) {
      const label = formatBookLabel(b.id, b.title);
      for (const n of b.test_numbers ?? []) {
        if (!Number.isFinite(n) || n < 1) continue;
        const summary = b.test_summaries?.[String(n)];
        if (!summary) continue;
        // Writing is an array on newer books and a `{task1, task2}` map on
        // older ones — both shapes are live on the shelf.
        const writingTasks = Array.isArray(summary.writing)
          ? summary.writing
          : Object.values(summary.writing ?? {});
        const parts: Record<Skill, number[]> = {
          // A passage or section with no `questionRange` has no questions in
          // it; a writing task with no prompt has nothing to answer. Both are
          // real on the shelf, and both open a page the reader cannot use.
          reading: answerable(summary.reading, (p) => Boolean(p?.questionRange)),
          listening: answerable(summary.listening, (p) => Boolean(p?.questionRange)),
          writing: answerable(writingTasks, (t) =>
            Boolean(t?.prompt?.trim() || String(t?.instruction ?? "").trim()),
          ),
          speaking: answerable(summary.speaking, (p) =>
            Boolean(p?.topic?.trim() || p?.cueCard || (p?.questions?.length ?? 0) > 0),
          ),
        };
        if (Object.values(parts).every((list) => list.length === 0)) continue;
        catalog.tests.push({ bookId: b.id, bookTitle: label, testNumber: n, parts });
      }
    }
  } catch (err) {
    console.error("planner.content: books failed", err);
  }

  // ── Reading drills (Neon `drills` by type) ────────────────────────────────
  try {
    const counts = await getDailyDrillTypeCounts();
    const typesWithContent = DRILL_TYPES.filter((t) => (counts[t.type] ?? 0) > 0);

    for (const t of typesWithContent) {
      if (catalog.readingDrills.length >= MAX_READING_DRILLS) break;
      const pageSize = Math.min(PER_TYPE, MAX_READING_DRILLS - catalog.readingDrills.length);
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
          questionType: card.questionType ?? t.type,
          difficulty: isDrillDifficulty(card.difficulty) ? card.difficulty : null,
        });
      }
    }
  } catch (err) {
    console.error("planner.content: reading drills failed", err);
  }

  // ── Listening drills (TTS / owned scripts) ────────────────────────────────
  try {
    const slugByType = new Map(LISTENING_DRILL_TYPES.map((t) => [t.type, t] as const));
    for (const d of getTtsListeningSummaries()) {
      const meta = slugByType.get(d.questionType);
      if (!meta) continue;
      const m = SECTION_IN_ID.exec(d.id);
      const drill: PlanCatalogDrill = {
        id: d.id,
        slug: meta.slug,
        label: meta.label,
        title: d.title?.trim() || meta.label,
        questionType: d.questionType,
        difficulty: isDrillDifficulty(d.difficulty) ? d.difficulty : null,
        ...(m ? { section: Number(m[1]) } : {}),
      };
      catalog.listeningDrills.push(drill);
    }
  } catch (err) {
    console.error("planner.content: listening drills failed", err);
  }

  // ── Lessons ───────────────────────────────────────────────────────────────
  catalog.lessons = await loadPlanLessons();

  return catalog;
}

/**
 * The grammar road and the course shelf, projected to what a plan needs.
 *
 * Grammar nodes are filed under **writing**: the road is the IELTS grammar
 * curriculum, every node's `rule` line names what the structure costs in a
 * paper, and the criterion it moves — Grammatical Range & Accuracy — is worth
 * a quarter of the Writing mark. Speaking is served by its own course lessons,
 * which is where speaking is actually taught.
 *
 * Only nodes that have a written body are offered. Scheduling a placeholder
 * board is worse than scheduling nothing.
 */
async function loadPlanLessons(): Promise<PlanCatalogLesson[]> {
  const out: PlanCatalogLesson[] = [];

  try {
    const written = new Set(writtenCurriculumIds());
    let order = 0;
    for (const node of NODES) {
      // Prefaces argue for the course; checkpoints have no body of their own.
      if (node.chapter === "start" || node.kind === "checkpoint") continue;
      if (!written.has(node.id)) continue;
      out.push({
        key: curriculumLessonKey(node.id),
        href: `/grammar/${node.id}`,
        title: node.title,
        minutes: 8,
        skill: "writing",
        order: order++,
        family: "grammar",
      });
    }
  } catch (err) {
    console.error("planner.content: grammar road failed", err);
  }

  try {
    const sections = await getSections();
    const SKILL_SECTIONS: Skill[] = ["listening", "reading", "writing", "speaking"];
    for (const section of sections) {
      if (!SKILL_SECTIONS.includes(section.key as Skill)) continue;
      const skill = section.key as Skill;
      let order = 0;
      for (const course of section.courses ?? []) {
        for (const lesson of course.lessons ?? []) {
          out.push({
            key: courseLessonKey(skill, course.slug, lesson.slug),
            href: `/courses/${skill}/${course.slug}/${lesson.slug}`,
            title: lesson.title,
            minutes: Math.max(5, Number(lesson.minutes) || 10),
            skill,
            order: order++,
            family: "course",
          });
        }
      }
    }
  } catch (err) {
    console.error("planner.content: course lessons failed", err);
  }

  return out;
}
