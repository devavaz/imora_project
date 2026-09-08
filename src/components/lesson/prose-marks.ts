/**
 * Painting highlights into prose the app renders as MDX rather than as strings.
 *
 * The reading exam highlights *its own* text: `usePassageHighlights` is handed
 * a paragraph as a string and renders the coloured runs itself. A lesson body
 * cannot work that way — `LessonBody` compiles to an opaque ReactNode, and no
 * client component can take one apart (the same wall that forced `/grammar` to
 * cut its beats on the server, on the MDX source).
 *
 * So the model is the exam's and the painting is not. A highlight is still a
 * character range inside one *block*, which is what makes overlaps recolour and
 * a two-paragraph drag split into one record per paragraph. But the range is
 * measured against the block's rendered `textContent` and painted by wrapping
 * the text nodes it covers in `<mark>`, so `**bold**`, a `<KeyTerm>` or a link
 * inside the selection are highlighted through rather than flattened.
 *
 * Two rules keep that safe next to React:
 *
 *  - **`repaint` is a full repaint.** Every pass unwraps every mark and
 *    `normalize()`s the parents first, which hands React's own text nodes back
 *    exactly the data they started with, then re-wraps from the stored offsets.
 *    Nothing accumulates and nothing is edited in place. `prose-marks.test.ts`
 *    pins that round trip, because a paint that leaves the DOM subtly different
 *    from the one React rendered is the failure nobody sees until React
 *    re-renders over it.
 *  - **Block ids are document order, and lesson content is append-only.** A
 *    beat is revealed by mounting it after the ones already on screen, so an
 *    existing block keeps its index; nothing is inserted above it.
 */

import type { HighlightColor } from "@/components/exam/passage-highlights";

export interface ProseHighlight {
  /** Shared by every block-slice of one selection — removal is by group. */
  id: string;
  blockId: string;
  /** Character offsets into the block's rendered text. */
  start: number;
  end: number;
  color: HighlightColor;
  note?: string;
}

/**
 * What counts as a highlightable block. Only leaves are kept (see `tagBlocks`),
 * so a loose list item holding its own `<p>` is measured once, not twice.
 */
const BLOCK_SEL = "p, li, h2, h3, h4, blockquote, dd, dt, td, th, figcaption";

export const MARK_ATTR = "data-hl-id";
const NOTE_ATTR = "data-hl-note";

/** Number the leaf blocks in document order and hand them back. */
export function tagBlocks(container: HTMLElement): HTMLElement[] {
  const all = Array.from(container.querySelectorAll<HTMLElement>(BLOCK_SEL));
  const leaves = all.filter((el) => !all.some((o) => o !== el && el.contains(o)));
  leaves.forEach((el, i) => {
    el.dataset.hlBlock = String(i);
  });
  return leaves;
}

/** Unwrap every mark and merge the text nodes back, restoring the original DOM. */
export function unpaint(container: HTMLElement) {
  const marks = container.querySelectorAll<HTMLElement>(`mark[${MARK_ATTR}]`);
  const parents = new Set<Element>();
  marks.forEach((mark) => {
    const parent = mark.parentNode as Element | null;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    parents.add(parent);
  });
  parents.forEach((p) => p.normalize());
}

/**
 * Wrap `[start, end)` of the block's rendered text. One `<mark>` per text node
 * the range touches, so a range crossing a `<strong>` keeps the emphasis.
 * Targets are collected before anything is split — splitting a node while
 * walking would hand the walker its own new siblings.
 */
function wrapRange(
  block: HTMLElement,
  start: number,
  end: number,
  hl: ProseHighlight,
  colorClass: string,
): HTMLElement[] {
  const doc = block.ownerDocument;
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const targets: Array<{ node: Text; from: number; to: number }> = [];
  let pos = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const len = node.data.length;
    const from = Math.max(start, pos);
    const to = Math.min(end, pos + len);
    if (to > from) targets.push({ node, from: from - pos, to: to - pos });
    pos += len;
  }

  const made: HTMLElement[] = [];
  for (const t of targets) {
    let node = t.node;
    if (t.from > 0) node = node.splitText(t.from);
    if (t.to - t.from < node.data.length) node.splitText(t.to - t.from);
    const mark = doc.createElement("mark");
    mark.setAttribute(MARK_ATTR, hl.id);
    mark.className = colorClass;
    node.parentNode?.insertBefore(mark, node);
    mark.appendChild(node);
    made.push(mark);
  }
  return made;
}

/** Paint one block from its highlights — a later one simply recolours. */
function paintBlock(
  block: HTMLElement,
  list: ProseHighlight[],
  colorClass: (c: HighlightColor) => string,
) {
  const length = (block.textContent ?? "").length;
  if (length === 0) return;

  const owner: Array<ProseHighlight | null> = new Array(length).fill(null);
  for (const h of list) {
    for (let i = Math.max(0, h.start); i < Math.min(length, h.end); i += 1) owner[i] = h;
  }

  const runs: Array<{ start: number; end: number; hl: ProseHighlight | null }> = [];
  for (let i = 0; i < length; i += 1) {
    const last = runs[runs.length - 1];
    if (last && last.hl === owner[i]) last.end = i + 1;
    else runs.push({ start: i, end: i + 1, hl: owner[i] });
  }

  // The note pen goes on the final mark of each highlight only.
  const lastMarkOf = new Map<string, HTMLElement>();
  for (const run of runs) {
    if (!run.hl) continue;
    const made = wrapRange(block, run.start, run.end, run.hl, colorClass(run.hl.color));
    const tail = made[made.length - 1];
    if (tail) lastMarkOf.set(run.hl.id, tail);
  }
  lastMarkOf.forEach((mark, id) => {
    if (list.some((h) => h.id === id && h.note)) mark.setAttribute(NOTE_ATTR, "");
  });
}

/**
 * Bring the container's marks in line with `highlights`: unwrap everything,
 * renumber the blocks, then repaint. Idempotent, and a repaint with no
 * highlights restores exactly the DOM React rendered.
 */
export function repaint(
  container: HTMLElement,
  highlights: ProseHighlight[],
  colorClass: (c: HighlightColor) => string,
) {
  unpaint(container);
  if (highlights.length === 0) {
    tagBlocks(container);
    return;
  }
  const byBlock = new Map<string, ProseHighlight[]>();
  for (const h of highlights) {
    const list = byBlock.get(h.blockId);
    if (list) list.push(h);
    else byBlock.set(h.blockId, [h]);
  }
  for (const block of tagBlocks(container)) {
    const list = byBlock.get(block.dataset.hlBlock ?? "");
    if (list && list.length > 0) paintBlock(block, list, colorClass);
  }
}
