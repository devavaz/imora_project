"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

import { ProExamGate } from "@/components/ProExamGate";
import { Button } from "@/components/ui/button";
import { LoadingPane } from "@/components/ui/spinner";
import type { CambridgeTest } from "@/data/cambridge/types";

type State =
  | { kind: "loading" }
  | { kind: "ready"; test: CambridgeTest }
  | { kind: "locked" }
  | { kind: "error" };

/**
 * The test body for an exam page that is statically generated per book/test.
 *
 * A static page is the same bytes for every visitor, so it can only carry a
 * **free** pack's content (`initialTest`). A paid pack's page ships with
 * `initialTest = null` and this fetches the body from `/api/exams/content`,
 * which runs the same server-side `canAccessTestPack` gate the page used to run
 * on every request. Mount it inside `ProExamGate`: that only renders children
 * once the client believes the reader may open the pack, so a free account on
 * a paid pack sees the paywall without a request; the server has the final say
 * either way, and a 403 lands on the same paywall.
 *
 * The wait uses the gate's own "Checking your access…" pane, so a Pro reader
 * sees one continuous loading state rather than two different ones.
 */
export function GatedExamContent({
  bookId,
  testNumber,
  initialTest,
  skillLabel,
  children,
}: {
  bookId: string;
  testNumber: number;
  initialTest: CambridgeTest | null;
  skillLabel: string;
  children: (test: CambridgeTest) => ReactNode;
}) {
  const [state, setState] = useState<State>(() =>
    initialTest ? { kind: "ready", test: initialTest } : { kind: "loading" },
  );

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setState({ kind: "loading" });
      try {
        const qs = new URLSearchParams({ book: bookId, test: String(testNumber) });
        const res = await fetch(`/api/exams/content?${qs}`, {
          credentials: "same-origin",
          cache: "no-store",
          signal,
        });
        if (res.status === 401 || res.status === 403) {
          setState({ kind: "locked" });
          return;
        }
        if (!res.ok) throw new Error(`exam content ${res.status}`);
        const json = (await res.json()) as { test?: CambridgeTest };
        if (!json.test) throw new Error("exam content: empty body");
        setState({ kind: "ready", test: json.test });
      } catch (err) {
        if (signal?.aborted) return;
        console.error("[exam] content load failed", err);
        setState({ kind: "error" });
      }
    },
    [bookId, testNumber],
  );

  useEffect(() => {
    if (initialTest) return;
    const ctrl = new AbortController();
    void load(ctrl.signal);
    return () => ctrl.abort();
  }, [initialTest, load]);

  if (state.kind === "ready") return <>{children(state.test)}</>;

  if (state.kind === "locked") {
    return (
      <ProExamGate isFreeContent={false} allowed={false} skillLabel={skillLabel}>
        {null}
      </ProExamGate>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="pane-full flex min-h-screen w-full flex-col items-center justify-center gap-3 bg-background p-6">
        <p className="text-sm text-muted-foreground">We couldn&rsquo;t load this test.</p>
        <Button variant="outline" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="pane-full min-h-screen w-full bg-background">
      <LoadingPane className="min-h-screen" message="Checking your access…" />
    </div>
  );
}
