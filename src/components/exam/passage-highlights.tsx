"use client";

/**
 * Passage highlighting — shared by the reading exam and the reading drills.
 *
 * A highlight is stored as a character range inside one *block* (the `<p>` that
 * renders a paragraph, or one blank-line-separated chunk of a paragraph), not
 * as a text snippet. The earlier text-matching implementation failed in four
 * ways that all read to the user as "highlighting is broken":
 *
 *  1. a selection spanning two paragraphs matched nothing, so the toolbar
 *     appeared, the toast said "Highlighted." and no colour was painted;
 *  2. a selection spanning two blocks of the *same* stored paragraph did the
 *     same, because both blocks shared one paragraph id;
 *  3. `indexOf` painted *every* occurrence of the selected words in that
 *     paragraph, so highlighting one "vitamins" lit up all of them;
 *  4. a new highlight overlapping an existing one was dropped silently.
 *
 * Offsets fix all four: a selection is split into one record per block it
 * touches (sharing a group id so removing one removes the lot), and painting
 * walks a per-character owner map, so overlaps simply recolour — last write
 * wins — instead of being discarded.
 *
 * Every highlightable block must carry `data-hl-block="<id>"`, and its rendered
 * text must be exactly the display string passed to `renderBlock` (markers
 * stripped) — offsets are measured against the DOM.
 */

import React, {
  useCallback,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  Note as StickyNote,
  Trash,
  X,
} from "@phosphor-icons/react";

export type HighlightColor = "yellow" | "crimson" | "teal";

interface PassageHighlight {
  /** Shared by every block-slice of one selection — removal is by group. */
  id: string;
  blockId: string;
  /** Character offsets into the block's display string. */
  start: number;
  end: number;
  color: HighlightColor;
  note?: string;
}

export const COLOR_CLASS: Record<HighlightColor, string> = {
  yellow: "bg-amber-100 border-b-2 border-amber-400 cursor-pointer",
  crimson: "bg-rose-100 border-b-2 border-rose-400 cursor-pointer",
  teal: "bg-emerald-100 border-b-2 border-emerald-400 cursor-pointer",
};

/**
 * Strip inline markup from passage text — `**bold**` and `_italic_` —
 * returning the display string (markers removed) plus the styled ranges in
 * display coordinates. Rendering off the display string is what keeps the DOM
 * text identical to the string highlight offsets are measured against.
 * Unmatched markers are left as literal text. Italic uses `_` so it never
 * collides with bold's `**`.
 */
function stripMarkers(raw: string): {
  display: string;
  bold: Array<[number, number]>;
  italic: Array<[number, number]>;
} {
  const bold: Array<[number, number]> = [];
  const italic: Array<[number, number]> = [];
  let display = "";
  let last = 0;
  const re = /\*\*([\s\S]+?)\*\*|_([\s\S]+?)_/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    display += raw.slice(last, m.index);
    const start = display.length;
    const content = m[1] !== undefined ? m[1] : (m[2] as string);
    display += content;
    (m[1] !== undefined ? bold : italic).push([start, display.length]);
    last = re.lastIndex;
  }
  display += raw.slice(last);
  return { display, bold, italic };
}

export interface PendingPart {
  blockId: string;
  start: number;
  end: number;
}

/**
 * Split the live DOM selection into one offset range per `[data-hl-block]` it
 * touches. Returns an empty array when the selection holds no visible text.
 */
export function selectionToParts(
  range: Range,
  container: HTMLElement,
): PendingPart[] {
  const parts: PendingPart[] = [];
  const blocks = Array.from(
    container.querySelectorAll<HTMLElement>("[data-hl-block]"),
  );
  for (const el of blocks) {
    if (!range.intersectsNode(el)) continue;
    const clipped = range.cloneRange();
    // Clamp the ends that fall outside this block to the block's own bounds.
    if (!el.contains(clipped.startContainer)) clipped.setStart(el, 0);
    if (!el.contains(clipped.endContainer)) {
      clipped.setEnd(el, el.childNodes.length);
    }
    const text = clipped.toString();
    if (!text.trim()) continue;
    const pre = document.createRange();
    pre.selectNodeContents(el);
    pre.setEnd(clipped.startContainer, clipped.startOffset);
    // Drop whitespace the drag swept up at the block edges so the colour stops
    // at the words rather than running to the margin.
    const lead = text.length - text.trimStart().length;
    const trail = text.length - text.trimEnd().length;
    const start = pre.toString().length + lead;
    const end = pre.toString().length + text.length - trail;
    if (end > start) parts.push({ blockId: el.dataset.hlBlock!, start, end });
  }
  return parts;
}

/**
 * What the toolbar and the remove popover need — the part of the api that
 * `usePassageHighlights` and `useRangeHighlights` have in common.
 */
export interface HighlightControlsApi {
  addHighlight: (color: HighlightColor, note?: string) => void;
  clearHighlight: (id: string) => void;
  menu: { x: number; y: number } | null;
  clicked: { highlight: { id: string; note?: string }; x: number; y: number } | null;
  closeClicked: () => void;
  noteMode: boolean;
  setNoteMode: (v: boolean) => void;
  noteInput: string;
  setNoteInput: (v: string) => void;
}

interface PassageHighlightsApi {
  highlights: PassageHighlight[];
  /** Attach to the scrolling passage pane (the element `paneRef` points at). */
  onMouseUp: (e: React.MouseEvent) => void;
  addHighlight: (color: HighlightColor, note?: string) => void;
  clearHighlight: (id: string) => void;
  /** Drop every highlight and close the popovers — e.g. on drill change. */
  reset: () => void;
  renderBlock: (text: string, blockId: string) => React.ReactNode;
  menu: { x: number; y: number } | null;
  clicked: { highlight: PassageHighlight; x: number; y: number } | null;
  closeClicked: () => void;
  noteMode: boolean;
  setNoteMode: (v: boolean) => void;
  noteInput: string;
  setNoteInput: (v: string) => void;
}

export function usePassageHighlights(
  paneRef: RefObject<HTMLElement | null>,
  opts?: { boldClassName?: string },
): PassageHighlightsApi {
  const boldClassName = opts?.boldClassName ?? "font-bold text-black";
  const [highlights, setHighlights] = useState<PassageHighlight[]>([]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [clicked, setClicked] = useState<{
    highlight: PassageHighlight;
    x: number;
    y: number;
  } | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const pendingRef = useRef<PendingPart[]>([]);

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

  const onMouseUp = useCallback(
    (e: React.MouseEvent) => {
      // The toolbar suppresses mousedown to keep the selection alive, so its own
      // mouseup bubbles here — ignore it rather than recomputing the menu.
      if ((e.target as HTMLElement).closest?.("[data-hl-ui]")) return;
      const pane = paneRef.current;
      const selection = window.getSelection();
      if (!pane || !selection || selection.isCollapsed || !selection.rangeCount) {
        pendingRef.current = [];
        setMenu(null);
        return;
      }
      const range = selection.getRangeAt(0);
      const parts = selectionToParts(range, pane);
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

  const addHighlight = useCallback(
    (color: HighlightColor, note?: string) => {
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
    },
    [],
  );

  const clearHighlight = useCallback((id: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== id));
  }, []);

  const reset = useCallback(() => {
    pendingRef.current = [];
    setHighlights([]);
    setMenu(null);
    setClicked(null);
    setNoteMode(false);
    setNoteInput("");
  }, []);

  const closeClicked = useCallback(() => setClicked(null), []);

  const byBlock = useMemo(() => {
    const map = new Map<string, PassageHighlight[]>();
    for (const h of highlights) {
      const list = map.get(h.blockId);
      if (list) list.push(h);
      else map.set(h.blockId, [h]);
    }
    return map;
  }, [highlights]);

  const renderBlock = useCallback(
    (text: string, blockId: string): React.ReactNode => {
      const { display, bold, italic } = stripMarkers(text);
      const inRange = (ranges: Array<[number, number]>, i: number) =>
        ranges.some(([s, e]) => i >= s && i < e);
      // Split a run at every bold/italic boundary so emphasis nests correctly.
      const renderSlice = (from: number, to: number): React.ReactNode => {
        if (to <= from) return null;
        const pts = new Set<number>([from, to]);
        for (const [s, e] of [...bold, ...italic]) {
          if (s > from && s < to) pts.add(s);
          if (e > from && e < to) pts.add(e);
        }
        const bounds = [...pts].sort((a, b) => a - b);
        const parts: React.ReactNode[] = [];
        for (let i = 0; i < bounds.length - 1; i++) {
          const a = bounds[i];
          const b = bounds[i + 1];
          let node: React.ReactNode = display.slice(a, b);
          if (inRange(italic, a)) node = <em>{node}</em>;
          if (inRange(bold, a)) {
            node = <strong className={boldClassName}>{node}</strong>;
          }
          parts.push(<React.Fragment key={`slice-${a}`}>{node}</React.Fragment>);
        }
        return parts;
      };

      const blockHighlights = byBlock.get(blockId);
      if (!blockHighlights || blockHighlights.length === 0) {
        return <>{renderSlice(0, display.length)}</>;
      }

      // Per-character owner map — a later highlight simply recolours the
      // characters it covers instead of being dropped for overlapping.
      const owner: Array<PassageHighlight | null> = new Array(display.length).fill(
        null,
      );
      for (const h of blockHighlights) {
        const from = Math.max(0, h.start);
        const to = Math.min(display.length, h.end);
        for (let i = from; i < to; i++) owner[i] = h;
      }

      interface Run {
        start: number;
        end: number;
        highlight: PassageHighlight | null;
      }
      const runs: Run[] = [];
      for (let i = 0; i < display.length; i++) {
        const last = runs[runs.length - 1];
        if (last && last.highlight === owner[i]) last.end = i + 1;
        else runs.push({ start: i, end: i + 1, highlight: owner[i] });
      }

      // The note icon goes on the final run of each highlight only.
      const lastRunOf = new Map<string, number>();
      runs.forEach((run, idx) => {
        if (run.highlight) lastRunOf.set(run.highlight.id, idx);
      });

      return (
        <>
          {runs.map((run, idx) => {
            if (!run.highlight) {
              return (
                <React.Fragment key={`run-${run.start}`}>
                  {renderSlice(run.start, run.end)}
                </React.Fragment>
              );
            }
            const hl = run.highlight;
            return (
              <span
                key={`run-${run.start}`}
                className={COLOR_CLASS[hl.color]}
                onClick={(e) => {
                  e.stopPropagation();
                  const coords = toPaneCoords(
                    e.currentTarget.getBoundingClientRect(),
                    100,
                    8,
                  );
                  if (!coords) return;
                  setMenu(null);
                  setClicked({ highlight: hl, ...coords });
                }}
              >
                {renderSlice(run.start, run.end)}
                {hl.note && lastRunOf.get(hl.id) === idx && (
                  <span className="ml-0.5 inline-flex items-center">
                    <StickyNote className="w-3 h-3 text-slate-600" />
                  </span>
                )}
              </span>
            );
          })}
        </>
      );
    },
    [byBlock, boldClassName, toPaneCoords],
  );

  return {
    highlights,
    onMouseUp,
    addHighlight,
    clearHighlight,
    reset,
    renderBlock,
    menu,
    clicked,
    closeClicked,
    noteMode,
    setNoteMode,
    noteInput,
    setNoteInput,
  };
}

/**
 * The colour/note toolbar plus the "remove highlight" popover. Both are
 * absolutely positioned inside the passage pane, which must be `relative`.
 */
export function HighlightControls({ api }: { api: HighlightControlsApi }) {
  const {
    menu,
    clicked,
    closeClicked,
    addHighlight,
    clearHighlight,
    noteMode,
    setNoteMode,
    noteInput,
    setNoteInput,
  } = api;

  return (
    <>
      {menu && (
        <div
          data-hl-ui
          className="absolute bg-white border border-slate-200 shadow-lg rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 z-40"
          style={{ top: `${menu.y}px`, left: `${menu.x}px` }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {noteMode ? (
            <>
              <StickyNote className="w-3 h-3 text-slate-500 shrink-0" />
              <input
                autoFocus
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    addHighlight("yellow", noteInput || undefined);
                  }
                  if (e.key === "Escape") {
                    setNoteMode(false);
                    setNoteInput("");
                  }
                }}
                placeholder="Type a note…"
                className="text-[11px] w-40 border border-slate-200 rounded px-1.5 py-0.5 outline-none focus:border-slate-400 bg-white"
              />
              <span className="w-px h-4 bg-slate-200 shrink-0" />
              {(["yellow", "crimson", "teal"] as const).map((c) => (
                <ColorDot
                  key={c}
                  color={c}
                  onClick={() => addHighlight(c, noteInput || undefined)}
                />
              ))}
              <button
                onClick={() => {
                  setNoteMode(false);
                  setNoteInput("");
                }}
                className="ml-0.5 text-slate-400 hover:text-slate-700 transition-colors"
                title="Cancel"
              >
                <X className="w-3 h-3" />
              </button>
            </>
          ) : (
            <>
              {(["yellow", "crimson", "teal"] as const).map((c) => (
                <ColorDot key={c} color={c} onClick={() => addHighlight(c)} />
              ))}
              <span className="w-px h-4 bg-slate-200" />
              <button
                onClick={() => setNoteMode(true)}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 hover:text-slate-900 transition-colors"
              >
                <StickyNote className="w-3 h-3" />
                Note
              </button>
            </>
          )}
        </div>
      )}

      {clicked && (
        <div
          data-hl-ui
          className="absolute bg-white border border-slate-200 shadow-lg rounded-lg z-40 min-w-[160px] max-w-[240px]"
          style={{ top: `${clicked.y}px`, left: `${clicked.x}px` }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {clicked.highlight.note && (
            <div className="px-3 pt-2.5 pb-2 border-b border-slate-100">
              <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wider mb-1">
                Note
              </p>
              <p className="text-xs text-slate-800 leading-snug">
                {clicked.highlight.note}
              </p>
            </div>
          )}
          <div className="flex items-center gap-1 px-2 py-1.5">
            <button
              onClick={() => {
                clearHighlight(clicked.highlight.id);
                closeClicked();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 rounded-md px-2 py-1 transition-colors"
            >
              <Trash className="w-3 h-3" />
              Remove
            </button>
            <span className="w-px h-4 bg-slate-200 shrink-0" />
            <button
              onClick={closeClicked}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-md transition-colors"
              title="Close"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

const DOT_CLASS: Record<HighlightColor, string> = {
  yellow: "bg-amber-400 border-amber-500",
  crimson: "bg-rose-400 border-rose-500",
  teal: "bg-emerald-400 border-emerald-500",
};
const DOT_TITLE: Record<HighlightColor, string> = {
  yellow: "Yellow highlight",
  crimson: "Red highlight",
  teal: "Teal highlight",
};

function ColorDot({
  color,
  onClick,
}: {
  color: HighlightColor;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-4 h-4 rounded-full border hover:scale-125 transition-transform shrink-0 ${DOT_CLASS[color]}`}
      title={DOT_TITLE[color]}
    />
  );
}
