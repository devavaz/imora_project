"use client";

/**
 * Highlighting for exam text the app does not render from a string — the
 * question panes of both exams and the listening transcript.
 *
 * `usePassageHighlights` paints by rendering the coloured runs itself, which
 * needs the text as one string. A question group is the opposite: dozens of
 * components with inputs, option rows and drag chips between the words. And
 * the lesson reader's answer — wrapping text nodes in `<mark>` — is not safe
 * here, because this DOM is live: a pane that re-renders on every answer would
 * have React updating and removing text nodes we had split and moved.
 *
 * So nothing in the DOM is touched. A highlight is a character range inside
 * one `data-hl-block` (the same model as the passage), and it is painted with
 * the CSS Custom Highlight API: a `Range` registered under a name that a
 * `::highlight()` rule styles. A browser without the API simply never shows
 * the toolbar.
 *
 * Two things follow from painting ranges rather than elements:
 *
 *  - **Ranges are rebuilt from the stored offsets, not kept.** Switching part
 *    unmounts the questions and a live Range collapses with them, so every
 *    DOM change in the pane re-resolves the records still on screen. A record
 *    whose block is not mounted is kept and comes back with its part.
 *  - **Offsets drift, so the selected words are stored too.** Marking the
 *    paper inserts text above a highlight; when the offsets no longer hold the
 *    words, the nearest occurrence of them is used instead.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  selectionToParts,
  type HighlightColor,
  type HighlightControlsApi,
} from "@/components/exam/passage-highlights";

export interface RangeHighlight {
  /** Shared by every block-slice of one selection — removal is by group. */
  id: string;
  blockId: string;
  /** Character offsets into the block's `textContent`. */
  start: number;
  end: number;
  /** The words selected, to find the range again once the offsets drift. */
  text: string;
  color: HighlightColor;
  note?: string;
}

/**
 * Turn a stored highlight back into a Range over the block as it is now, or
 * null when its words are no longer there.
 */
export function resolveRange(
  block: HTMLElement,
  h: Pick<RangeHighlight, "start" | "end" | "text">,
): Range | null {
  const doc = block.ownerDocument;
  const walker = doc.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let full = "";
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    nodes.push(node);
    full += node.data;
  }

  let start = h.start;
  if (full.slice(h.start, h.end) !== h.text) {
    let best = -1;
    for (let at = full.indexOf(h.text); at !== -1; at = full.indexOf(h.text, at + 1)) {
      if (best === -1 || Math.abs(at - h.start) < Math.abs(best - h.start)) best = at;
    }
    if (best === -1) return null;
    start = best;
  }
  const end = start + h.text.length;

  const range = doc.createRange();
  let pos = 0;
  let open = false;
  for (const node of nodes) {
    const len = node.data.length;
    if (!open && start < pos + len) {
      range.setStart(node, start - pos);
      open = true;
    }
    if (open && end <= pos + len) {
      range.setEnd(node, end - pos);
      return range;
    }
    pos += len;
  }
  return null;
}

// ── The registry ────────────────────────────────────────────────────────────
// `CSS.highlights` is one map per document, keyed by the name the stylesheet
// matches, and several panes paint at once (questions and transcript; under
// React Activity, a second exam kept alive off screen). Each hook instance
// owns a slice here and the named sets are rebuilt from all of them.

interface Painted {
  highlight: RangeHighlight;
  range: Range;
}

const owners = new Map<object, Painted[]>();

const registryName = (h: RangeHighlight) =>
  `exam-hl-${h.color}${h.note ? "-note" : ""}`;

const REGISTRY_NAMES = (["yellow", "crimson", "teal"] as const).flatMap((c) => [
  `exam-hl-${c}`,
  `exam-hl-${c}-note`,
]);

function highlightsSupported(): boolean {
  return (
    typeof CSS !== "undefined" &&
    "highlights" in CSS &&
    typeof Highlight !== "undefined"
  );
}

// The passage's palette (COLOR_CLASS), as `::highlight()` rules. They are added
// to the page from here rather than written in globals.css because the CSS
// pipeline does not know the pseudo-element yet and warns on every build. A
// highlight carrying a note is underlined with dashes — a range cannot hold
// the note icon the passage draws.
const TINTS: Record<HighlightColor, [string, string]> = {
  yellow: ["#fef3c7", "#fbbf24"],
  crimson: ["#ffe4e6", "#fb7185"],
  teal: ["#d1fae5", "#34d399"],
};

function ensureStyles() {
  if (document.querySelector("style[data-exam-hl]")) return;
  const style = document.createElement("style");
  style.setAttribute("data-exam-hl", "");
  style.textContent = (Object.keys(TINTS) as HighlightColor[])
    .map((c) => {
      const [fill, line] = TINTS[c];
      const rule = (name: string, lineStyle: string) =>
        `::highlight(${name}){background-color:${fill};text-decoration:underline ${lineStyle} ${line};text-decoration-thickness:2px}`;
      return rule(`exam-hl-${c}`, "solid") + rule(`exam-hl-${c}-note`, "dashed");
    })
    .join("");
  document.head.appendChild(style);
}

function syncRegistry() {
  if (!highlightsSupported()) return;
  ensureStyles();
  const byName = new Map<string, Range[]>();
  for (const painted of owners.values()) {
    for (const p of painted) {
      const name = registryName(p.highlight);
      const list = byName.get(name);
      if (list) list.push(p.range);
      else byName.set(name, [p.range]);
    }
  }
  for (const name of REGISTRY_NAMES) {
    const ranges = byName.get(name);
    if (ranges) CSS.highlights.set(name, new Highlight(...ranges));
    else CSS.highlights.delete(name);
  }
}

/** Form controls answer on click; a drag that ends on one is still a click. */
const CONTROL_SEL = "input, select, textarea, button, [data-hl-ui]";

interface RangeHighlightsApi extends HighlightControlsApi {
  highlights: RangeHighlight[];
  /** Spread onto the scrolling pane, which must be `relative`. */
  paneProps: {
    onMouseDown: (e: React.MouseEvent) => void;
    onMouseUp: (e: React.MouseEvent) => void;
    onClickCapture: (e: React.MouseEvent) => void;
    onClick: (e: React.MouseEvent) => void;
  };
}

export function useRangeHighlights(
  paneRef: RefObject<HTMLElement | null>,
): RangeHighlightsApi {
  const [highlights, setHighlights] = useState<RangeHighlight[]>([]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [clicked, setClicked] = useState<{
    highlight: RangeHighlight;
    x: number;
    y: number;
  } | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const pendingRef = useRef<Array<Omit<RangeHighlight, "id" | "color" | "note">>>([]);
  const downRef = useRef<{ x: number; y: number } | null>(null);
  // Identity for this instance's slice of the registry.
  const owner = useMemo(() => ({}), []);

  /** Pane-relative coordinates for a viewport rect, scroll included. */
  const toPaneCoords = useCallback(
    (rect: DOMRect, offsetX: number, offsetY: number) => {
      const pane = paneRef.current;
      if (!pane) return null;
      const paneRect = pane.getBoundingClientRect();
      return {
        x: Math.max(10, rect.left - paneRect.left + rect.width / 2 - offsetX),
        y: rect.top - paneRect.top + pane.scrollTop - offsetY,
      };
    },
    [paneRef],
  );

  // Paint, and repaint whenever the pane's DOM changes under the ranges.
  useEffect(() => {
    const pane = paneRef.current;
    if (!pane || !highlightsSupported()) return;

    const paint = () => {
      const blocks = new Map<string, HTMLElement | null>();
      const painted: Painted[] = [];
      for (const h of highlights) {
        let block = blocks.get(h.blockId);
        if (block === undefined) {
          block = pane.querySelector<HTMLElement>(
            `[data-hl-block="${CSS.escape(h.blockId)}"]`,
          );
          blocks.set(h.blockId, block);
        }
        const range = block && resolveRange(block, h);
        if (range) painted.push({ highlight: h, range });
      }
      owners.set(owner, painted);
      syncRegistry();
    };
    paint();

    let frame = 0;
    const observer =
      highlights.length > 0
        ? new MutationObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(paint);
          })
        : null;
    observer?.observe(pane, { childList: true, subtree: true, characterData: true });

    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      owners.delete(owner);
      syncRegistry();
    };
  }, [highlights, owner, paneRef]);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    downRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const onMouseUp = useCallback(
    (e: React.MouseEvent) => {
      // The toolbar suppresses mousedown to keep the selection alive, so its own
      // mouseup bubbles here — ignore it rather than recomputing the menu.
      if ((e.target as HTMLElement).closest?.("[data-hl-ui]")) return;
      const pane = paneRef.current;
      const selection = window.getSelection();
      if (
        !pane ||
        !highlightsSupported() ||
        !selection ||
        selection.isCollapsed ||
        !selection.rangeCount
      ) {
        pendingRef.current = [];
        setMenu(null);
        return;
      }
      const range = selection.getRangeAt(0);
      const parts = selectionToParts(range, pane).flatMap((p) => {
        const block = pane.querySelector<HTMLElement>(
          `[data-hl-block="${CSS.escape(p.blockId)}"]`,
        );
        const text = (block?.textContent ?? "").slice(p.start, p.end);
        return text ? [{ ...p, text }] : [];
      });
      if (parts.length === 0) {
        pendingRef.current = [];
        setMenu(null);
        return;
      }
      pendingRef.current = parts;
      setNoteMode(false);
      setNoteInput("");
      setClicked(null);
      setMenu(toPaneCoords(range.getBoundingClientRect(), 80, 48));
    },
    [paneRef, toPaneCoords],
  );

  // Question text sits inside things that act on a click — an option row is a
  // <label>, a question line sets the active question. A drag that selects
  // words ends in a click on the same element, and without this the act of
  // highlighting an option would also choose it.
  const onClickCapture = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest?.(CONTROL_SEL)) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) return;
    const down = downRef.current;
    const dragged =
      down !== null && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4;
    if (dragged || e.detail >= 2) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, []);

  // A painted range is not an element, so there is nothing to put a click
  // handler on — find the highlight under the pointer by its rectangles.
  const onClick = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest?.("[data-hl-ui]")) return;
      for (const p of owners.get(owner) ?? []) {
        for (const rect of Array.from(p.range.getClientRects())) {
          if (
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom
          ) {
            const coords = toPaneCoords(rect, 100, 8);
            if (!coords) return;
            setMenu(null);
            setClicked({ highlight: p.highlight, ...coords });
            return;
          }
        }
      }
      setClicked(null);
    },
    [owner, toPaneCoords],
  );

  const addHighlight = useCallback((color: HighlightColor, note?: string) => {
    const parts = pendingRef.current;
    if (parts.length === 0) return;
    const id = Math.random().toString(36).substring(2, 9);
    setHighlights((prev) => [
      ...prev,
      ...parts.map((p) => ({ ...p, id, color, note: note || undefined })),
    ]);
    pendingRef.current = [];
    window.getSelection()?.removeAllRanges();
    setMenu(null);
    setNoteMode(false);
    setNoteInput("");
  }, []);

  const clearHighlight = useCallback((id: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  }, []);

  const closeClicked = useCallback(() => setClicked(null), []);

  const paneProps = useMemo(
    () => ({ onMouseDown, onMouseUp, onClickCapture, onClick }),
    [onMouseDown, onMouseUp, onClickCapture, onClick],
  );

  return {
    highlights,
    paneProps,
    addHighlight,
    clearHighlight,
    menu,
    clicked,
    closeClicked,
    noteMode,
    setNoteMode,
    noteInput,
    setNoteInput,
  };
}
