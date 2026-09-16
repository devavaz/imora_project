"use client";

import React, { useState } from "react";
import {
  Minus,
  Plus,
} from "@phosphor-icons/react";
import { AdminImageSlot } from "@/components/AdminImageSlot";

/** Map/diagram zoom: 75%–140% of base size (step 10%). Caps keep it readable without dominating the shell. */
const MAP_ZOOM_MIN = 0.75;
const MAP_ZOOM_MAX = 1.4;
const MAP_ZOOM_STEP = 0.1;
const MAP_ZOOM_DEFAULT = 1;

export function MapLabelingBlock({ url, label = "Map / Plan", emptyText = "[Map image not available — refer to the audio]", slotId }: { url?: string; label?: string; emptyText?: string; slotId?: string }) {
  const [errored, setErrored] = useState(false);
  const [zoom, setZoom] = useState(MAP_ZOOM_DEFAULT);
  const isEmpty = !url || errored;
  // Only wrap with admin upload when we have a real slot (drills used to pass "").
  // Empty drop-zones always show Upload so admins don't have to hunt for hover controls.
  const wrap = (node: React.ReactNode) =>
    slotId ? (
      <AdminImageSlot
        slotId={slotId}
        alwaysShowControls={isEmpty}
        allowDelete={!isEmpty}
      >
        {node}
      </AdminImageSlot>
    ) : (
      <>{node}</>
    );

  if (isEmpty) {
    const emptyLabel =
      slotId && emptyText.includes("refer to the audio")
        ? "[Map image not available — upload or refer to the audio]"
        : emptyText;
    return wrap(
      <div className="rounded-xl border border-dashed border-border bg-secondary/20 px-4 py-10 text-center text-[11px] text-muted-foreground min-h-[120px] flex items-center justify-center">
        {emptyLabel}
      </div>,
    );
  }

  const canZoomOut = zoom > MAP_ZOOM_MIN + 0.001;
  const canZoomIn = zoom < MAP_ZOOM_MAX - 0.001;
  const zoomOut = () =>
    setZoom((z) => Math.max(MAP_ZOOM_MIN, Math.round((z - MAP_ZOOM_STEP) * 100) / 100));
  const zoomIn = () =>
    setZoom((z) => Math.min(MAP_ZOOM_MAX, Math.round((z + MAP_ZOOM_STEP) * 100) / 100));

  // Base size * zoom; hard caps so + never fills the whole viewport
  const maxH = `min(${Math.round(62 * zoom)}vh, ${Math.round(640 * zoom)}px)`;
  const maxW = `${Math.round(100 * zoom)}%`;

  return wrap(
    <figure className="rounded-xl border border-border bg-card/40 w-full max-w-full mx-auto">
      <figcaption className="flex items-center justify-between gap-2 px-3 py-2 bg-secondary/30 border-b border-border">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground font-mono">
          {label}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={zoomOut}
            disabled={!canZoomOut}
            title="Smaller"
            aria-label="Make image smaller"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-secondary/60 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[2.5rem] text-center text-[10px] font-mono text-muted-foreground tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={zoomIn}
            disabled={!canZoomIn}
            title="Larger"
            aria-label="Make image larger"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-secondary/60 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </figcaption>
      {/* Scroll, don't clip — reading diagrams often have fine labels at the edges */}
      <div className="overflow-auto bg-white p-3 flex items-start justify-center min-h-[200px] max-h-[min(70vh,720px)]">
        {/* eslint-disable-next-line @next/next/no-img-element -- external diagram URLs (Wikimedia/R2); intrinsic sizing avoids Next/Image aspect-box cropping */}
        <img
          src={url}
          alt="Diagram for labelling"
          onError={() => setErrored(true)}
          style={{
            maxHeight: maxH,
            maxWidth: maxW,
            width: "auto",
            height: "auto",
          }}
          className="block bg-transparent mx-auto select-none"
          draggable={false}
        />
      </div>
    </figure>,
  );
}
