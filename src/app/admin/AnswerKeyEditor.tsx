"use client";

import React, { useState, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";
import type { QuestionRow } from "@/app/api/admin/cambridge-answers/route";

interface Props {
  catalogSummary: { bookId: string; testNumber: number }[];
}

export default function AnswerKeyEditor({ catalogSummary }: Props) {
  const books = [...new Set(catalogSummary.map((t) => t.bookId))].sort();

  const [bookId, setBookId] = useState(books[0] ?? "");
  const [testNumber, setTestNumber] = useState<number>(1);
  const [module, setModule] = useState<"listening" | "reading">("listening");
  const [missingOnly, setMissingOnly] = useState(false);

  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // local edits: qNum → draft value
  const [edits, setEdits] = useState<Record<number, string>>({});
  // saving state
  const [saving, setSaving] = useState<Record<number, boolean>>({});
  const [saved, setSaved] = useState<Record<number, boolean>>({});

  const testsForBook = catalogSummary
    .filter((t) => t.bookId === bookId)
    .map((t) => t.testNumber)
    .sort((a, b) => a - b);

  // reset test number when book changes
  useEffect(() => {
    setTestNumber(testsForBook[0] ?? 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  const fetchQuestions = useCallback(async () => {
    if (!bookId || !testNumber) return;
    setLoading(true);
    setError(null);
    setEdits({});
    setSaved({});
    try {
      const res = await fetch(
        `/api/admin/cambridge-answers?bookId=${bookId}&testNumber=${testNumber}`,
      );
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json() as { questions: QuestionRow[] };
      setQuestions(data.questions);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [bookId, testNumber]);

  useEffect(() => { void fetchQuestions(); }, [fetchQuestions]);

  const visibleQuestions = questions.filter((q) => {
    if (q.module !== module) return false;
    if (missingOnly) {
      const val = edits[q.number] !== undefined ? edits[q.number] : q.answer;
      return !val || val.trim() === "";
    }
    return true;
  });

  const dirtyNums = Object.entries(edits)
    .filter(([num, val]) => {
      const original = questions.find((q) => q.number === Number(num))?.answer ?? "";
      return val !== original;
    })
    .map(([num]) => Number(num));

  async function saveQuestions(nums: number[]) {
    const updates = nums.map((n) => {
      const q = questions.find((qq) => qq.number === n)!;
      return { module: q.module, questionNumber: n, answer: edits[n] ?? q.answer };
    });
    if (updates.length === 0) return;

    const savingMap: Record<number, boolean> = {};
    nums.forEach((n) => { savingMap[n] = true; });
    setSaving((prev) => ({ ...prev, ...savingMap }));

    try {
      const res = await fetch("/api/admin/cambridge-answers", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId, testNumber, updates }),
      });
      if (!res.ok) throw new Error(await res.text());

      // commit edits into questions state
      setQuestions((prev) =>
        prev.map((q) => {
          if (nums.includes(q.number)) {
            return { ...q, answer: edits[q.number] ?? q.answer };
          }
          return q;
        }),
      );
      setEdits((prev) => {
        const next = { ...prev };
        nums.forEach((n) => delete next[n]);
        return next;
      });
      const savedMap: Record<number, boolean> = {};
      nums.forEach((n) => { savedMap[n] = true; });
      setSaved((prev) => ({ ...prev, ...savedMap }));
      setTimeout(() => {
        setSaved((prev) => {
          const next = { ...prev };
          nums.forEach((n) => delete next[n]);
          return next;
        });
      }, 2000);
    } catch (e) {
      alert(`Save failed: ${(e as Error).message}`);
    } finally {
      const clearMap: Record<number, boolean> = {};
      nums.forEach((n) => { clearMap[n] = false; });
      setSaving((prev) => ({ ...prev, ...clearMap }));
    }
  }

  const answeredCount = questions
    .filter((q) => q.module === module)
    .filter((q) => {
      const val = edits[q.number] !== undefined ? edits[q.number] : q.answer;
      return val && val.trim() !== "";
    }).length;
  const totalForModule = questions.filter((q) => q.module === module).length;

  // group by section for display
  const sections = [...new Set(visibleQuestions.map((q) => q.sectionNumber))].sort((a, b) => a - b);

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h3 className="text-sm font-semibold">Answer Key Editor</h3>
        {totalForModule > 0 && (
          <span className={cn(
            "text-xs font-mono px-2 py-0.5 rounded-full border",
            answeredCount === totalForModule
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-amber-200 bg-amber-50 text-amber-700",
          )}>
            {answeredCount}/{totalForModule} answered
          </span>
        )}
      </div>

      {/* Selectors */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={bookId}
          onChange={(e) => setBookId(e.target.value)}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-ring"
        >
          {books.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        <select
          value={testNumber}
          onChange={(e) => setTestNumber(Number(e.target.value))}
          className="h-8 rounded-md border border-input bg-background px-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-ring"
        >
          {testsForBook.map((n) => (
            <option key={n} value={n}>Test {n}</option>
          ))}
        </select>

        {/* Module toggle */}
        <div className="flex items-stretch h-8 rounded-md border border-input overflow-hidden bg-muted">
          {(["listening", "reading"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setModule(m)}
              className={cn(
                "px-3 text-xs font-semibold capitalize transition-colors",
                module === m
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Missing only toggle */}
        <label className="flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={missingOnly}
            onChange={(e) => setMissingOnly(e.target.checked)}
            className="rounded border-input"
          />
          <span className="text-xs text-muted-foreground">Missing only</span>
        </label>

        {dirtyNums.length > 0 && (
          <button
            onClick={() => saveQuestions(dirtyNums)}
            className="ml-auto h-8 px-3 rounded-md bg-foreground text-background text-xs font-semibold hover:opacity-80 transition-opacity"
          >
            Save {dirtyNums.length} change{dirtyNums.length > 1 ? "s" : ""}
          </button>
        )}
      </div>

      {/* Body */}
      {loading && (
        <p className="text-xs text-muted-foreground py-4 text-center">Loading…</p>
      )}
      {error && (
        <p className="text-xs text-rose-600 py-2">{error}</p>
      )}

      {!loading && !error && sections.length === 0 && (
        <p className="text-xs text-muted-foreground py-4 text-center">
          {missingOnly ? "No missing answers — all filled in." : "No questions found."}
        </p>
      )}

      {!loading && !error && sections.length > 0 && (
        <div className="space-y-4">
          {sections.map((sec) => {
            const secQs = visibleQuestions.filter((q) => q.sectionNumber === sec);
            const label = module === "listening" ? `Section ${sec}` : `Passage ${sec}`;
            return (
              <div key={sec} className="space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground px-1">
                  {label}
                </p>
                <div className="rounded-lg border border-border overflow-hidden">
                  {secQs.map((q, idx) => {
                    const currentVal = edits[q.number] !== undefined ? edits[q.number] : q.answer;
                    const isDirty = edits[q.number] !== undefined && edits[q.number] !== q.answer;
                    const isEmpty = !currentVal || currentVal.trim() === "";
                    const isSaving = !!saving[q.number];
                    const isSaved = !!saved[q.number];

                    return (
                      <div
                        key={q.number}
                        className={cn(
                          "flex items-center gap-2 px-3 py-2 text-xs",
                          idx > 0 && "border-t border-border",
                          isDirty && "bg-amber-50/60",
                        )}
                      >
                        {/* Q number */}
                        <span className={cn(
                          "w-6 shrink-0 font-mono font-semibold tabular-nums",
                          isEmpty ? "text-rose-500" : "text-muted-foreground",
                        )}>
                          {q.number}
                        </span>

                        {/* Prompt */}
                        <span className="flex-1 min-w-0 truncate text-foreground/70" title={q.prompt}>
                          {q.prompt || <span className="italic text-muted-foreground">no prompt</span>}
                        </span>

                        {/* Answer input */}
                        <input
                          type="text"
                          value={currentVal}
                          onChange={(e) => setEdits((prev) => ({ ...prev, [q.number]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void saveQuestions([q.number]);
                          }}
                          placeholder="—"
                          className={cn(
                            "w-36 shrink-0 h-7 rounded-md border px-2 font-mono text-xs focus:outline-none focus:ring-1 focus:ring-ring bg-background",
                            isEmpty ? "border-rose-300" : isDirty ? "border-amber-400" : "border-input",
                          )}
                        />

                        {/* Clear */}
                        <button
                          onClick={() => setEdits((prev) => ({ ...prev, [q.number]: "" }))}
                          disabled={isEmpty}
                          className="w-6 h-6 rounded flex items-center justify-center text-muted-foreground hover:text-rose-500 hover:bg-rose-50 transition-colors disabled:opacity-20 disabled:cursor-not-allowed shrink-0"
                          title="Clear answer"
                        >
                          ×
                        </button>

                        {/* Save row */}
                        <button
                          onClick={() => void saveQuestions([q.number])}
                          disabled={!isDirty || isSaving}
                          className={cn(
                            "w-12 h-6 rounded text-[10px] font-semibold shrink-0 transition-colors",
                            isSaved
                              ? "bg-emerald-100 text-emerald-700 border border-emerald-200"
                              : isDirty
                              ? "bg-foreground text-background hover:opacity-80"
                              : "bg-muted text-muted-foreground cursor-not-allowed",
                          )}
                        >
                          {isSaving ? "…" : isSaved ? "Saved" : "Save"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
