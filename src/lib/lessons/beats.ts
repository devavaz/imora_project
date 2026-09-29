/**
 * Cutting a lesson body into the pieces a reader is shown one at a time.
 *
 * The read screen used to hand over the whole article and gate its button on
 * scrolling to the foot of it. That works, and it is also the thing that makes
 * a learner close the tab: a wall of a foreign language, arriving all at once,
 * reads as *how much is left* long before it reads as a lesson. So the article
 * arrives in beats — one section on screen, a button that adds the next.
 *
 * Nothing is hidden and nothing is paginated: revealed beats stay on the page,
 * so the lesson builds into exactly the article it always was and a reader can
 * scroll back over what they have already been through.
 *
 * **A beat is a section, not a paragraph.** Splitting at every blank line turns
 * a 300-word lesson into eleven clicks, which trades one bad feeling (dread)
 * for another (drudgery). Headings are where an author already decided one idea
 * ends, so that is the cut — with a size cap underneath it, because a section
 * that runs past a screen is the wall again in miniature.
 *
 * The split happens on the server, on the MDX source, because that is the only
 * place it can: `LessonBody` compiles to an opaque ReactNode and a client
 * component cannot take it apart. Each beat is compiled separately, which costs
 * one MDX compile per beat instead of one per lesson — `/grammar` is statically
 * rendered, so that is build time, not request time. If the written set ever
 * grows past a few dozen lessons, that build cost is the thing to look at
 * (along with the note in `path.tsx` about shipping every body at once).
 *
 * Pure, and `bodies.test.ts`'s neighbour `beats.test.ts` is what holds it
 * honest: every beat has to compile alone, so every beat has to close the
 * component tags it opens.
 */

import { countProseWords } from "./body-budget";

/**
 * Where a beat stops growing. Roughly a phone screen of prose — past this the
 * reader is scrolling inside a step, which is the problem the steps exist to
 * remove. It is a cap, not a target: a 30-word section is a fine beat.
 */
export const BEAT_MAX_WORDS = 110;

/**
 * The cap for a `/courses` lesson, which is a different animal: those run a
 * median of ~980 words against a grammar node's budgeted 160–340, and there
 * are 382 of them. They are cut by `splitLessonBeats` below, on their own
 * headings rather than on this number — the cap only decides when a section is
 * too long to hand over whole.
 */
export const COURSE_BEAT_MAX_WORDS = 340;

/**
 * The block components a body may open and close. Splitting inside one would
 * hand MDX an unbalanced tree and take the lesson down, so a blank line only
 * ends a block at depth zero.
 */
const CONTAINER = /<(\/?)(Callout|Steps|Step|Compare|Do|Dont|KeyTerm|Worked|Trace)\b([^>]*)>/g;

/** How far this line opens (+) or closes (−) the container stack. */
function netDepth(line: string): number {
  let net = 0;
  let match: RegExpExecArray | null;
  CONTAINER.lastIndex = 0;
  while ((match = CONTAINER.exec(line)) !== null) {
    const [, slash, , rest] = match;
    if (/\/\s*$/.test(rest)) continue; // <Tag … /> — opens and closes itself
    net += slash ? -1 : 1;
  }
  return net;
}

/** Container tags left open across a whole chunk. Zero means it compiles alone. */
export function unbalancedDepth(mdx: string): number {
  let depth = 0;
  for (const line of mdx.split("\n")) depth += netDepth(line);
  return depth;
}

const HEADING = /^#{1,6}\s/;

/**
 * Blank-line-separated blocks, with blank lines *inside* a container or a code
 * fence left where they are.
 */
function toBlocks(source: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  let depth = 0;
  let fenced = false;

  const flush = () => {
    const block = current.join("\n").trim();
    if (block) blocks.push(block);
    current = [];
  };

  for (const line of source.replace(/\r\n?/g, "\n").split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (!fenced && depth === 0 && !line.trim()) {
      flush();
      continue;
    }
    current.push(line);
    if (!fenced) depth = Math.max(0, depth + netDepth(line));
  }
  flush();
  return blocks;
}

/**
 * One lesson body, cut into the beats the read screen steps through.
 *
 * A new beat starts at a heading, or when the current one has reached
 * `maxWords` — unless all it holds so far is headings, because a step whose
 * whole content is a title tells the reader nothing and costs a click to find
 * that out.
 *
 * This is the grammar cut, and it suits a 250-word node whose few headings are
 * the lesson's moves. A `/courses` body is four times as long and carries a
 * real outline, so it is cut by `splitLessonBeats` instead — see the note
 * there for what a word count gets wrong on one.
 *
 * Every block of the source lands in exactly one beat: the reveal is a
 * curtain, never an edit.
 */
export function splitBeats(
  source: string,
  { maxWords = BEAT_MAX_WORDS }: { maxWords?: number } = {},
): string[] {
  const beats: string[] = [];
  let current: string[] = [];
  let words = 0;

  for (const block of toBlocks(source)) {
    const blockWords = countProseWords(block);
    const titleOnly = current.every((b) => HEADING.test(b));
    const breaks =
      current.length > 0 &&
      !titleOnly &&
      (HEADING.test(block) || words + blockWords > maxWords);

    if (breaks) {
      beats.push(current.join("\n\n"));
      current = [];
      words = 0;
    }
    current.push(block);
    words += blockWords;
  }
  if (current.length > 0) beats.push(current.join("\n\n"));
  return beats;
}

/* ────────────────────────────────────────────────────────────────────────────
 * A course lesson is cut on its own outline.
 *
 * `splitBeats` above measures a beat in words: a heading may start one, and a
 * word cap ends one wherever it happens to fall. On a 250-word grammar node,
 * whose headings *are* its few moves, that is fine. On a 980-word course body
 * it produced both of the things a reader complains about at once — measured
 * over all 382 bodies at max 340 / min 160, the settings this replaces:
 *
 * - a beat ran a median of **217 words** (p90 307), and **32%** were over 250;
 * - **8%** of beats began in the middle of a section, with no heading — the
 *   reader pressed Continue and landed on "Shuningdek, …" ("Also, …").
 *
 * The second one is caused by the cure for the first. `minWords` held a
 * heading back until the current beat had earned 160 words, so the cut then
 * landed on the word cap instead — mid-idea. Lowering the cap makes it worse,
 * not better: at 220 words, 28% of beats start mid-section; at grammar's 110,
 * 46% do.
 *
 * A word count cannot find the seam because it is not looking for one. The
 * author already marked every seam: these bodies carry no `#`, a median of
 * four `##` sections, and `###` subsections beneath them. So the cut is the
 * outline, in three tiers, each falling back only when the one above cannot
 * hold the piece under the cap:
 *
 *   1. **one `##` section per beat** — a whole idea, opening with its own
 *      title, which is what makes a step feel like something worth reading
 *      rather than a slice of something;
 *   2. an over-long section is cut at **its own `###` subheadings** — still
 *      titled, still whole, one level finer;
 *   3. only a long section with no subheadings is cut by paragraph, and that
 *      beat is marked `continued` and carries the heading it belongs to, so
 *      the reader is told which idea they are still inside.
 *
 * Nothing merges. Two sections never share a beat: "read one meaningful thing"
 * is the whole point, and a step holding the end of one idea and the start of
 * the next is the mixing this replaces.
 *
 * Measured on the same corpus at cap 340: a beat runs a median of **149
 * words** (p90 261), **11%** are over 250, and **0.8%** are continuations —
 * 18 beats in 17 lessons, each of which has one genuinely long section with
 * no subheadings in it. The cost is two more presses (median 4 → 6), which
 * buys a titled idea per press.
 * ────────────────────────────────────────────────────────────────────────── */

/** One step of a course lesson. */
export interface LessonBeat {
  /** The MDX for this beat, which compiles on its own. */
  mdx: string;
  /**
   * True when tier 3 had to cut inside a section, so this beat is the rest of
   * the previous one rather than a new idea. The reader is told.
   */
  continued: boolean;
  /** The section this beat continues, without its `#` marks. Set when `continued`. */
  heading?: string;
}

/** The heading depth of a block, or 0 if it is not a heading. */
function headingLevel(block: string): number {
  const match = /^(#{1,6})\s/.exec(block);
  return match ? match[1].length : 0;
}

/** A heading block's text, for a continuation label. */
function headingText(block: string): string {
  return block.replace(/^#{1,6}\s+/, "").replace(/\s+#*$/, "").trim();
}

/** Split a run of blocks wherever a heading of exactly `level` starts. */
function cutAtLevel(blocks: string[], level: number): string[][] {
  const runs: string[][] = [];
  let current: string[] = [];
  for (const block of blocks) {
    if (headingLevel(block) === level && current.length > 0) {
      runs.push(current);
      current = [];
    }
    current.push(block);
  }
  if (current.length > 0) runs.push(current);
  return runs;
}

/** Last resort: fill up to `maxWords` and start again at the next block. */
function cutAtCap(blocks: string[], maxWords: number): string[][] {
  const runs: string[][] = [];
  let current: string[] = [];
  let words = 0;
  for (const block of blocks) {
    const blockWords = countProseWords(block);
    if (current.length > 0 && words + blockWords > maxWords) {
      runs.push(current);
      current = [];
      words = 0;
    }
    current.push(block);
    words += blockWords;
  }
  if (current.length > 0) runs.push(current);
  return runs;
}

const totalWords = (blocks: string[]) => blocks.reduce((n, b) => n + countProseWords(b), 0);

/**
 * One course lesson body, cut into the steps the read screen reveals.
 *
 * The heading levels are read off the body rather than assumed: seventeen of
 * the 382 bodies start at `###` with no `##` above it, and hard-coding "`##`
 * is a section" would hand those readers the whole lesson in one press. The
 * shallowest level present is the section; the next one down is the subsection.
 *
 * Every block of the source lands in exactly one beat — the reveal is a
 * curtain, never an edit.
 */
export function splitLessonBeats(
  source: string,
  { maxWords = COURSE_BEAT_MAX_WORDS }: { maxWords?: number } = {},
): LessonBeat[] {
  const blocks = toBlocks(source);
  const levels = blocks.map(headingLevel).filter((n) => n > 0);
  const sectionLevel = levels.length > 0 ? Math.min(...levels) : 0;
  const deeper = levels.filter((n) => n > sectionLevel);
  const subLevel = deeper.length > 0 ? Math.min(...deeper) : 0;

  // Tier 1 — one section per beat.
  let runs = sectionLevel > 0 ? cutAtLevel(blocks, sectionLevel) : [blocks];

  // Tier 2 — a section that will not fit is cut at its own subheadings.
  if (subLevel > 0) {
    runs = runs.flatMap((run) => (totalWords(run) > maxWords ? cutAtLevel(run, subLevel) : [run]));
  }

  // Tier 3 — and only then by paragraph, saying so.
  const beats: LessonBeat[] = [];
  for (const run of runs) {
    if (totalWords(run) <= maxWords) {
      beats.push({ mdx: run.join("\n\n"), continued: false });
      continue;
    }
    // The heading this run opens with, if any — what the continuation belongs to.
    const opener = headingLevel(run[0]) > 0 ? headingText(run[0]) : undefined;
    cutAtCap(run, maxWords).forEach((part, i) => {
      beats.push(
        i === 0
          ? { mdx: part.join("\n\n"), continued: false }
          : { mdx: part.join("\n\n"), continued: true, heading: opener },
      );
    });
  }
  return beats;
}
