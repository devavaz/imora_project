"use client";

// TEMPORARY design harness for drill question rendering. Lives under /pricing so
// AuthGate lets it through without a session. Delete once the design is signed off.

import { useState } from "react";
import {
  type AnswerValue,
} from "@/app/tests/(exam)/reading/reading-questions";
import { CdQuestions } from "@/app/tests/(exam)/cd-questions";
import type { QuestionGroup } from "@/data/cambridge/types";
import fixtures from "./fixtures.json";

const noop = () => {};

function Sample({
  label,
  group,
  review,
}: {
  label: string;
  group: QuestionGroup;
  review: boolean;
}) {
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const correct: Record<number, AnswerValue> = {};
  const seeded: Record<number, AnswerValue> = {};
  if (review) {
    for (let q = group.range[0]; q <= group.range[1]; q++) {
      const key = group.choices?.[0]?.label ?? "answer";
      correct[q] = key;
      // Alternate right/wrong so both review states are visible.
      seeded[q] = q % 2 === 0 ? key : "wrong";
    }
  }
  return (
    <section className="mb-10">
      <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-slate-500">
        {label}
      </p>
      {/* Same width as the drill question column (basis-2/5 of a 1280 viewport) */}
      <div className="border border-slate-200 bg-secondary/15 px-5 py-6">
        <CdQuestions
          group={group}
          answers={review ? seeded : answers}
          onAnswer={(q, v) => setAnswers((p) => ({ ...p, [q]: v }))}
          markedQuestions={{}}
          onToggleMark={noop}
          activeQuestion={group.range[0]}
          setActiveQuestion={noop}
          registerQuestionRef={noop}
          submitted={review}
          correctAnswers={correct}
          module="reading"
        />
      </div>
    </section>
  );
}

export default function DrillPreviewPage() {
  // Dev-only: /pricing/* is public (AuthGate lets it through) and these fixtures
  // are real exam content, so the page renders nothing in production.
  if (process.env.NODE_ENV === "production") return null;
  const review =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).has("review");
  return (
    <main className="min-h-screen bg-white">
      <div className="mx-auto max-w-[512px] px-4 py-10">
        <h1 className="mb-8 text-lg font-bold text-slate-900">
          Drill question rendering — design harness
        </h1>
        {(fixtures as { label: string; group: QuestionGroup }[]).map((f, i) => (
          <Sample key={i} label={f.label} group={f.group} review={review} />
        ))}
      </div>
    </main>
  );
}
