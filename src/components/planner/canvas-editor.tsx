"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Excalidraw, MainMenu, getSceneVersion } from "@excalidraw/excalidraw";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";
import { CloudCheck, CloudArrowUp, WarningCircle } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

import "@excalidraw/excalidraw/index.css";

/**
 * Autosave settle time. onChange fires on every pointer move while drawing, and
 * every save rewrites the whole scene row — so the window is set by write cost,
 * not by risk: the unmount flush below already covers leaving the tab, leaving
 * only a browser kill mid-draw to lose the last few seconds.
 */
const SAVE_DEBOUNCE_MS = 4000;

type SaveState = "idle" | "saving" | "saved" | "error";

type LoadedScene = {
  elements: OrderedExcalidrawElement[];
  viewBackgroundColor: string;
} | null;

async function fetchScene(): Promise<LoadedScene> {
  const res = await fetch("/api/planner/canvas");
  if (!res.ok) throw new Error("Could not load canvas");
  const data = (await res.json()) as {
    scene?: { elements?: OrderedExcalidrawElement[]; appState?: { viewBackgroundColor?: string } } | null;
  };
  if (!data.scene) return null;
  return {
    elements: data.scene.elements ?? [],
    viewBackgroundColor: data.scene.appState?.viewBackgroundColor ?? "#ffffff",
  };
}

export default function CanvasEditor() {
  const [saveState, setSaveState] = useState<SaveState>("idle");

  const { data: scene, isLoading, isError } = useQuery({
    queryKey: ["planner-canvas"],
    queryFn: fetchScene,
    // The canvas is authoritative once mounted — a refetch would fight the editor.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  // Last version we persisted. Seeded from the loaded scene so mounting an
  // untouched canvas doesn't immediately write it straight back.
  const savedVersionRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<{ elements: readonly OrderedExcalidrawElement[]; background: string } | null>(null);

  const save = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    const version = getSceneVersion(pending.elements);
    setSaveState("saving");
    try {
      const res = await fetch("/api/planner/canvas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Deleted elements are kept in memory for undo; persisting them would
          // grow the row forever.
          elements: pending.elements.filter((el) => !el.isDeleted),
          appState: { viewBackgroundColor: pending.background },
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      savedVersionRef.current = version;
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }, []);

  const handleChange = useCallback(
    (elements: readonly OrderedExcalidrawElement[], appState: AppState) => {
      // getSceneVersion ignores selection/cursor churn, so panning or clicking
      // around never queues a write.
      if (getSceneVersion(elements) === savedVersionRef.current) return;
      pendingRef.current = { elements, background: appState.viewBackgroundColor };
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(save, SAVE_DEBOUNCE_MS);
    },
    [save],
  );

  // Flush on unmount — switching back to the Week tab must not drop the last edit.
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      void save();
    };
  }, [save]);

  const initialData = useMemo(() => {
    if (!scene) return { appState: { viewBackgroundColor: "#ffffff" } };
    savedVersionRef.current = getSceneVersion(scene.elements);
    return {
      elements: scene.elements,
      appState: { viewBackgroundColor: scene.viewBackgroundColor },
      scrollToContent: true,
    };
  }, [scene]);

  if (isLoading) {
    return (
      <div className="flex h-[70vh] min-h-[380px] items-center justify-center bg-card md:h-[calc(100vh-166px)]">
        <span className="text-sm text-muted-foreground">Loading your canvas…</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex h-[70vh] min-h-[380px] flex-col items-center justify-center gap-2 bg-card md:h-[calc(100vh-166px)]">
        <WarningCircle size={22} className="text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Could not load your canvas. Refresh to try again.</span>
      </div>
    );
  }

  return (
    <div className="relative animate-[fadeIn_0.2s_ease-out]">
      {/*
        Deliberately borderless and edge-to-edge: the canvas IS this tab, and a
        card frame only steals drawing space. The negative margins cancel
        PageShell's gutters (px-4/md:px-8 and pb-28/md:pb-24) the same way the
        exam layout escapes the sidebar gutter. The bottom one is md-only —
        pb-28 exists to clear the mobile nav bar, so on phones it has to stay,
        and the height falls back to a plain 70vh rather than a viewport-filling
        calc that would slide under that nav.

        Excalidraw fills its parent, so the height must be explicit. The offsets
        are measured against the navbar + page top padding + planner header +
        tab bar; re-measure if any of those change.
        `excalidraw-host` scopes the CSS overrides in globals.css.
      */}
      <div className="excalidraw-host -mx-4 h-[70vh] min-h-[380px] overflow-hidden bg-card md:-mx-8 md:-mb-24 md:h-[calc(100vh-166px)]">
        <Excalidraw
          initialData={initialData}
          onChange={handleChange}
          langCode="en"
          // The product has no dark mode; the editor must not offer its own.
          theme="light"
          name="Study canvas"
          UIOptions={{
            canvasActions: {
              changeViewBackgroundColor: true,
              clearCanvas: true,
              saveAsImage: true,
              // Reading/writing .excalidraw files is meaningless here — the
              // scene lives on the account, not on disk.
              loadScene: false,
              saveToActiveFile: false,
              export: false,
              toggleTheme: false,
            },
            // Excalidraw inlines images as base64 into the scene, which would
            // blow past the row size cap fast. Revisit once uploads go to R2.
            tools: { image: false },
          }}
        >
          <MainMenu>
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.DefaultItems.ChangeCanvasBackground />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.DefaultItems.Help />
          </MainMenu>
        </Excalidraw>
      </div>

      {/* Floated over the canvas so the status costs no vertical space. The
          top-right corner is free now that the library trigger is hidden. */}
      <div className="pointer-events-none absolute right-4 top-3 z-20 md:right-8">
        <SaveIndicator state={saveState} />
      </div>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "idle") return null;
  const map = {
    saving: { Icon: CloudArrowUp, label: "Saving…", tone: "text-muted-foreground" },
    saved: { Icon: CloudCheck, label: "Saved", tone: "text-muted-foreground" },
    error: { Icon: WarningCircle, label: "Not saved", tone: "text-red-600" },
  } as const;
  const { Icon, label, tone } = map[state];
  return (
    <span className={cn(
      "flex shrink-0 items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[13px] font-medium shadow-sm ring-1 ring-black/[0.05] backdrop-blur-sm",
      tone,
    )}>
      <Icon size={15} /> {label}
    </span>
  );
}
