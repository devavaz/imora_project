"use client";

import React from "react";
import type { QuestionGroup } from "@/data/cambridge/types";
import type { AnswerValue } from "@/lib/scoring";
import { hasAnswerBlank } from "./blank-resolve";
import { renderContextWithBlanks } from "./blank-inputs";
import {
  parseFlowChartSteps,
  parseForkChart,
  splitMainKey,
  stripEmbeddedOptionList,
} from "./flow-chart-parse";

/**
 * Connector between flow-chart steps. Module scope, not inside FlowChartBlock:
 * a component declared during render is a new type on every render, so React
 * unmounts and remounts the subtree instead of updating it — which would drop
 * focus and caret position in the answer blanks the chart wraps.
 */
function ArrowDown({ label }: { label?: string } = {}) {
  return label ? (
    <div className="flex items-center gap-2 py-2">
      <div className="flex flex-col items-center" aria-hidden>
        <div className="h-3.5 w-px bg-slate-400" />
        <div className="h-0 w-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400" />
      </div>
      <span className="text-[12px] italic leading-snug text-slate-600">{label}</span>
    </div>
  ) : (
    <div className="flex flex-col items-center py-2" aria-hidden>
      <div className="h-3.5 w-px bg-slate-400" />
      <div className="h-0 w-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px] border-t-slate-400" />
    </div>
  );
}

export function FlowChartBlock({
  group,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  registerQuestionRef,
  setActiveQuestion,
}: {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  setActiveQuestion: (qNum: number) => void;
}) {
  if (!group.context) return null;

  const blankOpts = {
    correctAnswers,
    registerQuestionRef,
    setActiveQuestion,
    choices: group.choices,
  };
  const sharedCounter = { value: group.range[0] };

  const renderBlanks = (text: string) =>
    renderContextWithBlanks(
      text,
      group.range,
      answers,
      onAnswer,
      submitted,
      sharedCounter,
      blankOpts,
    );

  // Blanks are rendered as *inline* content (never flex items) so a gap wraps
  // inside the sentence like a word instead of being pushed onto its own line.
  const renderInline = (text: string) => {
    if (/(?:→|->|⇒)/.test(text)) {
      const bits = text
        .split(/\s*(?:→|->|⇒)\s*/)
        .map((b) => b.trim())
        .filter(Boolean);
      if (bits.length >= 2) {
        return (
          <span className="whitespace-pre-line">
            {bits.map((bit, bi) => (
              <React.Fragment key={bi}>
                {renderBlanks(bit)}
                {bi < bits.length - 1 && (
                  <span className="mx-1.5 text-slate-400" aria-hidden>
                    →
                  </span>
                )}
              </React.Fragment>
            ))}
          </span>
        );
      }
    }
    return <span className="whitespace-pre-line">{renderBlanks(text)}</span>;
  };

  /**
   * One box treatment for every node in the chart. A gap no longer switches the
   * border to dashed — the input already reads as the blank, and alternating
   * dashed/solid boxes made printed charts look like two different diagrams.
   */
  const renderBox = (
    text: string,
    options?: {
      isBoldTitle?: boolean;
      align?: "center" | "left";
      className?: string;
    },
  ) => {
    const hasBlank = hasAnswerBlank(text);
    const isEmphasisTitle =
      options?.isBoldTitle ||
      (text.trim() === text.trim().toUpperCase() && text.trim().length > 3 && !hasBlank);

    return (
      <div
        className={`w-full border border-slate-800 bg-white px-4 py-2.5 ${
          hasBlank ? "leading-[2.1]" : "leading-relaxed"
        } ${options?.align === "left" ? "text-left" : "text-center"} ${
          isEmphasisTitle
            ? "text-[16px] font-bold uppercase tracking-[0.12em] text-slate-900"
            : "text-[16px] text-slate-800"
        } ${options?.className ?? ""}`}
      >
        {renderInline(text)}
      </div>
    );
  };

  // Special layout detector for Chemistry Experimental Design Procedure
  const isExperimentalDesignChart =
    group.context.toLowerCase().includes("experimental design procedure") ||
    group.context.toLowerCase().includes("safety assessment form");

  if (isExperimentalDesignChart) {
    return (
      <div className="my-6 overflow-x-auto p-2">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-0">
          {/* Title inside flow chart container if present */}
          {group.context.toLowerCase().includes("experimental design procedure") && (
            <div className="mb-4 text-center font-bold text-base sm:text-lg text-slate-900 dark:text-slate-100 uppercase tracking-wide">
              Experimental Design Procedure For Final Year Projects in Chemistry
            </div>
          )}

          {/* Step 1: Top box */}
          <div className="w-full max-w-[420px]">
            {renderBox("Student submits experiment safety assessment form to laboratory supervisor")}
          </div>

          {/* Downward arrow from Step 1 to Step 2 */}
          <ArrowDown />

          {/* Step 2: Supervisor reviews */}
          <div className="relative w-full max-w-[420px]">
            {renderBox("Laboratory supervisor reviews the application")}
          </div>

          {/* Downward arrow from Step 2 to Step 3, with dotted side arrow pointing to Step 3 */}
          <div className="relative w-full max-w-[420px] flex flex-col items-center">
            <ArrowDown />
            {/* Dotted curve arrow representing "copy to Professor" */}
            <div className="absolute left-[80%] top-[-30px] hidden sm:flex flex-col items-start" aria-hidden>
              <svg className="w-24 h-16 overflow-visible" viewBox="0 0 90 60" fill="none">
                <path
                  d="M -60,-15 C 30,-10 40,30 -5,45"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                  fill="none"
                  className="text-slate-500 dark:text-slate-400"
                />
                <polygon
                  points="-5,45 -14,40 -12,50"
                  fill="currentColor"
                  className="text-slate-500 dark:text-slate-400"
                />
                <text x="35" y="15" fill="currentColor" className="text-[10px] italic font-medium fill-slate-600 dark:fill-slate-400">
                  copy to Professor
                </text>
              </svg>
            </div>
          </div>

          {/* Step 3: 26_____ makes a recommendation to the professor */}
          <div className="w-full max-w-[420px]">
            {renderBox("26_____ makes a recommendation to the professor")}
          </div>

          {/* Downward arrow to Step 4 */}
          <ArrowDown />

          {/* Step 4: Decision Node for Step 27 & Step 28 */}
          <div className="relative w-full max-w-[480px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="w-full">
                {renderBox("27_____ approves experimental design")}
              </div>
              {/* Step 28 Box on the Right with No arrow */}
              <div className="w-full relative">
                <div className="hidden sm:block absolute -left-4 top-1/2 -translate-y-1/2 -translate-x-full text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-1 py-0.5 z-10">
                  No →
                </div>
                {renderBox("28_____ notified of safety concerns")}
              </div>
            </div>

            {/* Loop back arrow from Step 28 up to Step 1 */}
            <div className="hidden sm:block absolute left-[98%] top-1/2 -translate-y-1/2" aria-hidden>
              <svg className="w-20 h-48 overflow-visible" viewBox="0 0 80 180" fill="none">
                <path
                  d="M 0,90 C 70,90 70,-90 -90,-90"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  className="text-slate-600 dark:text-slate-400"
                />
                <polygon
                  points="-90,-90 -82,-95 -82,-85"
                  fill="currentColor"
                  className="text-slate-600 dark:text-slate-400"
                />
              </svg>
            </div>
          </div>

          {/* Yes Arrow down to Step 29 */}
          <div className="relative flex flex-col items-center py-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-1.5 py-0.5">
              Yes
            </span>
            <ArrowDown />
          </div>

          {/* Step 5: Step 29 */}
          <div className="w-full max-w-[420px] relative" id="step-29-box">
            {renderBox("29_____ helps student write up experimental safety procedure guidelines")}
          </div>

          {/* Downward arrow to Step 6 */}
          <ArrowDown />

          {/* Step 6: Step 30 Decision & Loop */}
          <div className="relative w-full max-w-[420px]">
            {renderBox("30_____ approves safety procedure guidelines")}

            {/* No loop arrow back to step 29 */}
            <div className="hidden sm:block absolute left-[102%] top-1/2 -translate-y-1/2" aria-hidden>
              <svg className="w-24 h-24 overflow-visible" viewBox="0 0 90 90" fill="none">
                <path
                  d="M 0,45 C 50,45 50,-45 0,-45"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  className="text-slate-600 dark:text-slate-400"
                />
                <polygon
                  points="0,-45 8,-50 8,-40"
                  fill="currentColor"
                  className="text-slate-600 dark:text-slate-400"
                />
                <text x="55" y="5" fill="currentColor" className="text-xs font-semibold fill-slate-700 dark:fill-slate-300">
                  No
                </text>
              </svg>
            </div>
          </div>

          {/* Yes Arrow down to final box */}
          <div className="relative flex flex-col items-center py-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-1.5 py-0.5">
              Yes
            </span>
            <ArrowDown />
          </div>

          {/* Final Box: Experiment begins */}
          <div className="w-full max-w-[420px]">
            {renderBox("Experiment begins", { isBoldTitle: true })}
          </div>
        </div>
      </div>
    );
  }

  // Special layout: staged marketing flow chart with "Features" / "Marketing
  // Strategy" columns inside each stage card (e.g. Succeed IELTS 9 Test 5
  // Section 4 — Product Life Cycle). Detected narrowly (all three markers must
  // co-occur) so other tests' flow charts are unaffected.
  const isStageMarketingChart =
    /(?:^|\n)\s*Stage\s+\d+\s*:/i.test(group.context) &&
    /\bFeatures\s*:/i.test(group.context) &&
    /\bMarketing Strategy\s*:/i.test(group.context);

  if (isStageMarketingChart) {
    const chartLines = group.context.replace(/\r\n/g, "\n").split("\n");
    type Stage = {
      heading: string;
      features: string[];
      steps: { label: string; body: string }[];
    };
    const titleLines: string[] = [];
    const stages: Stage[] = [];
    let cur: Stage | null = null;
    let section: "features" | "strategy" | null = null;
    for (const raw of chartLines) {
      const line = raw.trim();
      if (!line || /^[↓▼⬇]$/.test(line)) continue;
      const stageM = line.match(/^(Stage\s+\d+\s*:.*)$/i);
      if (stageM) {
        cur = { heading: stageM[1].trim(), features: [], steps: [] };
        stages.push(cur);
        section = null;
        continue;
      }
      if (!cur) {
        titleLines.push(line);
        continue;
      }
      if (/^Features\s*:?$/i.test(line)) {
        section = "features";
        continue;
      }
      if (/^Marketing Strategy\s*:?$/i.test(line)) {
        section = "strategy";
        continue;
      }
      if (section === "features") {
        cur.features.push(line.replace(/^[-–—•]\s*/, ""));
      } else if (section === "strategy") {
        const stepM = line.match(/^(Step\s+\d+)\s*:\s*(.*)$/i);
        if (stepM) {
          cur.steps.push({ label: stepM[1], body: stepM[2] });
        } else if (cur.steps.length > 0) {
          cur.steps[cur.steps.length - 1].body += ` ${line}`;
        }
      }
    }

    const StageArrow = () => (
      <div className="flex flex-col items-center py-2.5" aria-hidden>
        <div className="h-5 w-2.5 bg-slate-300" />
        <div className="h-0 w-0 border-l-[13px] border-l-transparent border-r-[13px] border-r-transparent border-t-[15px] border-t-slate-300" />
      </div>
    );

    return (
      <div className="my-6">
        {titleLines.length > 0 && (
          <div className="mb-4 text-center">
            {titleLines.map((t, i) => (
              <div
                key={i}
                className={
                  i === 0
                    ? "text-lg font-bold text-slate-900"
                    : "text-base font-semibold text-slate-800"
                }
              >
                {t}
              </div>
            ))}
          </div>
        )}
        {stages.map((stage, si) => (
          <React.Fragment key={si}>
            <div className="mb-2 text-base font-bold text-slate-900">
              {stage.heading}
            </div>
            <div className="border-2 border-slate-300 bg-white px-4 py-4 shadow-sm sm:px-6">
              <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                {stage.features.length > 0 && (
                  <div>
                    <div className="mb-2 font-bold text-slate-900">Features:</div>
                    <ul className="space-y-2">
                      {stage.features.map((f, fi) => (
                        <li
                          key={fi}
                          className="flex gap-2 text-sm leading-[1.9] text-slate-800"
                        >
                          <span className="shrink-0 select-none" aria-hidden>
                            –
                          </span>
                          <span className="inline-flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1">
                            {renderBlanks(f)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {stage.steps.length > 0 && (
                  <div>
                    <div className="mb-2 font-bold text-slate-900">
                      Marketing Strategy:
                    </div>
                    <div className="space-y-3">
                      {stage.steps.map((step, sti) => (
                        <div key={sti}>
                          <div className="font-semibold text-slate-900 underline underline-offset-2">
                            {step.label}
                          </div>
                          <div className="inline-flex flex-wrap items-baseline gap-x-1 text-sm leading-[1.9] text-slate-800">
                            {renderBlanks(step.body)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
            {si < stages.length - 1 && (
              <div className="flex justify-center">
                <StageArrow />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
    );
  }

  // Check if context contains multi-branch column pipes "|"
  const isMultiBranch = group.context.includes("|");

  if (isMultiBranch) {
    const rawLines = group.context.replace(/\r\n/g, "\n").split("\n");
    const parsedNodes: { type: "row" | "branch"; content: string | string[] }[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (!line || line === "▼" || line === "↓") continue;
      if (line.includes("|")) {
        const branches = line.split("|").map((b) => b.trim()).filter(Boolean);
        parsedNodes.push({ type: "branch", content: branches });
      } else {
        parsedNodes.push({ type: "row", content: line });
      }
    }

    // Special layout detector for Desertification flowchart structure if matching top-level nodes
    const isDesertificationChart =
      group.context.toLowerCase().includes("productive land") ||
      group.context.toLowerCase().includes("desertification");

    if (isDesertificationChart && parsedNodes.length >= 5) {
      return (
        <div className="my-6 overflow-x-auto p-2">
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-0">
            {/* Top row: [ productive land ] <===== curve arrow ===== [ multiple causes ] */}
            <div className="relative flex w-full items-center justify-between gap-4 sm:gap-8">
              <div className="flex-1 max-w-[260px]">
                {renderBox("productive land")}
              </div>

              {/* Curved SVG Arrow pointing from multiple causes to productive land */}
              <div className="relative flex-1 flex flex-col items-center justify-center min-w-[120px]">
                <svg className="w-full h-12 overflow-visible" viewBox="0 0 140 45" fill="none">
                  <path
                    d="M 125,35 Q 70,-10 15,15"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    fill="none"
                    className="text-slate-700 dark:text-slate-300"
                  />
                  <polygon
                    points="15,15 25,10 23,20"
                    fill="currentColor"
                    className="text-slate-700 dark:text-slate-300"
                  />
                </svg>
                <div className="mt-[-8px] text-xs font-semibold text-slate-700 dark:text-slate-300 border border-slate-700 dark:border-slate-300 px-3 py-1 bg-white dark:bg-slate-900 shadow-xs">
                  multiple causes
                </div>
              </div>
            </div>

            <ArrowDown />

            {/* Step 2: degradation proceeds at 27... */}
            <div className="w-full max-w-[320px]">
              {renderBox(
                typeof parsedNodes[0]?.content === "string" && parsedNodes[0].content.includes("27")
                  ? parsedNodes[0].content
                  : "degradation proceeds at 27_____",
                {},
              )}
            </div>

            <ArrowDown />

            {/* Main Title Box: DESERTIFICATION */}
            <div className="w-full max-w-[420px]">
              {renderBox("DESERTIFICATION", { isBoldTitle: true })}
            </div>

            {/* Split Arrows down to 2 branches */}
            <div className="relative w-full max-w-[420px] h-8 flex justify-between px-16" aria-hidden>
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 420 32" fill="none">
                <path d="M 140,0 L 100,24" stroke="currentColor" strokeWidth="2" className="text-slate-700 dark:text-slate-300" />
                <polygon points="100,24 108,18 103,28" fill="currentColor" className="text-slate-700 dark:text-slate-300" />
                <path d="M 280,0 L 320,24" stroke="currentColor" strokeWidth="2" className="text-slate-700 dark:text-slate-300" />
                <polygon points="320,24 317,28 312,18" fill="currentColor" className="text-slate-700 dark:text-slate-300" />
              </svg>
            </div>

            {/* Branch 1: 28... a climate trend  |  29... a change in climate */}
            <div className="grid w-full grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              <div>
                {renderBox(
                  Array.isArray(parsedNodes[2]?.content)
                    ? parsedNodes[2].content[0]
                    : "28_____ a climate trend",
                  {},
                )}
              </div>
              <div>
                {renderBox(
                  Array.isArray(parsedNodes[2]?.content)
                    ? parsedNodes[2].content[1]
                    : "29_____ a change in climate",
                  {},
                )}
              </div>
            </div>

            {/* Converging arrows into center box */}
            <div className="relative w-full max-w-[420px] h-8" aria-hidden>
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 420 32" fill="none">
                <path d="M 100,0 L 160,24" stroke="currentColor" strokeWidth="2" className="text-slate-700 dark:text-slate-300" />
                <polygon points="160,24 153,18 158,28" fill="currentColor" className="text-slate-700 dark:text-slate-300" />
                <path d="M 320,0 L 260,24" stroke="currentColor" strokeWidth="2" className="text-slate-700 dark:text-slate-300" />
                <polygon points="260,24 262,28 267,18" fill="currentColor" className="text-slate-700 dark:text-slate-300" />
              </svg>
            </div>

            {/* Middle box: resulting in greater 30... */}
            <div className="w-full max-w-[360px]">
              {renderBox(
                typeof parsedNodes[3]?.content === "string"
                  ? parsedNodes[3].content
                  : "resulting in greater 30_____",
              )}
            </div>

            {/* Parallel down arrows */}
            <div className="grid w-full max-w-[360px] grid-cols-2 gap-4">
              <ArrowDown />
              <ArrowDown />
            </div>

            {/* Final row: depletion of 31... | depletion of 32... */}
            <div className="grid w-full grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              <div>
                {renderBox(
                  Array.isArray(parsedNodes[4]?.content)
                    ? parsedNodes[4].content[0]
                    : "depletion of 31_____",
                )}
              </div>
              <div>
                {renderBox(
                  Array.isArray(parsedNodes[4]?.content)
                    ? parsedNodes[4].content[1]
                    : "depletion of 32_____",
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Generic multi-branch flowchart — Y-fork into side-by-side boxes (not a flat stack)
    const BranchFork = () => (
      <div className="relative h-9 w-full max-w-xl" aria-hidden>
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 400 36"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M 200,0 L 200,12 M 200,12 L 100,34 M 200,12 L 300,34"
            stroke="currentColor"
            strokeWidth="2"
            className="text-slate-700 dark:text-slate-300"
          />
          <polygon
            points="100,34 108,28 104,38"
            fill="currentColor"
            className="text-slate-700 dark:text-slate-300"
          />
          <polygon
            points="300,34 296,38 292,28"
            fill="currentColor"
            className="text-slate-700 dark:text-slate-300"
          />
        </svg>
      </div>
    );

    return (
      <div className="my-6 overflow-x-auto p-2">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-0">
          {parsedNodes.map((node, idx) => {
            const prev = idx > 0 ? parsedNodes[idx - 1] : null;
            const intoBranch = node.type === "branch" && prev?.type === "row";
            const afterBranch = node.type === "row" && prev?.type === "branch";
            const colCount =
              node.type === "branch" && Array.isArray(node.content)
                ? node.content.length
                : 2;
            return (
              <React.Fragment key={idx}>
                {idx > 0 && intoBranch && <BranchFork />}
                {idx > 0 && afterBranch && (
                  <div className="grid w-full grid-cols-2 gap-4" aria-hidden>
                    <ArrowDown />
                    <ArrowDown />
                  </div>
                )}
                {idx > 0 && !intoBranch && !afterBranch && <ArrowDown />}
                {node.type === "row" ? (
                  <div className="w-full">{renderBox(node.content as string)}</div>
                ) : (
                  <div
                    className={`grid w-full gap-3 sm:gap-4 ${
                      colCount >= 3
                        ? "grid-cols-1 sm:grid-cols-3"
                        : "grid-cols-1 sm:grid-cols-2"
                    }`}
                  >
                    {(node.content as string[]).map((branchText, bIdx) => (
                      <div key={bIdx} className="w-full min-w-0">
                        {renderBox(branchText)}
                      </div>
                    ))}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  const chartCtx = stripEmbeddedOptionList(group.context, group.choices);

  // ─── Y-fork: a stem that splits into two parallel branches ───────────
  const fork = parseForkChart(chartCtx);
  if (fork) {
    return (
      <div className="py-2">
        {fork.title && (
          <p className="mb-4 text-center text-[12px] font-bold uppercase tracking-[0.14em] text-slate-900">
            {fork.title}
          </p>
        )}
        <div className="mx-auto flex max-w-lg flex-col items-center">
          {fork.head.map((step, idx) => (
            <React.Fragment key={idx}>
              {renderBox(step, { align: "left" })}
              {idx < fork.head.length - 1 && <ArrowDown />}
            </React.Fragment>
          ))}
          {/* Stem splitting into the two branch columns */}
          <div className="relative h-8 w-full" aria-hidden>
            <svg
              className="absolute inset-0 h-full w-full text-slate-400"
              viewBox="0 0 400 32"
              fill="none"
              preserveAspectRatio="none"
            >
              <path
                d="M 200,0 L 200,10 M 200,10 L 100,26 M 200,10 L 300,26"
                stroke="currentColor"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
            {fork.branches.map((branch, bi) => (
              <div
                key={bi}
                className="w-full border border-slate-800 bg-white px-4 py-2.5 text-left text-[16px] leading-[2.1] text-slate-800"
              >
                {branch.key && (
                  <span className="block font-semibold text-slate-900">
                    {branch.key}
                  </span>
                )}
                <span className="block">{renderBlanks(branch.body)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Fallback to parsed single-column / horizontal / sectioned flow chart renderer
  const { title, steps, arrowLabels } = parseFlowChartSteps(chartCtx);
  if (steps.length === 0) return null;

  const isHorizontal =
    steps.length >= 2 &&
    steps.every((s) => !s.includes("\n")) &&
    /→|->|⇒/.test(group.context) &&
    !group.context.includes("↓");

  /** ALL-CAPS phase labels (RESEARCH / WRITE-UP) — Cambridge sectioned charts. */
  const isSectionHeaderLine = (raw: string): boolean => {
    const trimmed = raw.trim();
    if (!trimmed) return false;
    // Multi-line step: only the first line can be a phase header
    if (trimmed.includes("\n")) {
      return isSectionHeaderLine(trimmed.split("\n")[0] ?? "");
    }
    const t = trimmed.replace(/\s+/g, " ");
    if (t.length < 3 || t.length > 36) return false;
    if (hasAnswerBlank(t)) return false;
    if (t !== t.toUpperCase() || !/[A-Z]/.test(t)) return false;
    if (/\d/.test(t)) return false;
    return t.split(/\s+/).length <= 6;
  };

  /**
   * One alignment for the whole chart. Short single-line steps centre like a
   * printed diagram; as soon as any step is long enough to wrap, everything goes
   * left so wrapped lines don't stagger around the gaps.
   */
  const alignCls = steps.every((s) => !s.includes("\n") && s.trim().length <= 52)
    ? "text-center"
    : "text-left";

  const renderStepBody = (stepText: string) => {
    const { key, body } = splitMainKey(stepText);
    if (key) {
      return (
        <span className="block">
          <span className="block text-[16px] font-semibold text-slate-900">
            {key}
          </span>
          {body && <span className="mt-1 block">{renderInline(body)}</span>}
        </span>
      );
    }
    return renderInline(stepText);
  };

  const keyedCount = steps.filter((s) => splitMainKey(s).key).length;
  const isStaged =
    !isHorizontal &&
    steps.length >= 2 &&
    keyedCount >= 2 &&
    keyedCount * 2 >= steps.length;

  // Sectioned: ≥2 ALL-CAPS phase headers (standalone or glued above a detail line)
  const sectionHeaderIndexes = steps
    .map((s, i) => {
      const t = s.trim();
      if (isSectionHeaderLine(t) && !t.includes("\n")) return i;
      // "RESEARCH\nLocate articles…" → first line is header
      const head = t.split("\n")[0]?.trim() ?? "";
      if (
        t.includes("\n") &&
        head === head.toUpperCase() &&
        head.length >= 3 &&
        head.length <= 36 &&
        !hasAnswerBlank(head) &&
        !/\d/.test(head)
      ) {
        return i;
      }
      return -1;
    })
    .filter((i) => i >= 0);
  const isSectioned =
    !isHorizontal && !isStaged && sectionHeaderIndexes.length >= 2;

  const renderStagedStep = (stepText: string) => {
    const { key, body } = splitMainKey(stepText);
    return (
      <div className="w-full overflow-hidden border border-slate-800 bg-white">
        {key && (
          <div className="border-b border-slate-800 bg-slate-50 px-4 py-2 text-[16px] font-semibold text-slate-900">
            {key}
          </div>
        )}
        {body && (
          <div
            className={`px-4 py-2.5 text-[16px] text-slate-800 ${
              hasAnswerBlank(body) ? "leading-[2.1]" : "leading-relaxed"
            }`}
          >
            {renderInline(body)}
          </div>
        )}
      </div>
    );
  };

  const renderLinearStep = (stepText: string) => (
    <div
      className={`w-full border border-slate-800 bg-white px-4 py-2.5 text-[16px] text-slate-800 ${
        hasAnswerBlank(stepText) ? "leading-[2.1]" : "leading-relaxed"
      } ${alignCls}`}
    >
      {renderStepBody(stepText)}
    </div>
  );

  const flowTitle = title ? (
    <p className="mb-4 text-center text-[12px] font-bold uppercase tracking-[0.14em] text-slate-900">
      {title}
    </p>
  ) : null;

  if (isHorizontal) {
    return (
      <div className="py-2">
        {flowTitle}
        <div className="flex flex-wrap items-stretch justify-center gap-2">
          {steps.map((step, idx) => (
            <React.Fragment key={idx}>
              <div className="flex min-w-[130px] max-w-[220px] flex-1 items-center justify-center border border-slate-800 bg-white px-3 py-2.5 text-center text-[16px] leading-relaxed text-slate-800">
                {renderStepBody(step)}
              </div>
              {idx < steps.length - 1 && (
                <div className="flex items-center self-center text-slate-400" aria-hidden>
                  <span className="text-base leading-none">→</span>
                </div>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  // Sectioned multi-phase chart (Cambridge tourism case study style)
  if (isSectioned) {
    type Phase = { heading: string; steps: string[] };
    const phases: Phase[] = [];
    let cur: Phase | null = null;
    const leadSteps: string[] = [];

    for (const step of steps) {
      const t = step.trim();
      const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
      const head = lines[0] ?? t;
      const isHdr =
        head === head.toUpperCase() &&
        head.length >= 3 &&
        head.length <= 36 &&
        !hasAnswerBlank(head) &&
        !/\d/.test(head) &&
        head.split(/\s+/).length <= 6;

      if (isHdr) {
        const detail = lines.slice(1).join("\n").trim();
        cur = { heading: head, steps: detail ? [detail] : [] };
        phases.push(cur);
      } else if (cur) {
        cur.steps.push(t);
      } else {
        leadSteps.push(t);
      }
    }

    if (phases.length >= 2) {
      return (
        <div className="py-2">
          {flowTitle}
          <div className="mx-auto flex max-w-lg flex-col">
            {leadSteps.map((step, i) => (
              <React.Fragment key={`lead-${i}`}>
                {renderLinearStep(step)}
                <ArrowDown />
              </React.Fragment>
            ))}
            {phases.map((phase, pi) => (
              <div key={pi} className={pi > 0 ? "mt-6" : undefined}>
                {/* Phase band — a rule across the chart, not another box */}
                <div className="mb-3 border-b border-slate-900 pb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-900">
                    {phase.heading}
                  </span>
                </div>
                <div className="flex flex-col">
                  {phase.steps.length === 0 ? (
                    <p className="text-xs italic text-slate-500">…</p>
                  ) : (
                    phase.steps.map((step, si) => (
                      <React.Fragment key={si}>
                        {renderLinearStep(step)}
                        {si < phase.steps.length - 1 && <ArrowDown />}
                      </React.Fragment>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }
  }

  return (
    <div className="py-2">
      {flowTitle}
      <div className="mx-auto flex max-w-lg flex-col items-center">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          // Lone ALL-CAPS line between steps → phase label, not a step box
          const loneHeader =
            !isStaged &&
            isSectionHeaderLine(step) &&
            !step.includes("\n");
          return (
            <React.Fragment key={idx}>
              {loneHeader ? (
                <div className="mb-3 mt-5 w-full border-b border-slate-900 pb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-900">
                    {step.trim()}
                  </span>
                </div>
              ) : isStaged ? (
                renderStagedStep(step)
              ) : (
                renderLinearStep(step)
              )}
              {/* No arrow under a phase label — the next step sits directly under it */}
              {!isLast && !loneHeader && <ArrowDown label={arrowLabels?.[idx + 1]} />}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
