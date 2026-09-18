// Helper utilities for admission package generation and validation
import fs from "node:fs";
import path from "node:path";
import { loadPlan, wordBounds, BLOCK_KINDS, root } from "../plan.mjs";
import { checkBlocks, wordCount, lessonText } from "../lesson-check.mjs";

export function cleanText(s) {
  if (typeof s !== "string") return s;
  // Replace straight apostrophes between letters with typographic U+2019
  let out = s.replace(/(\p{L})'(\p{L})/gu, "$1’$2");
  out = out.replace(/(\p{L})`(\p{L})/gu, "$1’$2");
  // Remove accidental markdown asterisks or backticks
  out = out.replace(/\*\*|`|^#{1,6}\s/gm, "");
  return out.trim();
}

export function cleanBlock(block) {
  if (!block || typeof block !== "object") return block;
  const b = { ...block };
  switch (b.kind) {
    case "heading":
    case "paragraph":
    case "callout":
    case "quote":
      if (b.text) b.text = cleanText(b.text);
      if (b.title) b.title = cleanText(b.title);
      if (b.attribution) b.attribution = cleanText(b.attribution);
      break;
    case "list":
    case "checklist":
      if (Array.isArray(b.items)) b.items = b.items.map(cleanText);
      break;
    case "table":
      if (Array.isArray(b.head)) b.head = b.head.map(cleanText);
      if (Array.isArray(b.rows)) b.rows = b.rows.map((r) => r.map(cleanText));
      if (b.caption) b.caption = cleanText(b.caption);
      break;
    case "stats":
      if (Array.isArray(b.items)) {
        b.items = b.items.map((it) => ({
          ...it,
          value: cleanText(it.value),
          label: cleanText(it.label),
          note: it.note ? cleanText(it.note) : undefined,
        }));
      }
      break;
    case "compare":
      if (b.doTitle) b.doTitle = cleanText(b.doTitle);
      if (b.dontTitle) b.dontTitle = cleanText(b.dontTitle);
      if (Array.isArray(b.doItems)) b.doItems = b.doItems.map(cleanText);
      if (Array.isArray(b.dontItems)) b.dontItems = b.dontItems.map(cleanText);
      break;
    case "task":
      if (b.title) b.title = cleanText(b.title);
      if (Array.isArray(b.steps)) b.steps = b.steps.map(cleanText);
      if (b.result) b.result = cleanText(b.result);
      break;
    default:
      break;
  }
  return b;
}

export function validateAndClean(packageSlug, lessonSlug, rawBlocks) {
  const plan = loadPlan(packageSlug);
  const lesson = plan.lessons.find((l) => l.slug === lessonSlug);
  if (!lesson) throw new Error(`Lesson ${lessonSlug} not found in plan ${packageSlug}`);

  const blocks = rawBlocks.map(cleanBlock);
  const [minWords, maxWords] = wordBounds(plan, lesson);
  const bad = checkBlocks(blocks, { minWords, maxWords, kinds: BLOCK_KINDS });

  const wc = wordCount(blocks);
  if (bad.length > 0) {
    console.error(`✗ [${packageSlug}/${lessonSlug}] (${wc} words, bounds: ${minWords}-${maxWords}):`);
    bad.forEach((b) => console.error(`    ${b}`));
    throw new Error(`Validation failed for ${packageSlug}/${lessonSlug}: ${bad.join("; ")}`);
  }

  return { blocks, wordCount: wc };
}

export function savePackage(packageSlug, lessonsMap, sourcesMap) {
  const plan = loadPlan(packageSlug);
  const outDir = path.join(root, "src/data/admission/lessons", packageSlug);
  const sourcesDir = path.join(root, "src/data/admission/sources");
  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(sourcesDir, { recursive: true });

  console.log(`\nValidating & saving ${packageSlug} package (${plan.lessons.length} lessons)...`);

  for (const lesson of plan.lessons) {
    const raw = lessonsMap[lesson.slug];
    if (!raw) throw new Error(`Missing lesson body for ${packageSlug}/${lesson.slug}`);
    const { blocks, wordCount } = validateAndClean(packageSlug, lesson.slug, raw);
    const outFile = path.join(outDir, `${lesson.slug}.json`);
    fs.writeFileSync(outFile, JSON.stringify(blocks, null, 2) + "\n");
    console.log(`  ✓ ${lesson.slug} (${wordCount} words, ${blocks.length} blocks)`);
  }

  const sourcesFile = path.join(sourcesDir, `${packageSlug}.json`);
  fs.writeFileSync(sourcesFile, JSON.stringify({ package: packageSlug, lessons: sourcesMap }, null, 2) + "\n");
  console.log(`  ✓ sources saved to ${path.relative(root, sourcesFile)}`);
}
