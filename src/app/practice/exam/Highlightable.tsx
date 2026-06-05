"use client";

/**
 * Bluebook-style highlight + annotate surface. Renders a block of text and lets
 * the user select a range to highlight (yellow) and optionally attach a note.
 * Highlights are stored as character offsets into the raw text so they survive
 * re-renders. Overlapping selections merge into one highlight.
 */

import { useRef, useState } from "react";
import { Highlighter, NotePencil, Trash, X, Check } from "@phosphor-icons/react";

export interface Highlight {
  id: string;
  start: number;
  end: number;
  note?: string;
}

function mergeHighlight(list: Highlight[], add: { start: number; end: number }): Highlight[] {
  let { start, end } = add;
  let note: string | undefined;
  const keep: Highlight[] = [];
  for (const h of list) {
    if (h.end < start || h.start > end) keep.push(h);
    else {
      start = Math.min(start, h.start);
      end = Math.max(end, h.end);
      if (h.note && !note) note = h.note;
    }
  }
  keep.push({ id: `h${start}_${end}`, start, end, note });
  return keep.sort((a, b) => a.start - b.start);
}

function buildSegments(text: string, highlights: Highlight[]) {
  const sorted = [...highlights].sort((a, b) => a.start - b.start);
  const segs: { text: string; start: number; hl?: Highlight }[] = [];
  let cursor = 0;
  for (const h of sorted) {
    const s = Math.max(h.start, cursor);
    if (s > cursor) segs.push({ text: text.slice(cursor, s), start: cursor });
    if (h.end > s) segs.push({ text: text.slice(s, h.end), start: s, hl: h });
    cursor = Math.max(cursor, h.end);
  }
  if (cursor < text.length) segs.push({ text: text.slice(cursor), start: cursor });
  return segs;
}

export default function Highlightable({
  text,
  highlights,
  onChange,
  className = "",
}: {
  text: string;
  highlights: Highlight[];
  onChange: (next: Highlight[]) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [popup, setPopup] = useState<{ x: number; y: number; start: number; end: number } | null>(null);
  const [noteFor, setNoteFor] = useState<Highlight | null>(null);
  const [draft, setDraft] = useState("");

  function resolveOffset(node: Node | null, offset: number): number | null {
    let el: HTMLElement | null =
      node && node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as HTMLElement | null);
    while (el && el !== ref.current && el.dataset?.start == null) el = el.parentElement;
    if (!el || el.dataset?.start == null) return null;
    return Number(el.dataset.start) + offset;
  }

  function handleMouseUp() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0 || !ref.current) return;
    const a = resolveOffset(sel.anchorNode, sel.anchorOffset);
    const b = resolveOffset(sel.focusNode, sel.focusOffset);
    if (a == null || b == null) return;
    const start = Math.min(a, b);
    const end = Math.max(a, b);
    if (end - start < 1) return;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    const cont = ref.current.getBoundingClientRect();
    setPopup({ x: rect.left - cont.left + rect.width / 2, y: rect.top - cont.top, start, end });
  }

  function applyHighlight() {
    if (!popup) return;
    onChange(mergeHighlight(highlights, { start: popup.start, end: popup.end }));
    window.getSelection()?.removeAllRanges();
    setPopup(null);
  }

  function openNote(hl: Highlight) {
    setNoteFor(hl);
    setDraft(hl.note ?? "");
    setPopup(null);
  }

  function saveNote() {
    if (!noteFor) return;
    onChange(highlights.map((h) => (h.id === noteFor.id ? { ...h, note: draft.trim() || undefined } : h)));
    setNoteFor(null);
  }

  function removeHighlight(id: string) {
    onChange(highlights.filter((h) => h.id !== id));
    setNoteFor(null);
    setPopup(null);
  }

  const segments = buildSegments(text, highlights);

  return (
    <div className="relative">
      <div ref={ref} onMouseUp={handleMouseUp} className={`whitespace-pre-wrap ${className}`}>
        {segments.map((seg, i) =>
          seg.hl ? (
            <mark
              key={i}
              data-start={seg.start}
              onClick={() => openNote(seg.hl!)}
              className={`cursor-pointer rounded-[2px] bg-gold/30 text-ink ${
                seg.hl.note ? "underline decoration-gold decoration-dotted underline-offset-2" : ""
              }`}
              title={seg.hl.note ? seg.hl.note : "Click to add a note"}
            >
              {seg.text}
            </mark>
          ) : (
            <span key={i} data-start={seg.start}>
              {seg.text}
            </span>
          )
        )}
      </div>

      {/* Selection toolbar */}
      {popup && (
        <div
          className="absolute z-50 -translate-x-1/2 -translate-y-[calc(100%+8px)]"
          style={{ left: popup.x, top: popup.y }}
        >
          <div className="flex items-center gap-0.5 rounded-md border border-rule-strong bg-paper p-1 shadow-[0_12px_30px_-10px_rgba(30,27,22,0.4)]">
            <button
              onClick={applyHighlight}
              className="flex items-center gap-1 rounded-[5px] px-2 py-1 text-[11px] font-medium text-ink hover:bg-gold/10"
            >
              <Highlighter size={13} weight="duotone" className="text-gold" /> Highlight
            </button>
            <button
              onClick={() => {
                const next = mergeHighlight(highlights, { start: popup.start, end: popup.end });
                onChange(next);
                const created = next.find((h) => h.start <= popup.start && h.end >= popup.end);
                window.getSelection()?.removeAllRanges();
                if (created) openNote(created);
                else setPopup(null);
              }}
              className="flex items-center gap-1 rounded-[5px] px-2 py-1 text-[11px] font-medium text-ink hover:bg-paper-2"
            >
              <NotePencil size={13} weight="duotone" className="text-navy" /> Note
            </button>
            <button onClick={() => setPopup(null)} className="rounded-[5px] p-1 text-ink-faint hover:bg-paper-2">
              <X size={12} weight="bold" />
            </button>
          </div>
        </div>
      )}

      {/* Note editor */}
      {noteFor && (
        <>
          <div className="fixed inset-0 z-[55]" onClick={() => setNoteFor(null)} />
          <div className="fixed left-1/2 top-1/2 z-[56] w-[min(360px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-rule-strong bg-paper p-4 shadow-[0_24px_70px_-15px_rgba(30,27,22,0.45)]">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-display text-[15px] text-ink">
                <NotePencil size={14} weight="duotone" className="text-navy" /> Note
              </span>
              <button
                onClick={() => removeHighlight(noteFor.id)}
                className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium text-claret hover:bg-claret/10"
              >
                <Trash size={12} weight="bold" /> Remove
              </button>
            </div>
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Add a note to this highlight…"
              className="h-24 w-full resize-none rounded-md border border-rule-strong bg-paper-2/40 px-3 py-2 font-reading text-[14px] leading-relaxed text-ink outline-none focus:border-navy/40"
            />
            <div className="mt-3 flex justify-end gap-2">
              <button
                onClick={() => setNoteFor(null)}
                className="h-8 rounded-md border border-rule-strong px-3 text-[12px] font-medium text-ink hover:bg-paper-2"
              >
                Cancel
              </button>
              <button
                onClick={saveNote}
                className="flex h-8 items-center gap-1 rounded-md bg-navy px-3 text-[12px] font-medium text-paper hover:bg-navy-hover"
              >
                <Check size={12} weight="bold" /> Save
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
