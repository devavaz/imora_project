"use client";

/**
 * The React half of lesson-prose highlighting: selection, the popovers, and the
 * repaint. The DOM machinery — and the reasoning behind painting a compiled MDX
 * body rather than rendering coloured runs the way the exam does — is
 * `prose-marks.ts`.
 *
 * The popovers render through a portal in viewport coordinates. The reading
 * pane is `zoom`ed by the text-size control, and a popover positioned inside
 * that subtree would be scaled with the prose.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NotePencil, TrashSimple, X } from "@phosphor-icons/react";
import {
  COLOR_CLASS,
  selectionToParts,
  type HighlightColor,
  type PendingPart,
} from "@/components/exam/passage-highlights";
import {
  MARK_ATTR,
  repaint,
  tagBlocks,
  type ProseHighlight,
} from "@/components/lesson/prose-marks";

export type { ProseHighlight };

const colorClass = (c: HighlightColor) => COLOR_CLASS[c];

export interface ProseHighlightsApi {
  highlights: ProseHighlight[];
  /** Attach both to the prose container the ref points at. */
  onMouseUp: (e: React.MouseEvent) => void;
  onClick: (e: React.MouseEvent) => void;
  addHighlight: (color: HighlightColor, note?: string) => void;
  clearHighlight: (id: string) => void;
  clearAll: () => void;
  menu: { x: number; y: number } | null;
  clicked: { highlight: ProseHighlight; x: number; y: number } | null;
  closeClicked: () => void;
  noteMode: boolean;
  setNoteMode: (v: boolean) => void;
  noteInput: string;
  setNoteInput: (v: string) => void;
}

/**
 * `contentKey` is whatever changes when the prose itself does — the beat count
 * on a course lesson. A repaint is cheap but not free, so it must not be tied
 * to every render of a pane that re-renders on a resize drag.
 */
export function useProseHighlights(
  paneRef: React.RefObject<HTMLElement | null>,
  contentKey?: unknown,
): ProseHighlightsApi {
  const [highlights, setHighlights] = useState<ProseHighlight[]>([]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [clicked, setClicked] = useState<{
    highlight: ProseHighlight;
    x: number;
    y: number;
  } | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const pendingRef = useRef<PendingPart[]>([]);

  useLayoutEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;
    repaint(pane, highlights, colorClass);
  }, [highlights, contentKey, paneRef]);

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
      tagBlocks(pane);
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
      const rect = range.getBoundingClientRect();
      setMenu({ x: rect.left + rect.width / 2, y: rect.top });
    },
    [paneRef],
  );

  const onClick = useCallback(
    (e: React.MouseEvent) => {
      const mark = (e.target as HTMLElement).closest?.(`mark[${MARK_ATTR}]`);
      if (!mark) return;
      const id = mark.getAttribute(MARK_ATTR);
      const hl = highlights.find((h) => h.id === id);
      if (!hl) return;
      e.stopPropagation();
      const rect = mark.getBoundingClientRect();
      setMenu(null);
      setClicked({ highlight: hl, x: rect.left + rect.width / 2, y: rect.bottom });
    },
    [highlights],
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

  const clearAll = useCallback(() => {
    setHighlights([]);
    setMenu(null);
    setClicked(null);
  }, []);

  const closeClicked = useCallback(() => setClicked(null), []);

  // A popover placed in viewport coordinates has to go when the page moves
  // under it. Capture phase, so the reading pane's own scroll counts too.
  useEffect(() => {
    if (!menu && !clicked) return;
    const close = () => {
      setMenu(null);
      setClicked(null);
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menu, clicked]);

  return {
    highlights,
    onMouseUp,
    onClick,
    addHighlight,
    clearHighlight,
    clearAll,
    menu,
    clicked,
    closeClicked,
    noteMode,
    setNoteMode,
    noteInput,
    setNoteInput,
  };
}

const DOT_CLASS: Record<HighlightColor, string> = {
  yellow: "bg-amber-400 border-amber-500",
  crimson: "bg-rose-400 border-rose-500",
  teal: "bg-emerald-400 border-emerald-500",
};
const DOT_TITLE: Record<HighlightColor, string> = {
  yellow: "Sariq belgi",
  crimson: "Qizil belgi",
  teal: "Yashil belgi",
};

/**
 * The colour/note toolbar and the "remove" popover, portalled to the body in
 * viewport coordinates so the pane's `zoom` cannot scale them.
 */
export function ProseHighlightControls({ api }: { api: ProseHighlightsApi }) {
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
  // Both popovers open from a pointer event, so there is nothing to render
  // until one is set — which is also why no mounted guard is needed before
  // reaching for `document.body`.
  if (typeof document === "undefined" || (!menu && !clicked)) return null;

  return createPortal(
    <>
      {menu && (
        <div
          data-hl-ui
          className="fixed z-[70] flex -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 shadow-lg"
          style={{ left: menu.x, top: menu.y - 8 }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {noteMode ? (
            <>
              <NotePencil size={13} className="shrink-0 text-muted" />
              <input
                autoFocus
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addHighlight("yellow", noteInput || undefined);
                  if (e.key === "Escape") {
                    setNoteMode(false);
                    setNoteInput("");
                  }
                }}
                placeholder="Izoh yozing…"
                className="w-40 rounded border border-border bg-background px-1.5 py-0.5 text-[11px] outline-none focus:border-foreground/40"
              />
              <span className="h-4 w-px shrink-0 bg-border" />
              {(["yellow", "crimson", "teal"] as const).map((c) => (
                <ColorDot key={c} color={c} onClick={() => addHighlight(c, noteInput || undefined)} />
              ))}
              <button
                type="button"
                onClick={() => {
                  setNoteMode(false);
                  setNoteInput("");
                }}
                className="ml-0.5 text-muted transition-colors hover:text-foreground"
                title="Bekor qilish"
              >
                <X size={13} />
              </button>
            </>
          ) : (
            <>
              {(["yellow", "crimson", "teal"] as const).map((c) => (
                <ColorDot key={c} color={c} onClick={() => addHighlight(c)} />
              ))}
              <span className="h-4 w-px bg-border" />
              <button
                type="button"
                onClick={() => setNoteMode(true)}
                className="inline-flex items-center gap-1 text-[10px] font-bold text-muted transition-colors hover:text-foreground"
              >
                <NotePencil size={13} />
                Izoh
              </button>
            </>
          )}
        </div>
      )}

      {clicked && (
        <div
          data-hl-ui
          className="fixed z-[70] min-w-[160px] max-w-[240px] -translate-x-1/2 rounded-lg border border-border bg-background shadow-lg"
          style={{ left: clicked.x, top: clicked.y + 6 }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {clicked.highlight.note && (
            <div className="border-b border-border/60 px-3 pb-2 pt-2.5">
              <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-muted">Izoh</p>
              <p className="text-xs leading-snug text-foreground">{clicked.highlight.note}</p>
            </div>
          )}
          <div className="flex items-center gap-1 px-2 py-1.5">
            <button
              type="button"
              onClick={() => {
                clearHighlight(clicked.highlight.id);
                closeClicked();
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-50"
            >
              <TrashSimple size={13} />
              O&apos;chirish
            </button>
            <span className="h-4 w-px shrink-0 bg-border" />
            <button
              type="button"
              onClick={closeClicked}
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface hover:text-foreground"
              title="Yopish"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}
    </>,
    document.body,
  );
}

function ColorDot({ color, onClick }: { color: HighlightColor; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-4 w-4 shrink-0 rounded-full border transition-transform hover:scale-125 ${DOT_CLASS[color]}`}
      title={DOT_TITLE[color]}
    />
  );
}
