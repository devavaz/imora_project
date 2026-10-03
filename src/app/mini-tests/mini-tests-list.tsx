"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCircle, MagnifyingGlass, Timer } from "@phosphor-icons/react";

import { useCompletedTests } from "@/lib/completed-tests";
import { questionTypeLabel } from "@/lib/exam-report";
import { miniSessionKey, type MiniReadingSummary } from "@/lib/mini-tests/types";

const PAGE = 24;

export function MiniTestsList({ tests }: { tests: MiniReadingSummary[] }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  // Written by the exam shell on submit, under the key the server minted.
  const completed = useCompletedTests();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? tests.filter((t) => t.title.toLowerCase().includes(q)) : tests;
  }, [tests, query]);
  const done = tests.filter((t) => completed.has(miniSessionKey(t.id))).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative flex-1 min-w-[220px] max-w-md">
          <MagnifyingGlass size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Search passages"
            className="w-full rounded-lg border border-border bg-card py-2 pl-9 pr-3 text-sm outline-none focus:border-foreground/30"
          />
        </label>
        <p className="text-[11px] text-muted-foreground/70">
          {filtered.length} reading test{filtered.length === 1 ? "" : "s"}
          {done ? ` · ${done} done` : ""}
        </p>
      </div>

      {filtered.length ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filtered.slice(0, shown).map((t) => (
            <Link
              key={t.id}
              href={`/mini-tests/reading/${t.id}`}
              className="block rounded-lg border bg-card p-4 transition-colors hover:bg-surface/60"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="font-semibold uppercase tracking-wider">Reading</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Timer size={12} /> 20 min · {t.questionCount} Qs
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-foreground">{t.title}</h2>
                {completed.has(miniSessionKey(t.id)) && (
                  <CheckCircle size={15} weight="fill" className="shrink-0 text-emerald-500" />
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {t.types.map((type) => questionTypeLabel(type, "reading")).join(" · ")}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <div className="py-16 text-center">
          <p className="text-sm font-semibold text-foreground">No passage matches “{query}”</p>
        </div>
      )}

      {shown < filtered.length && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE)}
            className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface/60"
          >
            Show more
          </button>
        </div>
      )}
    </div>
  );
}
