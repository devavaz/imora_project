"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { QuestionGroup } from "@/data/cambridge/types";
import type { AnswerValue } from "@/lib/scoring";
import {
  formFieldLeadIn,
  isShortFormFieldRest,
  MAX_LEAD_IN,
  normalizeFlattenedNoteContext,
  parseFormContext,
  type FormRow,
} from "@/lib/note-context";
import { cn } from "@/lib/utils";
import {
  consumeStyleTokens,
  parseStyledTitle,
  styledTitleClass,
} from "@/lib/title-style";
import {
  DEFAULT_LAYOUT_PROFILE,
  type LayoutProfile,
} from "@/data/cambridge/layout-profiles";
import { hasAnswerBlank, makePlaceholderRe } from "./blank-resolve";
import { renderContextWithBlanks } from "./blank-inputs";
import { parseFlowChartSteps } from "./flow-chart-parse";

// FlowChartBlock is a heavy leaf (SVG-laden branch layouts) — load it only
// when a flow_chart_completion group actually needs it, not on every
// ContextBlock render (notes/tables/summaries are the common case).
const FlowChartBlock = dynamic(() =>
  import("./flow-chart-block").then((m) => m.FlowChartBlock),
);

/** The printed Denham quotation form has a container diagram between its fields. */
function DenhamQuotationForm({
  group, answers, onAnswer, submitted, blankOpts,
}: {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers: Record<number, AnswerValue>;
    registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion: (qNum: number) => void;
  };
}) {
  const counter = { value: group.range[0] };
  const blank = (number: number) =>
    renderContextWithBlanks(`${number}_____`, group.range, answers, onAnswer, submitted, counter, blankOpts);

  return (
    <div className="w-full max-w-[760px] px-2 pb-8 text-[16px] leading-[1.55] text-black sm:px-5">
      <header className="mb-7 text-center font-bold leading-[1.3]">
        <div className="text-[19px] uppercase">DENHAM’S SHIPPING AGENCY</div>
        <div className="text-[18px]">customer quotation form</div>
      </header>

      <div className="ml-2 space-y-0.5 sm:ml-7">
        <p>Example:</p>
        <p><strong>Country of destination:</strong> <u className="italic">Ireland</u></p>
        <p className="pt-1">Name: Tim {blank(1)}</p>
        <p>Address to be collected from: {blank(2)} University</p>
        <p>Town: Brighton</p>
        <p>Postcode: {blank(3)}</p>
      </div>

      <section className="mt-12 sm:mt-16" aria-label="Size of container">
        <p className="ml-0 sm:ml-2">Size of container:</p>
        <div className="relative mx-auto mt-2 h-[300px] w-full max-w-[700px] sm:h-[360px]">
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 700 360" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Rectangular shipping container showing length, width and depth">
            <defs>
              <linearGradient id="denham-top" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e0e0e0"/><stop offset="1" stopColor="#bcbcbc"/></linearGradient>
              <linearGradient id="denham-front" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#b8b8b8"/><stop offset="1" stopColor="#929292"/></linearGradient>
              <marker id="denham-arrow" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto-start-reverse"><path d="M0 4 8 0 8 8Z" fill="#555"/></marker>
            </defs>
            <path d="M120 65 305 15 555 105 370 190Z" fill="url(#denham-top)"/>
            <path d="M120 65 370 190 370 275 120 150Z" fill="#aaa"/>
            <path d="M370 190 555 105 555 185 370 275Z" fill="url(#denham-front)"/>
            <path d="M120 178 362 295" stroke="#555" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" markerStart="url(#denham-arrow)" markerEnd="url(#denham-arrow)"/>
            <path d="M385 295 550 205" stroke="#555" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" markerStart="url(#denham-arrow)" markerEnd="url(#denham-arrow)"/>
            <path d="M568 115 568 184" stroke="#555" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" markerStart="url(#denham-arrow)" markerEnd="url(#denham-arrow)"/>
          </svg>
          <div className="absolute left-0 top-[36%] leading-[1.3] sm:left-[1%]"><span>Length:</span><br/>2.5m</div>
          <div className="absolute bottom-0 left-[38%] whitespace-nowrap">Width: {blank(4)}</div>
          <div className="absolute right-0 top-[53%] whitespace-nowrap">Depth: {blank(5)}</div>
        </div>
      </section>

      <div className="ml-2 mt-12 space-y-0.5 sm:ml-7 sm:mt-16">
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start">
          <span>Contents:</span>
          <div className="space-y-0.5">
            <p>books</p>
            <p>{blank(6)}</p>
            <p>{blank(7)}</p>
          </div>
        </div>
        <p className="pt-7">Total estimated value: {blank(8)}</p>
      </div>
    </div>
  );
}

/** Test 9's prototype/testing grid uses merged cells in the printed handout. */
function GyroscopeTestingTable({
  group, answers, onAnswer, submitted, blankOpts,
}: {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers: Record<number, AnswerValue>;
    registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion: (qNum: number) => void;
  };
}) {
  const counter = { value: group.range[0] };
  const blank = (number: number) =>
    renderContextWithBlanks(`${number}_____`, group.range, answers, onAnswer, submitted, counter, blankOpts);
  const border = "border border-black px-4 py-3 align-middle text-[16px] leading-[1.4] text-black";

  return (
    <div className="max-w-full overflow-x-auto">
      <table className="w-full min-w-[680px] max-w-[840px] border-collapse bg-white text-left">
        <colgroup><col className="w-[26%]"/><col className="w-[34%]"/><col className="w-[40%]"/></colgroup>
        <thead>
          <tr>
            <th className={border} aria-label="Item" />
            <th className={`${border} text-center font-bold`}>PROTOTYPE DESIGN</th>
            <th className={`${border} text-center font-bold`}>TESTING</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" className={`${border} font-normal`}>Estimated Cost</th>
            <td className={border}>£3,000</td>
            <td className={border}>{blank(26)}</td>
          </tr>
          <tr>
            <th scope="row" className={`${border} font-normal`}>Number of Weeks</th>
            <td className={border}>{blank(27)}</td>
            <td className={border}>6</td>
          </tr>
          <tr>
            <td rowSpan={4} className={border} aria-hidden="true" />
            <th scope="row" className={`${border} bg-slate-100 font-normal`}>Number of test subjects</th>
            <td className={border}>{blank(28)}</td>
          </tr>
          <tr>
            <th scope="rowgroup" rowSpan={3} className={`${border} bg-slate-100 font-normal`}>Breakdown of test subjects</th>
            <td className={border}>5 professional athletes</td>
          </tr>
          <tr><td className={border}>{blank(29)}</td></tr>
          <tr><td className={border}>5 {blank(30)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

/** Preserve the six-column, shaded surfing table printed for reading Q24–26. */
function SurfingFactsTable({
  group, answers, onAnswer, submitted, blankOpts,
}: {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers: Record<number, AnswerValue>;
    registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion: (qNum: number) => void;
  };
}) {
  const counter = { value: group.range[0] };
  const blank = (number: number) =>
    renderContextWithBlanks(`${number}_____`, group.range, answers, onAnswer, submitted, counter, blankOpts);
  const cell = "border border-slate-300 px-2 py-2 align-middle text-[16px] leading-[1.35] text-black";
  const shaded = `${cell} bg-slate-200`;

  return (
    <div className="max-w-full overflow-x-auto pb-2">
      <table className="w-full min-w-[950px] max-w-[1050px] table-fixed border-collapse bg-white text-left shadow-sm">
        <colgroup>
          <col className="w-[25%]"/><col className="w-[19%]"/><col className="w-[21%]"/>
          <col className="w-[11%]"/><col className="w-[12%]"/><col className="w-[12%]"/>
        </colgroup>
        <tbody>
          <tr className="h-[66px]">
            <th scope="row" className={`${shaded} font-bold`}>Subdivisions of<br/>surfing:</th>
            <td className={cell}>Longboarding</td>
            <td className={cell}>Shortboarding</td>
            <td colSpan={3} className={shaded} aria-hidden="true" />
          </tr>
          <tr className="h-[42px]">
            <th scope="row" className={`${shaded} font-bold`}>Surfing originated in:</th>
            <td className={cell}>The South Pacific</td>
            <td className={shaded} aria-hidden="true" />
            <td className={shaded} aria-hidden="true" />
            <td className={shaded} aria-hidden="true" />
            <td className={shaded} aria-hidden="true" />
          </tr>
          <tr className="h-[92px]">
            <th scope="row" className={`${shaded} font-bold`}>Common dangers<br/>include:</th>
            <td className={cell}>{blank(24)}</td>
            <td className={cell}>if the board’s leash becomes entangled in a reef, can be deadly</td>
            <td className={cell}>difficult water conditions</td>
            <td className={cell}>collision &amp; concussion</td>
            <td className={cell}>attacks by local sealife</td>
          </tr>
          <tr className="h-[70px]">
            <th scope="row" className={`${shaded} font-bold`}>Starting cost of<br/>five-day courses:</th>
            <td className={cell}>{blank(25)}</td>
            <td className={shaded} aria-hidden="true" />
            <td className={shaded} aria-hidden="true" />
            <td className={shaded} aria-hidden="true" />
            <td className={shaded} aria-hidden="true" />
          </tr>
          <tr className="h-[70px]">
            <th scope="row" className={`${shaded} font-bold`}>{blank(26)}<br/>include:</th>
            <td className={cell}>accommodation</td>
            <td className={cell}>meals</td>
            <td className={cell}>lessons</td>
            <td className={cell}>equipment</td>
            <td className={shaded} aria-hidden="true" />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Keep the two-column opening and the two full-width sections of this handout. */
function FairviewLakeNotes({
  context,
  group,
  answers,
  onAnswer,
  submitted,
  blankOpts,
}: {
  context: string;
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers: Record<number, AnswerValue>;
    registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion: (qNum: number) => void;
  };
}) {
  const sections = context.split(/\n\s*\n/).map((part) => part.split("\n"));
  const [opening = [], customer = [], accommodation = [], booking = []] = sections;
  const counter = { value: group.range[0] };
  const render = (line: string) =>
    renderContextWithBlanks(line, group.range, answers, onAnswer, submitted, counter, blankOpts);
  const bullet = (line: string, index: number) => (
    <li key={index} className="flex gap-2 leading-[1.65]">
      <span aria-hidden className="shrink-0">•</span>
      <span className="min-w-0">{render(line.trim().replace(/^•\s*/, ""))}</span>
    </li>
  );

  return (
    <div className="w-full max-w-[64rem] bg-white px-3 py-4 text-[16px] text-black sm:px-5">
      <h5 className="mb-4 text-center text-[18px] font-bold">{opening[0]}</h5>
      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <div className="bg-slate-200 px-4 py-3">
          <p className="mb-1">{opening[1]}</p>
          <ul className="space-y-1">{opening.slice(2).map(bullet)}</ul>
        </div>
        <div className="space-y-2 py-2">
          {customer.map((line, index) => <p key={index} className="leading-[1.65]">{render(line)}</p>)}
        </div>
      </div>
      <section className="mt-6">
        <h6 className="mb-2 text-center text-[17px] font-bold">{accommodation[0]}</h6>
        <ul>{accommodation.slice(1).map(bullet)}</ul>
      </section>
      <div className="relative my-5 border-t border-dotted border-slate-500" aria-hidden>
        <span className="absolute -left-1 -top-[9px] text-slate-500">◀</span>
        <span className="absolute -right-1 -top-[9px] text-slate-500">▶</span>
      </div>
      <section>
        <h6 className="mb-3 text-center text-[17px] font-bold">{booking[0]}</h6>
        <ul className="space-y-3">{booking.slice(1).map(bullet)}</ul>
      </section>
    </div>
  );
}

function DetailRows({
  lines,
  render,
  wideLabels = false,
}: {
  lines: string[];
  render: (text: string) => React.ReactNode;
  wideLabels?: boolean;
}) {
  return (
    <div className={cn(
      "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-5",
      wideLabels ? "sm:grid-cols-[22rem_minmax(0,1fr)]" : "sm:grid-cols-[16rem_minmax(0,1fr)]",
    )}>
      {lines.map((line, index) => {
        const text = line.replace(/^\*\s*/, "");
        const match = /^([^:]+:)\s*(.*)$/.exec(text);
        if (!match) return <div key={index} className="col-span-2 leading-[24px]">{render(text)}</div>;
        return (
          <React.Fragment key={index}>
            <div className="leading-[24px]">{match[1]}</div>
            <div className="min-w-0 leading-[24px]">{render(match[2])}</div>
          </React.Fragment>
        );
      })}
    </div>
  );
}

/** Test 7 notes use plain, evenly spaced rows without decorative markers. */
function McFaddenTravelNotes({
  context,
  group,
  answers,
  onAnswer,
  submitted,
  blankOpts,
}: {
  context: string;
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers: Record<number, AnswerValue>;
    registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion: (qNum: number) => void;
  };
}) {
  const sections = context.split(/\n\s*\n/).map((part) => part.split("\n"));
  const [included = [], extras = [], client = []] = sections;
  const extraItems = extras.slice(1).map((line) => line.replace(/^\*\s*/, ""));
  const counter = { value: group.range[0] };
  const render = (text: string) =>
    renderContextWithBlanks(text, group.range, answers, onAnswer, submitted, counter, blankOpts);
  const noteList = (lines: string[]) => (
    <ul className="mt-2 space-y-2">
      {lines.map((line, index) => (
        <li key={index} className="leading-[26px]">
          {render(line.replace(/^\*\s*/, ""))}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="w-full max-w-[48rem] bg-white text-[16px] text-black">
      <h5 className="mb-4 text-center text-[18px] font-bold">{included[0]}</h5>
      <section>
        <h6 className="font-semibold">{included[1]}</h6>
        {noteList(included.slice(2))}
      </section>
      <section className="mt-5">
        <h6 className="font-semibold">{extras[0]}</h6>
        <ul className="mt-2 space-y-2">
          {Array.from({ length: Math.ceil(extraItems.length / 2) }, (_, index) => (
            <li key={index} className="flex items-center gap-3 leading-[26px]">
              <span className="w-28 shrink-0">{extraItems[index * 2]}</span>
              <span>{render(extraItems[index * 2 + 1] ?? "")}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="mt-6 max-w-[42rem]">
        <h6 className="mb-3 text-[17px] font-bold">{client[0]}</h6>
        <DetailRows lines={client.slice(1)} render={render} />
      </section>
    </div>
  );
}

function BellucisRestaurantNotes({
  context,
  group,
  answers,
  onAnswer,
  submitted,
  blankOpts,
  layout,
  cd,
}: {
  context: string;
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers: Record<number, AnswerValue>;
    registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion: (qNum: number) => void;
  };
  layout: LayoutProfile;
  cd: boolean;
}) {
  const marker = "\n\nCUSTOMER DETAILS\n";
  const splitAt = context.indexOf(marker);
  const firstSections = context.slice(0, splitAt);
  const customer = context.slice(splitAt + marker.length).split("\n");
  const counter = { value: 8 };
  const render = (text: string) =>
    renderContextWithBlanks(text, group.range, answers, onAnswer, submitted, counter, blankOpts);

  return (
    <div>
      <ContextBlock
        group={{ ...group, context: firstSections }}
        answers={answers}
        onAnswer={onAnswer}
        submitted={submitted}
        correctAnswers={blankOpts.correctAnswers}
        registerQuestionRef={blankOpts.registerQuestionRef}
        setActiveQuestion={blankOpts.setActiveQuestion}
        layout={layout}
        cd={cd}
      />
      <section className="mt-6 max-w-[46rem] bg-white text-[16px] text-black">
        <h6 className="mb-3 text-[17px] font-bold">CUSTOMER DETAILS</h6>
        <DetailRows lines={customer} render={render} wideLabels />
      </section>
    </div>
  );
}

/** Match the printed Part 4 handout's bullets and unbulleted closing notes. */
function ConservingEnergyNotes({
  context,
  group,
  answers,
  onAnswer,
  submitted,
  blankOpts,
}: {
  context: string;
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers: Record<number, AnswerValue>;
    registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion: (qNum: number) => void;
  };
}) {
  const [opening = [], reasons = [], closing = []] = context
    .split(/\n\s*\n/)
    .map((part) => part.split("\n"));
  const counter = { value: group.range[0] };
  const render = (line: string) =>
    renderContextWithBlanks(
      line.replace(/^\*\s*/, ""), group.range, answers, onAnswer, submitted, counter, blankOpts,
    );
  const bulletList = (lines: string[]) => (
    <ul className="space-y-3">
      {lines.map((line, index) => (
        <li key={index} className="flex gap-3 leading-[26px]">
          <span aria-hidden className="shrink-0">•</span>
          <span className="min-w-0">{render(line)}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="w-full max-w-[52rem] bg-white text-[16px] text-black">
      <h5 className="mb-5 text-center text-[18px] font-bold">{opening[0]}</h5>
      {bulletList(opening.slice(1))}
      <section className="mt-6">
        <h6 className="mb-3 font-bold">{reasons[0]}</h6>
        {bulletList(reasons.slice(1))}
      </section>
      <section className="mt-6 space-y-3">
        {closing.map((line, index) => (
          <p key={index} className="leading-[26px]">{render(line)}</p>
        ))}
      </section>
    </div>
  );
}

/**
 * "Complete the form below" handouts.
 *
 * Paper forms are two columns: a label column on the left and a value column on
 * the right. Every value — including one that wraps onto its own line — hangs
 * off the same left edge, so the answer boxes stack instead of scattering. The
 * rows come from `parseFormContext`; this component only lays them out.
 */
function FormBlock({
  rows,
  group,
  answers,
  onAnswer,
  submitted,
  blankOpts,
  cd,
  groupTitle,
  groupTitleStyle,
  forceCenterTitle,
  centerFormTitles,
}: {
  rows: FormRow[];
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  blankOpts: {
    correctAnswers?: Record<number, AnswerValue>;
    registerQuestionRef?: (qNum: number, el: HTMLElement | null) => void;
    setActiveQuestion?: (qNum: number) => void;
  };
  cd: boolean;
  groupTitle: string;
  groupTitleStyle: ReturnType<typeof parseStyledTitle>;
  /** Admin/style opt-in — always centers the handout title. */
  forceCenterTitle: boolean;
  /** Book profile: center ALL-CAPS / form headings the way the paper does. */
  centerFormTitles: boolean;
}) {
  const proseCounter = { value: group.range[0] };
  // A title authored as the first context row owns the same paper column as an
  // explicit group.title. Without this bound, the grid's flexible value track
  // expands to the wide CD canvas and centers the title well to the right of
  // the form it labels.
  const hasContextTitle = !groupTitle && rows.some((row) => row.kind === "title");
  const hasSections = rows.some((row) => row.kind === "section");
  const rowLead = cd ? "leading-[24px]" : "leading-[2.4]";
  const rowInk = cd ? "text-black" : "text-slate-800 dark:text-slate-200";
  const blanks = (text: string) =>
    renderContextWithBlanks(
      text,
      group.range,
      answers,
      onAnswer,
      submitted,
      proseCounter,
      blankOpts,
    );
  // Bold on a field label is emphasis only when it singles a few out. Some
  // books mark *every* label bold ("**Name:**", "**Faculty:**", …), which is
  // that book's house style rather than emphasis — on the test-day screen form
  // labels are plain and only headings are bold, so a form lettered that way
  // is set plain.
  const fieldRows = rows.filter((row) => row.kind === "field");
  const boldLabels = fieldRows.filter((row) => row.bold).length;
  const labelBoldIsEmphasis = boldLabels * 2 < fieldRows.length;
  const labelBold = (bold: boolean | undefined) =>
    cd ? (bold && labelBoldIsEmphasis ? "font-bold" : undefined) : "font-medium";
  const headingClass = cd
    ? "mt-4 mb-1 font-bold text-black first:mt-0"
    : "mt-3 mb-1 font-semibold text-slate-900 dark:text-slate-100 first:mt-0";
  // Main handout titles share the same centered alignment in both exam views.
  const centersHandoutTitle = (text: string) =>
    forceCenterTitle ||
    (centerFormTitles &&
      !cd &&
      (group.type === "form_completion" ||
        (text === text.toUpperCase() && /[A-Z]/.test(text))));

  return (
    <div
      className={cn(
        cd
          ? "bg-white text-[16px] text-black"
          : "border border-slate-800 bg-white text-sm text-foreground overflow-hidden",
        cd && (groupTitle || hasContextTitle) &&
          (hasSections ? "w-full max-w-[64rem]" : "w-full max-w-[42rem]"),
      )}
    >
      {groupTitle ? (
        cd ? (
          <h5
            className={cn(
              "mb-3 text-center text-[17px] font-bold text-black",
              forceCenterTitle && "text-center",
              styledTitleClass({ ...groupTitleStyle, align: "center" }),
            )}
          >
            {groupTitle}
          </h5>
        ) : (
          <div className="border-b border-slate-800 bg-slate-50 px-5 py-2.5">
            <h5
              className={cn(
                "text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100",
                forceCenterTitle || centerFormTitles ? "text-center" : "text-left",
                styledTitleClass({ ...groupTitleStyle, align: "center" }),
              )}
            >
              {groupTitle}
            </h5>
          </div>
        )
      ) : null}
      <div className={cd ? undefined : "px-5 py-4"}>
        {/* One grid for the whole form so every value shares one left edge. */}
        <div
          className={cn(
            "grid grid-cols-[minmax(0,max-content)_minmax(0,1fr)] gap-x-6",
            hasSections && "grid-cols-[11rem_minmax(0,1fr)] gap-x-8",
          )}
        >
          {rows.map((row, i) => {
            if (row.kind === "gap") {
              return (
                <div key={i} className="col-span-2 h-3" aria-hidden />
              );
            }
            if (row.kind === "title" || row.kind === "header") {
              const text = row.text.replace(/\*\*/g, "");
              // group.title already prints the paper heading above the grid, so
              // a context title after it is just another section head.
              const isTitle = row.kind === "title" && !groupTitle;
              return (
                <div
                  key={i}
                  className={cn(
                    "col-span-2",
                    isTitle
                      ? cd
                        ? "mb-3 text-center text-[17px] font-bold text-black"
                        : "mb-2 text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100"
                      : headingClass,
                    isTitle && centersHandoutTitle(text) && "text-center",
                  )}
                >
                  {text}
                </div>
              );
            }
            if (row.kind === "section") {
              return (
                <div
                  key={i}
                  className={cn(rowLead, rowInk, "font-bold")}
                >
                  {row.text}
                </div>
              );
            }
            if (row.kind === "intro") {
              return (
                <div key={i} className={cn("col-span-2", rowLead, rowInk)}>
                  <span className={row.bold ? "font-bold" : undefined}>
                    {row.label.replace(/\*\*/g, "")}
                  </span>
                  {row.value ? <> {blanks(row.value)}</> : null}
                </div>
              );
            }
            if (row.kind === "bullet") {
              // Bullets inside a form hang off the value column, under the
              // field that introduces them ("Interview details:" → • Time: …).
              const marker = /^[•●○▪◦]$/.test(row.marker) ? "•" : row.marker;
              return (
                <div
                  key={i}
                  className={cn("col-start-2 flex gap-2", rowLead, rowInk)}
                >
                  <span className="w-4 shrink-0 select-none" aria-hidden>
                    {marker}
                  </span>
                  <span className="min-w-0 flex-1">{blanks(row.text)}</span>
                </div>
              );
            }
            if (row.kind === "continuation") {
              return (
                <div
                  key={i}
                  className={cn(
                    // Lines under a section head run the full width; a wrapped
                    // value stays in its own column.
                    row.column === "full" ? "col-span-2" : "col-start-2",
                    rowLead,
                    rowInk,
                  )}
                >
                  {blanks(row.text)}
                </div>
              );
            }
            return (
              row.nested ? (
                <div key={i} className={cn("col-start-2 min-w-0", rowLead, rowInk)}>
                  <span className={labelBold(row.bold)}>
                    {row.label.replace(/\*\*/g, "")}{row.value ? " " : ""}
                  </span>
                  {row.bullet ? (
                    <span className="mr-2 inline-block w-4 select-none" aria-hidden>
                      {/^[•●○▪◦]$/.test(row.bullet) ? "•" : row.bullet}
                    </span>
                  ) : null}
                  {row.value ? blanks(row.value) : null}
                </div>
              ) : <React.Fragment key={i}>
                <div
                  className={cn(rowLead, rowInk, labelBold(row.bold))}
                >
                  {row.label.replace(/\*\*/g, "")}
                </div>
                {/* "Trip One:" with nothing after the colon introduces the
                    bullets below it. An empty value cell would take the rest
                    of this grid row and push the first bullet down a line,
                    leaving the label on a row of its own. */}
                {!row.value && !row.bullet && opensList(rows[i + 1]) ? null : (
                <div className={cn("min-w-0 flex gap-2", rowLead, rowInk)}>
                  {/* "Good Points: • 23_____" opens a bullet list — give the
                      first item the same marker column as the ones below it. */}
                  {row.bullet ? (
                    <span className="w-4 shrink-0 select-none" aria-hidden>
                      {/^[•●○▪◦]$/.test(row.bullet) ? "•" : row.bullet}
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1">
                    {row.value ? blanks(row.value) : null}
                  </span>
                </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * "11_____ The museum closes at 11_____ p.m." — the extraction wrote the list
 * number as a gap of its own, so the line drew two boxes for question 11 and
 * typing in one filled both. A leading gap whose number comes back later on
 * the same line is the list number, not a second answer.
 */
function dropEchoedListNumbers(context: string | undefined): string {
  if (!context) return context ?? "";
  return context
    .split("\n")
    .map((line) => {
      const lead = /^(\s*)(\d{1,2})_{3,}\s+(?=\S)/.exec(line);
      if (!lead) return line;
      const rest = line.slice(lead[0].length);
      return new RegExp(`(?:^|\\D)${lead[2]}_{3,}`).test(rest) ? lead[1] + rest : line;
    })
    .join("\n");
}

/** A row that sits in the value column directly under the field before it. */
function opensList(next: FormRow | undefined): boolean {
  return (
    next?.kind === "bullet" ||
    (next?.kind === "continuation" && next.column !== "full")
  );
}

/** Words a heading does not end on — a line that does runs into the next. */
const DANGLING_WORD =
  /\b(?:the|a|an|of|for|to|and|or|in|on|at|with|by|from|into|about|their|his|her|its|your|our|is|are|was|were|be|that|which|who|as|than)$/i;

export function ContextBlock({
  group,
  answers,
  onAnswer,
  submitted,
  correctAnswers,
  registerQuestionRef,
  setActiveQuestion,
  layout = DEFAULT_LAYOUT_PROFILE,
  cd = false,
}: {
  group: QuestionGroup;
  answers: Record<number, AnswerValue>;
  onAnswer: (qNum: number, value: AnswerValue) => void;
  submitted: boolean;
  correctAnswers: Record<number, AnswerValue>;
  registerQuestionRef: (qNum: number, el: HTMLElement | null) => void;
  setActiveQuestion: (qNum: number) => void;
  layout?: LayoutProfile;
  /**
   * Computer-delivered chrome (listening). The real player prints notes as bare
   * body copy on white — no frame, no tinted title bar, `•` bullets and 24px
   * rows — and tables as a plain 1px black grid with a white header. Parsing is
   * identical either way; only the presentation switches.
   */
  cd?: boolean;
}) {
  if (!group.context) return null;
  const ctx = dropEchoedListNumbers(group.context);
  // Threaded into every inline blank so the gaps support post-submit review,
  // focus tracking, and footer-navigator scroll — the notes ARE the answer
  // surface for these types (no duplicate items list below).
  const blankOpts = { correctAnswers, registerQuestionRef, setActiveQuestion };
  const looksLikeTable = ctx.includes("|") && ctx.includes("\n");
  // Per-group admin overrides (get9admin) win over the book/category profile.
  const groupLayout = group.layout;
  const notesMode = groupLayout?.notesMode ?? layout.notes.mode;
  const centerFormTitles = true;
  const asAuthored = groupLayout?.asAuthored === true;
  const showBullets = groupLayout?.showBullets !== false;
  const labelColumnBold = layout.table.labelColumnBold;
  // Paper-style group title (e.g. "The nutmeg tree and fruit") — inside the box.
  // Style tokens ([[center lg]]) + **bold** are parsed off so downstream text
  // renders clean; the resolved style is applied at the title render sites.
  const groupTitleStyle = parseStyledTitle(group.title ?? "");
  const groupTitle = groupTitleStyle.text.trim();
  const forceCenterTitle =
    groupLayout?.centerTitle === true || groupTitleStyle.align === "center";

  if (
    group.type === "note_completion" &&
    group.range[0] === 1 && group.range[1] === 8 &&
    ctx.startsWith("DENHAM'S SHIPPING AGENCY\nCustomer Quotation Form\n")
  ) {
    return (
      <DenhamQuotationForm
        group={group}
        answers={answers}
        onAnswer={onAnswer}
        submitted={submitted}
        blankOpts={blankOpts}
      />
    );
  }

  if (
    group.type === "table_completion" &&
    group.range[0] === 26 && group.range[1] === 30 &&
    ctx.startsWith("| Phase | Estimated Cost | Weeks | Number of Test Subjects |") &&
    ctx.includes("5 professional athletes")
  ) {
    return (
      <GyroscopeTestingTable
        group={group}
        answers={answers}
        onAnswer={onAnswer}
        submitted={submitted}
        blankOpts={blankOpts}
      />
    );
  }

  if (
    group.type === "table_completion" &&
    group.range[0] === 24 && group.range[1] === 26 &&
    ctx.startsWith("| | Longboarding | Shortboarding |") &&
    ctx.includes("Board length | up to 3 metres")
  ) {
    return (
      <SurfingFactsTable
        group={group}
        answers={answers}
        onAnswer={onAnswer}
        submitted={submitted}
        blankOpts={blankOpts}
      />
    );
  }

  if (group.type === "note_completion" && ctx.startsWith("Fairview Lake Camping Centre\n")) {
    return (
      <FairviewLakeNotes
        context={ctx}
        group={group}
        answers={answers}
        onAnswer={onAnswer}
        submitted={submitted}
        blankOpts={blankOpts}
      />
    );
  }

  if (group.type === "note_completion" && ctx.startsWith("McFadden’s Travel\n") && ctx.includes("\nCLIENT DETAILS:\n")) {
    return (
      <McFaddenTravelNotes
        context={ctx}
        group={group}
        answers={answers}
        onAnswer={onAnswer}
        submitted={submitted}
        blankOpts={blankOpts}
      />
    );
  }

  if (group.type === "note_completion" && ctx.startsWith("Belluci’s Restaurant\n") && ctx.includes("\nCUSTOMER DETAILS\n")) {
    return (
      <BellucisRestaurantNotes
        context={ctx}
        group={group}
        answers={answers}
        onAnswer={onAnswer}
        submitted={submitted}
        blankOpts={blankOpts}
        layout={layout}
        cd={cd}
      />
    );
  }

  if (group.type === "note_completion" && ctx.startsWith("Conserving Energy at Home\n")) {
    return (
      <ConservingEnergyNotes
        context={ctx}
        group={group}
        answers={answers}
        onAnswer={onAnswer}
        submitted={submitted}
        blankOpts={blankOpts}
      />
    );
  }


  // ─── Flow chart: dedicated step-card layout ──────────────────────────
  if (group.type === "flow_chart_completion") {
    const parsed = parseFlowChartSteps(ctx);
    if (parsed.steps.length >= 1) {
      return (
        <FlowChartBlock
          group={group}
          answers={answers}
          onAnswer={onAnswer}
          submitted={submitted}
          correctAnswers={correctAnswers}
          registerQuestionRef={registerQuestionRef}
          setActiveQuestion={setActiveQuestion}
        />
      );
    }
    // Fall through to plain prose rendering as a safety net.
  }

  if (looksLikeTable) {
    // ── Multi-table split ─────────────────────────────────────────────
    // Pipe blocks separated by a blank line with different column counts
    // are distinct tables on the paper (e.g. 3-col project header above
    // a 2-col activity schedule). Render each as its own bordered table.
    {
      const parts = ctx.split("\n\n");
      if (parts.length >= 2) {
        const colOf = (part: string) => {
          const pl = part.split("\n").filter((l) => l.includes("|"));
          return pl.length === 0
            ? 0
            : Math.max(...pl.map((l) => l.split("|").length));
        };
        const cols = parts.map(colOf);
        const pipeIdx = cols.flatMap((c, i) => (c > 0 ? [i] : []));
        const distinct = new Set(pipeIdx.map((i) => cols[i]));
        if (distinct.size >= 2) {
          const subs: string[] = [];
          let pre: string[] = [];
          for (let i = 0; i < parts.length; i++) {
            if (cols[i] === 0) {
              pre.push(parts[i]);
            } else {
              subs.push([...pre, parts[i]].join("\n\n"));
              pre = [];
            }
          }
          if (pre.length > 0 && subs.length > 0) {
            subs[subs.length - 1] += "\n\n" + pre.join("\n\n");
          }
          if (subs.length >= 2) {
            return (
              <div className="space-y-4">
                {subs.map((sub, si) => (
                  <ContextBlock
                    key={si}
                    group={{ ...group, context: sub }}
                    answers={answers}
                    onAnswer={onAnswer}
                    submitted={submitted}
                    correctAnswers={correctAnswers}
                    registerQuestionRef={registerQuestionRef}
                    setActiveQuestion={setActiveQuestion}
                    layout={layout}
                    cd={cd}
                  />
                ))}
              </div>
            );
          }
        }
      }
    }
    const lines = ctx.split("\n");
    const tableLines: string[] = [];
    /** Non-pipe lines before the first table row (titles, form fields with blanks). */
    const preambleLines: string[] = [];
    /** Non-pipe lines after the table block. */
    const trailingLines: string[] = [];
    let inTable = false;
    for (const line of lines) {
      // Match lines that contain `|` regardless of whether they start with it
      // (Cambridge data uses "Col1 | Col2 | Col3" not "| Col1 | Col2 |" format).
      if (line.includes("|")) {
        inTable = true;
        tableLines.push(line);
      } else if (!inTable) {
        preambleLines.push(line);
      } else {
        trailingLines.push(line);
      }
    }
    /**
     * Parse a pipe-row into cells.
     *
     * Critical: do NOT full-trim then strip a leading `|` — that turns
     * continuation lines `" | The Dutch"` into `["The Dutch"]` (left column),
     * which is why C15 nutmeg bullets spilled into the period column and made
     * the table enormous. Split on `|` first so a leading empty cell is kept.
     *
     * Markdown wrappers (`| A | B |`) still work: leading/trailing empties
     * from outer pipes are dropped when the row has ≥2 real cells.
     */
    const parsePipeRow = (raw: string): string[] => {
      const line = raw.replace(/\r$/, "").replace(/\s+$/, "");
      if (!line.trim()) return [];
      return line.split("|").map((c) => c.trim());
    };
    /** `| a | b |` — outer pipes on both ends, so the end cells are fence. */
    const isFencedRow = (cells: string[]) =>
      cells.length >= 3 && cells[0] === "" && cells[cells.length - 1] === "";
    /**
     * Whether to drop those outer empties is decided across the whole table,
     * never line by line — a continuation row (` | b | c | `, first column
     * empty on purpose) is lexically identical to a fenced one, and reading it
     * as a fence shifts every value one column left. That is the same failure
     * as the C15 nutmeg spill noted above, in its both-ends form: gold-1/test-43
     * rendered "Lecturer: John Smith from the 12___" under LOCATION instead of
     * CONTENT, putting a live exam question in the wrong column.
     *
     * Fencing only ever makes a row *wider*, so: if every row is fenced it is a
     * markdown table and the fence comes off; if the table mixes the two, the
     * unfenced rows state its true width and only the rows overshooting it are
     * fenced.
     */
    const stripTableFence = (rows: string[][]): string[][] => {
      if (rows.length === 0) return rows;
      if (rows.every(isFencedRow)) return rows.map((r) => r.slice(1, -1));
      const freq = new Map<number, number>();
      for (const r of rows) {
        if (!isFencedRow(r)) freq.set(r.length, (freq.get(r.length) ?? 0) + 1);
      }
      let target = Infinity;
      let best = -1;
      for (const [len, n] of freq) {
        if (n > best || (n === best && len < target)) {
          best = n;
          target = len;
        }
      }
      return rows.map((r) =>
        isFencedRow(r) && r.length > target ? r.slice(1, -1) : r,
      );
    };
    const rows = stripTableFence(
      tableLines
        .map(parsePipeRow)
        .filter((r) => r.length > 0 && r.some((c) => c.length > 0)),
    );
    // Skip separator row (e.g. ":---")
    let filtered = rows.filter((r) => !r.every((cell) => /^[:\-| ]+$/.test(cell)));
    // Single-cell rows after multi-column rows are almost always right-column
    // continuations mis-parsed from `| bullet` markdown. Left-pad to col count.
    {
      const colGuess = Math.max(2, ...filtered.map((r) => r.length));
      filtered = filtered.map((r, idx) => {
        if (idx === 0 || r.length !== 1 || colGuess < 2) return r;
        const padded = Array.from({ length: colGuess }, () => "");
        padded[colGuess - 1] = r[0];
        // 2-col period/event: content belongs in column 1 (right), not last of 3+
        if (colGuess === 2) {
          padded[0] = "";
          padded[1] = r[0];
        }
        return padded;
      });
    }
    const cellHasBlank = (c: string) => hasAnswerBlank(c);
    const rowHasBlank = (r: string[]) => r.some(cellHasBlank);

    // Many Cambridge extracts put every row as "Label: value | Label: value"
    // with no separate header row — the first row still has answer blanks.
    // Treating that row as <th> made those blanks unfillable plain text.
    let headerRow: string[] | undefined;
    let bodyRows: string[][] = [];
    if (filtered.length === 0) {
      // fall through
    } else if (filtered.length === 1) {
      // Single pipe-row: not a multi-row table — fall through to prose.
    } else if (!rowHasBlank(filtered[0])) {
      // First row has no blanks. Decide whether it is a true column-header row
      // (Date | Event | Location) or a data row that happens to need no answer
      // (Aim | • to investigate …). A genuine header row's cells are short plain
      // labels; a data row's cells are longer or carry bullet/dash markers.
      const looksLikeHeader =
        filtered[0].every(
          (c) => c.length <= 30 && !/^\s*[•●—–\-]/.test(c),
        ) || !filtered.slice(1).some(rowHasBlank);
      if (looksLikeHeader) {
        headerRow = filtered[0];
        bodyRows = filtered.slice(1);
      } else {
        headerRow = filtered[0].map(() => "");
        bodyRows = filtered;
      }
    } else {
      // First row is data (contains blanks). Prefer labels from "Key: value"
      // cell prefixes shared across rows; otherwise use empty column headers.
      const labelFrom = (cell: string) => {
        const m = cell.match(/^([^:|]+):\s+/);
        return m ? m[1].trim() : "";
      };
      const labels = filtered[0].map(labelFrom);
      const labelsOk =
        labels.length > 0 &&
        labels.every((l) => l.length > 0) &&
        filtered.every(
          (row) =>
            row.length === labels.length &&
            row.every((cell, i) => {
              const lab = labelFrom(cell);
              return lab === labels[i] || lab === "";
            }),
        );
      if (labelsOk) {
        headerRow = labels;
        bodyRows = filtered.map((row) =>
          row.map((cell) => {
            const m = cell.match(/^[^:|]+:\s+(.*)$/);
            return m ? m[1] : cell;
          }),
        );
      } else {
        headerRow = filtered[0].map(() => "");
        bodyRows = filtered;
      }
    }

    // Only render as an HTML table when parsing produced actual data rows.
    // If no body rows exist (e.g. a cross-section diagram that uses "|" as a
    // visual separator, not a real table), fall through to the prose renderer
    // below so blanks still become typed inputs.
    if (headerRow && bodyRows.length > 0) {
      // Cambridge paper tables often encode multi-line cells as extra pipe-rows
      // with an empty first column (continuation of the period/label above):
      //   17th century | Demand for nutmeg… 9_____
      //    | The Dutch
      //    | – put 10_____ on nutmeg…
      // Merge those into one logical row so the left label spans the block
      // (matches the printed grid — not a stack of thin empty-label rows).
      const mergeContinuationRows = (rows: string[][]): string[][] => {
        if (rows.length === 0) return rows;
        const out: string[][] = [];
        for (const row of rows) {
          const first = (row[0] ?? "").trim();
          const isContinuation =
            out.length > 0 &&
            first.length === 0 &&
            row.some((c, i) => i > 0 && String(c ?? "").trim().length > 0);
          if (!isContinuation) {
            out.push([...row]);
            continue;
          }
          const prev = out[out.length - 1];
          const maxLen = Math.max(prev.length, row.length);
          while (prev.length < maxLen) prev.push("");
          const isBulletLine = (s: string) =>
            /^[—–\-•●▪◦]\s+/.test(s.trim());
          for (let i = 0; i < maxLen; i++) {
            const add = String(row[i] ?? "").trim();
            if (!add) continue;
            if (!prev[i]?.trim()) {
              prev[i] = add;
              continue;
            }
            // Paragraph break between prose blocks (demand → "The Dutch",
            // 1770 → 1778); keep tight spacing for bullet lists.
            const lastLine =
              prev[i].split("\n").filter((l) => l.trim()).pop() ?? "";
            const sep =
              !isBulletLine(add) && !isBulletLine(lastLine) ? "\n\n" : "\n";
            prev[i] = `${prev[i]}${sep}${add}`;
          }
        }
        return out;
      };
      bodyRows = mergeContinuationRows(bodyRows);

      // Shared counter across preamble → table → trailing so anonymous blanks
      // and document order stay correct for mixed form+table skeletons
      // (e.g. C8 S1 booking form fields then an events table).
      const sharedCounter = { value: group.range[0] };
      const renderChunk = (text: string) =>
        renderContextWithBlanks(
          text,
          group.range,
          answers,
          onAnswer,
          submitted,
          sharedCounter,
          blankOpts,
        );
      const renderChunkWide = (text: string) =>
        renderContextWithBlanks(
          text,
          group.range,
          answers,
          onAnswer,
          submitted,
          sharedCounter,
          { ...blankOpts, wide: true },
        );
      /**
       * Multi-line table cells (merged continuations / embedded \n): each line
       * is its own block; leading —/–/-/• become paper-style dash bullets.
       */
      const renderTableCell = (cell: string) => {
        const raw = cell.replace(/\r\n/g, "\n");
        const lines = raw.split("\n");
        // Blank-only cell: stretch the input to fill the cell width.
        if (lines.length <= 1 && hasAnswerBlank(raw) && raw.replace(makePlaceholderRe(), "").trim().length === 0) {
          return renderChunkWide(raw);
        }
        if (lines.length <= 1 && !/^\s*[—–\-•●]/.test(raw.trim())) {
          return renderChunk(raw);
        }
        return (
          <div className="space-y-1.5">
            {lines.map((line, li) => {
              const t = line.trim();
              if (!t) {
                return <div key={li} className="h-1.5" aria-hidden />;
              }
              const bullet = t.match(/^([—–\-•●▪◦])\s+(.*)$/);
              if (bullet) {
                const glyph = bullet[1] === "•" || bullet[1] === "●" ? "•" : "–";
                return (
                  <div
                    key={li}
                    className={cn(
                      "flex gap-2 leading-[1.85]",
                      cd ? "text-black" : "text-slate-800 dark:text-slate-200",
                    )}
                  >
                    <span className="shrink-0 select-none" aria-hidden>
                      {glyph}
                    </span>
                    <span className="min-w-0 flex-1">
                      {renderChunk(bullet[2] ?? "")}
                    </span>
                  </div>
                );
              }
              // "The Dutch:" section heads inside a cell
              if (
                !hasAnswerBlank(t) &&
                t.length <= 60 &&
                !/[.!?]$/.test(t) &&
                (/:$/.test(t) || /^[A-Z][^.!?]{0,40}$/.test(t))
              ) {
                return (
                  <div
                    key={li}
                    className="pt-1 font-semibold text-slate-900 dark:text-slate-100 leading-snug first:pt-0"
                  >
                    {t.replace(/:$/, "")}
                  </div>
                );
              }
              return (
                <div key={li} className="leading-[1.85]">
                  {renderChunk(t)}
                </div>
              );
            })}
          </div>
        );
      };
      const showHeader = headerRow.some((c) => c.trim().length > 0);
      // Paper-style tables often put a single title line above the pipe rows
      // (e.g. C18 "Intensive farming versus aeroponic urban farming"). When that
      // preamble is just a short heading with no blanks, fold it into a colspan
      // header row so the border/grid matches the book — not a free-floating label.
      // Prefer explicit `group.title` when present (admin / schema field).
      // Keep raw lines so a single preamble title's [[align size]]/**bold**
      // style can be applied to the spanning header.
      const preambleRawLines = preambleLines.filter(
        (l) => parseStyledTitle(l).text.trim().length > 0,
      );
      const nonEmptyPreamble = preambleRawLines.map((l) =>
        parseStyledTitle(l).text.trim(),
      );
      const preambleSpanningTitle =
        nonEmptyPreamble.length === 1 &&
        nonEmptyPreamble[0].length > 0 &&
        nonEmptyPreamble[0].length <= 100 &&
        !hasAnswerBlank(nonEmptyPreamble[0]) &&
        !nonEmptyPreamble[0].includes("|")
          ? nonEmptyPreamble[0]
          : null;
      const spanningTitle =
        groupTitle ||
        preambleSpanningTitle ||
        null;
      // Style for the spanning header: prefer group.title's, else the preamble.
      const spanningStyle = groupTitle
        ? groupTitleStyle
        : preambleSpanningTitle
          ? parseStyledTitle(preambleRawLines[0])
          : null;
      const colCount = Math.max(
        headerRow.length,
        ...bodyRows.map((r) => r.length),
        1,
      );
      // The player draws one hairline grid in black with a white header row;
      // our default look is the softer slate grid used elsewhere in the app.
      const cellBorder = cd
        ? "border border-black"
        : "border border-slate-300 dark:border-slate-600";
      const cellPad = cd ? "px-3 py-2.5" : "px-3 py-2";
      const headBg = cd ? "bg-white" : "bg-slate-50 dark:bg-slate-800";
      const renderNoteLines = (noteLines: string[], keyPrefix: string) =>
        noteLines.map((rawLine, idx) => {
          if (rawLine.trim().length === 0) {
            return <div key={`${keyPrefix}-sp-${idx}`} className="h-2" aria-hidden />;
          }
          // Peel off leading [[align size]] style tokens (bold ** kept for the
          // existing detection below); apply the align/size to title lines.
          const tok = consumeStyleTokens(rawLine);
          const line = tok.text;
          const tokCls = styledTitleClass({ align: tok.align, size: tok.size });
          const titleMatch = /^\*\*(.*?)\*\*$/.exec(line.trim());
          if (titleMatch && !hasAnswerBlank(line)) {
            // A bold line before the grid is the handout's main title. A bold
            // line after it starts a new notes section (for example "Final
            // notes") and follows the paper's left-aligned section-heading
            // treatment instead of looking like a second main title.
            const isMainTableTitle = keyPrefix === "pre";
            return (
              <p
                key={`${keyPrefix}-title-${idx}`}
                className={cn(
                  cd
                    ? isMainTableTitle
                      ? "mb-2 text-center text-[17px] font-bold text-black"
                      : "mt-4 mb-1 text-left text-[17px] font-bold text-black"
                    : isMainTableTitle
                      ? "px-4 pt-3 pb-1 text-center text-sm font-bold text-slate-900 dark:text-slate-100"
                      : "px-4 pt-3 pb-1 text-left text-sm font-bold text-slate-900 dark:text-slate-100",
                  tokCls,
                )}
              >
                {titleMatch[1]}
              </p>
            );
          }
          if (hasAnswerBlank(line)) {
            return (
              <div key={`${keyPrefix}-${idx}`} className={cd ? "text-left leading-[26px] text-[16px] text-black" : "px-4 pt-2 text-left leading-[2.4] text-sm text-slate-800 dark:text-slate-200"}>
                {renderChunk(line)}
              </div>
            );
          }
          // Plain one-line table title (e.g. "Shopping", "A typical 45-minute…")
          // — only when not already rendered as a colspan header row.
          const plain = line.replace(/\*\*/g, "").trim();
          const nonEmpty = noteLines.filter((l) => l.trim().length > 0);
          const isTableTitle =
            keyPrefix === "pre" &&
            !spanningTitle &&
            plain.length > 0 &&
            plain.length <= 80 &&
            !plain.includes("|") &&
            nonEmpty.length <= 2;
          if (isTableTitle) {
            return (
              <p
                key={`${keyPrefix}-title-${idx}`}
                className={cn(cd ? "mb-2 text-center text-[17px] font-bold text-black" : "text-sm font-bold text-center text-slate-900 dark:text-slate-100 px-4 pt-3 pb-1.5", tokCls)}
              >
                {plain}
              </p>
            );
          }
          if (
            keyPrefix === "pre" &&
            spanningTitle &&
            // When title comes from group.title, still skip a preamble line
            // that duplicates it; otherwise skip all pre if it was the source.
            (preambleSpanningTitle
              ? true
              : plain.toLowerCase() === spanningTitle.toLowerCase())
          ) {
            // Title consumed by colspan row — skip residual preamble lines.
            return null;
          }
          return (
            <p key={`${keyPrefix}-${idx}`} className={cn(cd ? "mb-1.5 text-left text-[16px] font-bold leading-[22px] text-black whitespace-pre-line" : "text-left text-xs leading-relaxed text-slate-600 dark:text-slate-400 whitespace-pre-line px-4 pt-2 font-semibold first:pt-3", tokCls)}>
              {plain}
            </p>
          );
        });
      return (
        <div
          className={
            cd
              ? "bg-white space-y-0"
              : "border border-slate-800 bg-white space-y-0 overflow-hidden"
          }
        >
          {/* Preamble form lines still show when title is group.title only;
              skip entirely when the sole preamble line *is* the colspan title. */}
          {!preambleSpanningTitle && renderNoteLines(preambleLines, "pre")}
          <div className="overflow-x-auto">
            <table
              className={cn(
                "border-collapse",
                cd
                  ? colCount >= 3
                    ? "w-full min-w-[56rem] text-left text-[16px]"
                    : "w-auto min-w-[min(100%,44rem)] text-left text-[16px]"
                  : "w-full text-left text-sm",
              )}
            >
              {(spanningTitle || showHeader) && (
                <thead>
                  {spanningTitle && (
                    <tr>
                      <th
                        colSpan={colCount}
                        className={cn(
                          cellBorder,
                          cellPad,
                          cd
                            ? "text-center text-[17px] font-bold text-black bg-white"
                            : "text-center font-bold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900",
                          spanningStyle && styledTitleClass({ ...spanningStyle, align: "center" }),
                        )}
                      >
                        {spanningTitle}
                      </th>
                    </tr>
                  )}
                  {showHeader && (
                    <tr className={cd ? undefined : "border-b border-slate-800"}>
                      {headerRow.map((c, i) => (
                        <th
                          key={i}
                          className={cn(
                            cellBorder,
                            cellPad,
                            headBg,
                            "text-left font-bold",
                            cd ? "text-black" : "text-slate-900 dark:text-slate-100",
                          )}
                        >
                          {c.replace(/\*\*/g, "")}
                        </th>
                      ))}
                    </tr>
                  )}
                </thead>
              )}
              <tbody>
                {/* Label-column tables (e.g. period/event, Hadza notes): first cell
                    is ALWAYS a plain row title with no blank in every row. If any
                    row has a blank in col 0 (e.g. Action/Aim geo-engineering table)
                    this is an equal-column table — no narrow first-column constraint. */}
                {(() => {
                  // The first column is set bold only when it is the table's
                  // row headings — no heading of its own above it ("" | Number
                  // of days | …), or no header row at all. Under a header such
                  // as "Date" or "Name of Health Centre" it is a column of
                  // data like the rest, and bolding it made every date, name
                  // and duration in the corpus shout.
                  const firstColumnIsRowHeads =
                    !showHeader || (headerRow[0] ?? "").trim().length === 0;
                  const isLabelTable =
                    labelColumnBold &&
                    bodyRows.every((r) => r.length >= 2 && !cellHasBlank(r[0])) &&
                    bodyRows.some(
                      (r) =>
                        r.slice(1).some(cellHasBlank) ||
                        r.slice(1).some((c) => c.includes("\n")),
                    );
                  const shadeLabelTable =
                    isLabelTable && notesMode !== "official" && !cd;
                  return bodyRows.map((row, ri) => {
                    // Always render `colCount` cells so rows under a spanning title
                    // stay aligned even when the last cell is empty (C18 Sale column).
                    const cells = [...row];
                    while (cells.length < colCount) cells.push("");
                    return (
                    <tr
                      key={ri}
                      className="bg-white dark:bg-slate-900"
                    >
                      {cells.map((cell, ci) => (
                        <td
                          key={ci}
                          className={cn(
                            cellBorder,
                            cellPad,
                            "align-top text-[16px] font-normal",
                            // The player's ink is black; slate read as a
                            // faintly blue table beside black notes.
                            cd ? "text-black" : "text-slate-800 dark:text-slate-200",
                            cd ? "leading-[24px]" : "leading-[1.7]",
                            isLabelTable &&
                              ci === 0 &&
                              (cd
                                ? cn(
                                    "whitespace-nowrap text-black",
                                    firstColumnIsRowHeads && "font-bold",
                                  )
                                : "w-[22%] min-w-[5.5rem] max-w-[9rem]"),
                            shadeLabelTable &&
                              isLabelTable &&
                              ci === 0 &&
                              "bg-slate-100/90 dark:bg-slate-800/70 font-semibold",
                          )}
                        >
                          {isLabelTable && ci === 0 && !cellHasBlank(cell) ? (
                            <span
                              className={
                                shadeLabelTable || (cd && firstColumnIsRowHeads)
                                  ? "font-bold"
                                  : undefined
                              }
                            >
                              {cell.replace(/\*\*/g, "")}
                            </span>
                          ) : /^\*\*(.*?)\*\*$/.test(cell.trim()) && !cellHasBlank(cell) ? (
                            <span className="font-semibold">{cell.trim().replace(/^\*\*|\*\*$/g, "")}</span>
                          ) : cell.trim().length === 0 || /^[—–-]$/.test(cell.trim()) ? null : (
                            renderTableCell(cell)
                          )}
                        </td>
                      ))}
                    </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
          {renderNoteLines(trailingLines, "trail")}
        </div>
      );
    }
  }

  // ─── Form handouts: two-column label / value grid ────────────────────
  // "Complete the form below" prints as a label column and a value column, and
  // a value that wraps ("the Student Union / 4_____ Street / First floor…")
  // stays under the value column. Running these through the note normalizer
  // turned longer fields into section headers plus `•` bullets, which is not
  // what the paper — or the real player — shows.
  const isFormHandout =
    group.type === "form_completion" ||
    /complete the form below/i.test(group.instructions ?? "");
  if (isFormHandout) {
    const formRows = parseFormContext(ctx);
    if (formRows && formRows.some((r) => r.kind === "field")) {
      return (
        <FormBlock
          rows={formRows}
          group={group}
          answers={answers}
          onAnswer={onAnswer}
          submitted={submitted}
          blankOpts={blankOpts}
          cd={cd}
          groupTitle={groupTitle}
          groupTitleStyle={groupTitleStyle}
          forceCenterTitle={forceCenterTitle}
          centerFormTitles={centerFormTitles}
        />
      );
    }
  }

  const lineHasBlank = (l: string) => hasAnswerBlank(l);

  // Notes keep a line-by-line form (labels + gaps). Summaries are continuous
  // prose — OCR soft-wraps used to be treated as hard lines, which made short
  // fragments ("The", "by some") render as bold section headers mid-sentence.
  const isNoteType = group.type === "note_completion" || group.type === "form_completion";
  // Computer-delivered notes: restore flattened "Label: phrase 1_____ …" extracts
  // into section headers + bullets so the handout matches the paper / Inspera look.
  // Admin `layout.asAuthored` opts out when the JSON already matches the paper.
  const noteCtx =
    cd && isNoteType && !asAuthored ? normalizeFlattenedNoteContext(ctx) : ctx;
  const lines = noteCtx.split("\n");
  const firstContentLine = lines.find((line) => line.trim().length > 0)?.trim() ?? "";
  const hasContextTitle =
    !groupTitle &&
    /^\*\*(.*?)\*\*$/.test(firstContentLine) &&
    !hasAnswerBlank(firstContentLine);
  // Numbered sentence lists often omit the period ("9 By using…") — treat bare
  // 1–2 digit Q labels the same as "9." / "9)" so each item stays on its line.
  const hasListMarkers = lines.some(
    (l) =>
      /^\s*[•\-–—]/.test(l) ||
      /^\s*\d+[.)]\s/.test(l) ||
      /^\s*\d{1,2}\s+[A-Za-z(]/.test(l),
  );
  // Line-by-line only for real notes (or list-shaped summaries).
  const isStructured = isNoteType || hasListMarkers;

  if (isStructured) {
    const proseCounter = { value: group.range[0] };

    // ─── Shared helpers ────────────────────────────────────────────────
    const nextNonEmpty = (from: number): string | null => {
      for (let j = from + 1; j < lines.length; j++) {
        const t = lines[j]?.trim() ?? "";
        if (t.length > 0) return t;
      }
      return null;
    };

    let firstContentIdx = -1;
    for (let j = 0; j < lines.length; j++) {
      if ((lines[j]?.trim() ?? "").length > 0) {
        firstContentIdx = j;
        break;
      }
    }

    const isBulletLine = (t: string) =>
      /^[•●○▪◦\-–—]\s+/.test(t) || /^\d+[.)]\s+/.test(t) || /^[—–]\s+/.test(t);

    /**
     * Official Cambridge paper style only (gated by layout.notes.mode).
     * Markup/plain families skip this so ZIM forms are not auto-headered.
     */
    const isOfficialSectionHeader = (trimmed: string, i: number): boolean => {
      if (notesMode !== "official" && !cd) return false;
      if (!trimmed || lineHasBlank(lines[i] ?? "") || isBulletLine(trimmed)) {
        return false;
      }
      if (/^\*\*.*\*\*$/.test(trimmed)) return false;
      if (/^[^:]{1,40}:\s+\S/.test(trimmed) && !/:\s*$/.test(trimmed)) {
        return false;
      }
      if (/:\s*$/.test(trimmed) && trimmed.length < 55) return true;
      if (trimmed.length > 80 || /[.!]$/.test(trimmed)) return false;
      const nxt = nextNonEmpty(i);
      // Cambridge heads sections with a question as readily as with a noun
      // phrase — "What is maple syrup?" (C17 T4) prints bold on the paper.
      // Require a bullet underneath so a question inside prose stays prose.
      if (/\?$/.test(trimmed) && !(nxt && isBulletLine(nxt))) return false;
      if (nxt && isBulletLine(nxt)) return true;
      // Paper stacks often go "Regular activities" → "Beach" → bullets. The middle
      // line is a section head even though the next line is not yet a bullet.
      if (
        trimmed.length <= 48 &&
        nxt &&
        !lineHasBlank(nxt) &&
        !isBulletLine(nxt) &&
        nxt.length <= 48 &&
        !/[.!?]$/.test(nxt)
      ) {
        for (let j = i + 1; j < Math.min(lines.length, i + 5); j++) {
          const t = lines[j]?.trim() ?? "";
          if (!t) continue;
          if (isBulletLine(t)) return true;
          if (lineHasBlank(t)) break;
        }
      }
      // A sentence that runs on into the next line (which opens with a gap or a
      // lower-case word) is not a heading — bolding it split one sentence in two.
      const runsOn =
        !!nxt &&
        (/^[a-z]/.test(nxt) || /^\d{0,2}\s*_{3,}/.test(nxt) || DANGLING_WORD.test(trimmed));
      if (i === firstContentIdx && trimmed.length <= 80 && !runsOn) return true;
      // Bullet-free handouts (Cambridge 12 T1 "Collaboration" / "Creativity")
      // head each section with a short line of its own after a blank line, and
      // the notes beneath are full sentences — there is no bullet to key off.
      // Sentences are already excluded above by the terminal-punctuation and
      // answer-blank guards, so a short unpunctuated line here is a heading.
      // No colon: a trailing-colon head is already handled above, and a
      // `Label: value` form row (including `**Phone number:** 875934`) must
      // keep its two-column treatment rather than bolding into a heading.
      const prevBlank = !(lines[i - 1] ?? "").trim();
      if (
        prevBlank &&
        !!nxt &&
        trimmed.length <= 48 &&
        !trimmed.includes(":") &&
        !runsOn
      ) {
        return true;
      }
      return false;
    };

    /** Markup-mode: trailing-colon section lines only (no plain auto-titles). */
    const isMarkupColonHeader = (trimmed: string, i: number): boolean => {
      if (notesMode !== "markup") return false;
      if (!trimmed || lineHasBlank(lines[i] ?? "") || isBulletLine(trimmed)) {
        return false;
      }
      return (
        /:\s*$/.test(trimmed) &&
        trimmed.length < 80 &&
        group.type === "note_completion"
      );
    };

    const useBulletLayout = notesMode === "official" || notesMode === "markup";
    // Hide glyphs only — keep bullet-row indent so blanks don't shift.
    const hideBullets = !showBullets;
    const groupTitleNorm = groupTitle.toLowerCase();
    // Paper-style centered titles need a bounded notes column. Centering a short
    // title in the full CD pane (~1100px) parks it mid-screen while bullets and
    // section heads stay left — looks "not quite center" / shifted right.
    const paperTitleColumn =
      groupLayout?.centerTitle === true ||
      groupTitleStyle.align === "center" ||
      (cd && hasContextTitle);

    // Row rhythm. The player sets notes solid at 16/24 — one bullet every 24px,
    // with the 23px answer box riding inside the line. Our own look breathes.
    const rowLead = cd ? "leading-[24px]" : "leading-[2.4]";
    const bulletLead = cd ? "leading-[24px]" : "leading-[2.35]";
    // The player prints notes in pure black; our default surface is slate.
    const rowInk = cd ? "text-black" : "text-slate-800 dark:text-slate-200";

    // Answer boxes only line up while every value starts with its gap. A row
    // like "Meeting place: in the 8_____" pushes its box right and the column
    // goes ragged, so give lead-ins their own track sized to the widest one in
    // this block — every row then shares it and the boxes share an x.
    // Decided per block, not per row: a mix of 2- and 3-column rows would be
    // just as ragged. Blocks with a long lead-in ("never officially") keep the
    // inline layout, since reserving that much gutter looks worse than the drift.
    const leadIns = lines.flatMap((line) => {
      const m = line.trim().match(/^([^:]{1,40}:)(\s+.*)$/);
      const rest = m?.[2];
      if (!rest || !isShortFormFieldRest(rest.trim())) return [];
      return [formFieldLeadIn(rest)];
    });
    const widestLeadIn = leadIns.reduce((w, l) => Math.max(w, l.length), 0);
    const leadInCh =
      cd && widestLeadIn > 0 && widestLeadIn <= MAX_LEAD_IN ? widestLeadIn : 0;

    return (
      <div
        className={cn(
          cd
            ? "bg-white text-[16px] text-black"
            : "border border-slate-800 bg-white text-sm text-foreground overflow-hidden",
          paperTitleColumn && (cd ? "w-full max-w-[42rem]" : "max-w-[42rem]"),
        )}
      >
        {/* Paper title inside the notes frame (not under the instructions). */}
        {groupTitle ? (
          cd ? (
            <h5
              className={cn(
                "mb-3 w-full text-[17px] font-bold text-black",
                // Center main handout titles consistently across tests.
                // flex+justify-center avoids text-align inheritance quirks in the CD pane.
                forceCenterTitle && "flex justify-center text-center",
                styledTitleClass(groupTitleStyle),
              )}
            >
              {groupTitle}
            </h5>
          ) : (
            <div className="border-b border-slate-800 bg-slate-50 px-5 py-2.5">
              <h5
                className={cn(
                  "w-full text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100",
                  forceCenterTitle || centerFormTitles
                    ? "flex justify-center text-center"
                    : "text-left",
                  styledTitleClass(groupTitleStyle),
                )}
              >
                {groupTitle}
              </h5>
            </div>
          )
        ) : null}
        <div className={cd ? "space-y-0" : "px-5 py-4 space-y-0"}>
          {lines.map((line, i) => {
            if (line.trim().length === 0) {
              // `note-gap`: a heading straight after a blank line takes a
              // smaller top margin — the blank line already separates it, and
              // the two stacked into a ~44px hole under the handout title.
              return <div key={i} className={cd ? "note-gap h-3" : "h-2.5"} aria-hidden />;
            }
            const trimmed = line.trim();
            // Skip a context line that merely repeats group.title.
            if (
              groupTitleNorm &&
              trimmed.replace(/\*\*/g, "").trim().toLowerCase() === groupTitleNorm
            ) {
              return null;
            }
            const indent = line.match(/^(\s*)/)?.[1]?.length ?? 0;
            const treatAsBulletRow = useBulletLayout || hideBullets;
            const isSubBullet =
              treatAsBulletRow &&
              indent >= 2 &&
              (/^[—–\-•]/.test(trimmed) || isBulletLine(trimmed));

            // **title** (whole line) — all modes
            const titleMatch = /^\*\*(.*?)\*\*$/.exec(trimmed);
            if (titleMatch && !lineHasBlank(line) && !titleMatch[1].endsWith(":")) {
              const titleText = titleMatch[1];
              const centerTitle = i === firstContentIdx && !groupTitle;
              return (
                <div
                  key={i}
                  className={
                    cd
                      ? cn("mt-5 mb-0.5 font-bold text-black first:mt-0 [.note-gap+&]:mt-2", centerTitle && "text-center")
                      : centerTitle
                        ? "font-bold text-center text-slate-900 dark:text-slate-100 mt-2 mb-0.5"
                        : "font-bold text-slate-900 dark:text-slate-100 mt-3 mb-0.5 first:mt-0"
                  }
                >
                  {titleText}
                </div>
              );
            }

            // **label:** rest — all modes
            const boldLabelMatch = /^\*\*(.*?:)\s*\*\*(.*)$/.exec(trimmed);
            if (boldLabelMatch) {
              const label = boldLabelMatch[1];
              const rest = boldLabelMatch[2];
              if (!rest.trim() && !lineHasBlank(line)) {
                return (
                  <div
                    key={i}
                    className={cn(
                      "mt-2.5 mb-0.5 first:mt-0",
                      cd
                        ? "font-bold text-black"
                        : "font-semibold text-slate-900 dark:text-slate-100",
                    )}
                  >
                    {label}
                  </div>
                );
              }
              return (
                <div key={i} className={cn(rowLead, rowInk)}>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {label}
                  </span>
                  {renderContextWithBlanks(
                    rest,
                    group.range,
                    answers,
                    onAnswer,
                    submitted,
                    proseCounter,
                    blankOpts,
                  )}
                </div>
              );
            }

            // [[space]] — explicit one-line gap placed by the admin
            if (trimmed === "[[space]]") {
              return <div key={i} className="h-[22px]" aria-hidden />;
            }

            // [[sub]]Label — smaller, non-bold sub-label set by the admin
            const subHeader = /^\[\[sub\]\]\s*(.*?):?\s*$/.exec(trimmed);
            if (subHeader) {
              const subText = subHeader[1].trim();
              return (
                <div
                  key={i}
                  className={cn(
                    cd
                      ? "mt-0 mb-0 text-[14px] leading-[22px] text-black"
                      : "text-slate-800 dark:text-slate-200 mt-0 mb-0 text-[14px]",
                  )}
                >
                  {subText}
                </div>
              );
            }

            // Official auto titles / section headers (Cambridge family only)
            if (isOfficialSectionHeader(trimmed, i)) {
              // When group.title already fills the paper main heading, the first
              // context line is a section subhead (e.g. "Description of a nutmeg tree").
              const isMainTitle = i === firstContentIdx && !groupTitle;
              // Honor [[center]] / **bold** tokens on the first context line.
              const lineStyle = isMainTitle
                ? parseStyledTitle(trimmed)
                : null;
              const text = (lineStyle?.text ?? trimmed.replace(/^\*\*|\*\*$/g, "")).trim();
              const center =
                isMainTitle &&
                (forceCenterTitle ||
                  lineStyle?.align === "center" ||
                  (centerFormTitles &&
                    (group.type === "form_completion" ||
                      (text === text.toUpperCase() && /[A-Z]/.test(text)))));
              return (
                <div
                  key={i}
                  className={cn(
                    cd
                      ? isMainTitle
                        ? cn(
                            "mb-3 w-full text-[17px] font-bold text-black",
                            // Full-width flex centering — text-center alone can look
                            // shifted in the CD scroll pane next to indented bullets.
                            center && "flex justify-center text-center",
                          )
                        : "mt-5 mb-0.5 font-bold text-black first:mt-0 [.note-gap+&]:mt-2"
                      : center
                        ? "flex w-full justify-center font-bold text-center text-slate-900 dark:text-slate-100 mt-1 mb-1 tracking-tight"
                        : isMainTitle
                          ? "font-bold text-slate-900 dark:text-slate-100 mt-0 mb-1 text-[17px] tracking-tight"
                          : "font-semibold text-slate-900 dark:text-slate-100 mt-3 mb-0.5 first:mt-0",
                    lineStyle ? styledTitleClass({ ...lineStyle, align: center ? "center" : lineStyle.align }) : null,
                  )}
                >
                  {text}
                </div>
              );
            }

            // Markup-mode colon headers only
            if (isMarkupColonHeader(trimmed, i)) {
              return (
                <div
                  key={i}
                  className="font-semibold text-slate-900 dark:text-slate-100 mt-3 mb-0.5 first:mt-0"
                >
                  {trimmed}
                </div>
              );
            }

            // Bullet / sub-bullet rows (official + markup; plain keeps inline • text
            // unless showBullets is off — then strip the glyph but keep indent).
            if (treatAsBulletRow && (isBulletLine(trimmed) || isSubBullet)) {
              const bulletMatch = trimmed.match(
                /^([•●○▪◦]|[-–—]|\d+[.)])\s+(.*)$/,
              );
              const marker = bulletMatch?.[1] ?? "•";
              const body = bulletMatch?.[2] ?? trimmed;
              const labelSplit = body.match(/^([^:]{1,48}:)(\s+.*)?$/);
              const displayMarker = cd && !asAuthored
                ? /^\d+[.)]$/.test(marker)
                  ? marker
                  : isSubBullet
                    ? "–"
                    : "•"
                : marker === "-" || marker === "–" || marker === "—"
                  ? "–"
                  : marker;
              return (
                <div
                  key={i}
                  style={
                    asAuthored && indent > 0
                      ? { paddingLeft: (cd ? 34 : 4) + indent * 5 }
                      : undefined
                  }
                  className={cn(
                    "flex gap-2",
                    bulletLead,
                    cd
                      ? isSubBullet
                        ? "pl-[54px] text-black"
                        : "pl-[34px] text-black"
                      : isSubBullet
                        ? "pl-7 text-slate-800 dark:text-slate-200"
                        : "pl-1 text-slate-800 dark:text-slate-200",
                  )}
                >
                  <span
                    className={cn(
                      "shrink-0 w-4 select-none",
                      hideBullets && "invisible",
                      cd
                        ? "text-black"
                        : "text-center text-slate-500 dark:text-slate-400",
                    )}
                    aria-hidden
                  >
                    {displayMarker}
                  </span>
                  <span className="min-w-0 flex-1">
                    {labelSplit && !lineHasBlank(labelSplit[1] ?? "") ? (
                      <>
                        <span
                          className={
                            cd
                              ? "font-medium text-black"
                              : "font-bold text-slate-900 dark:text-slate-100"
                          }
                        >
                          {labelSplit[1]}
                        </span>
                        {renderContextWithBlanks(
                          labelSplit[2] ?? "",
                          group.range,
                          answers,
                          onAnswer,
                          submitted,
                          proseCounter,
                          blankOpts,
                        )}
                      </>
                    ) : (
                      renderContextWithBlanks(
                        body,
                        group.range,
                        answers,
                        onAnswer,
                        submitted,
                        proseCounter,
                        blankOpts,
                      )
                    )}
                  </span>
                </div>
              );
            }

            // table_completion non-pipe fallback headers
            if (
              group.type === "table_completion" &&
              !lineHasBlank(line) &&
              trimmed.length < 60 &&
              notesMode !== "plain"
            ) {
              return (
                <div
                  key={i}
                  className="font-semibold text-slate-900 dark:text-slate-100 mt-3 mb-0.5 first:mt-0"
                >
                  {trimmed.replace(/\*\*/g, "")}
                </div>
              );
            }

            // Form field "Label: 1_____" — mild label emphasis outside plain mode.
            // On CD, short fields get a two-column grid so the 144px boxes line up
            // instead of starting wherever each label ends.
            const fieldMatch = trimmed.match(/^([^:]{1,40}:)(\s+.*)$/);
            if (
              notesMode !== "plain" &&
              fieldMatch &&
              lineHasBlank(fieldMatch[2] ?? "")
            ) {
              const rest = fieldMatch[2] ?? "";
              const alignCd = cd && isShortFormFieldRest(rest.trim());
              // Split the lead-in off so it can sit in its own track; what is
              // left still starts with the gap, keeping proseCounter in step.
              const lead = alignCd && leadInCh ? formFieldLeadIn(rest) : "";
              const value = lead ? rest.slice(rest.indexOf(lead) + lead.length) : rest;
              return (
                <div
                  key={i}
                  className={cn(rowLead, rowInk, alignCd && "grid items-center gap-x-3")}
                  style={
                    alignCd
                      ? {
                          gridTemplateColumns: leadInCh
                            ? `minmax(9rem,16rem) calc(${leadInCh}ch + 0.25rem) 1fr`
                            : "minmax(9rem,16rem) 1fr",
                        }
                      : undefined
                  }
                >
                  <span
                    className={
                      cd
                        ? "text-black"
                        : "font-medium text-slate-900 dark:text-slate-100"
                    }
                  >
                    {fieldMatch[1]}
                  </span>
                  {alignCd && leadInCh ? (
                    <span className="whitespace-nowrap text-right">{lead}</span>
                  ) : null}
                  <span className={alignCd ? "min-w-0" : undefined}>
                    {renderContextWithBlanks(
                      value,
                      group.range,
                      answers,
                      onAnswer,
                      submitted,
                      proseCounter,
                      blankOpts,
                    )}
                  </span>
                </div>
              );
            }

            if (indent >= 2 && !isBulletLine(trimmed)) {
              return (
                <div
                  key={i}
                  className={cn(
                    bulletLead,
                    cd
                      ? indent >= 4
                        ? "pl-[72px] text-black"
                        : "flex gap-2 pl-[34px] text-black"
                      : "flex gap-2 pl-1 text-slate-800 dark:text-slate-200",
                  )}
                >
                  {!(cd && indent >= 4) && (
                    <span className="shrink-0 w-4 invisible" aria-hidden>
                      •
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    {renderContextWithBlanks(
                      trimmed,
                      group.range,
                      answers,
                      onAnswer,
                      submitted,
                      proseCounter,
                      blankOpts,
                    )}
                  </span>
                </div>
              );
            }

            return (
              <div key={i} className={cn(rowLead, rowInk)}>
                {renderContextWithBlanks(
                  line,
                  group.range,
                  answers,
                  onAnswer,
                  submitted,
                  proseCounter,
                  blankOpts,
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Flowing prose (summary_completion + plain table fallbacks): soft-wrapped
  // source lines are joined with a space. Double newlines stay as paragraphs.
  // …unless the lines are fields — "Day of arrival: TIM - Sunday / JANE - 21"
  // — where each line is a row of the handout, not a wrapped sentence. Joined,
  // a five-row comparison read as one unbroken paragraph of labels.
  const contentLines = ctx.split("\n").filter((l) => l.trim().length > 0);
  const fieldLines = contentLines.filter((l) => /^[^:\n]{1,40}:\s+\S/.test(l.trim()));
  // Sentence completion is a list too: one sentence per line on the paper.
  const sentenceList = group.type === "sentence_completion" && contentLines.length >= 2;
  const keepLines =
    sentenceList ||
    (contentLines.length >= 3 && fieldLines.length * 2 >= contentLines.length);
  const paragraphs = (keepLines ? contentLines : ctx.split(/\n\s*\n/))
    .map((p) => p.split("\n").join(" ").replace(/ {2,}/g, " ").trim())
    .filter(Boolean);
  const proseBlocks =
    paragraphs.length > 0
      ? paragraphs
      : [lines.join(" ").replace(/ {2,}/g, " ").trim()];
  // Explicit group.title wins (paper heading inside the summary box).
  // Tier 1: explicit \n\n separator in the data → first block with no blank is a title.
  let titleBlock: string | null = groupTitle || null;
  // Style applies only when the title came from group.title (styled source).
  const titleBlockStyle = groupTitle ? groupTitleStyle : null;
  let contentBlocks = proseBlocks;
  if (!titleBlock && proseBlocks.length > 1 && !hasAnswerBlank(proseBlocks[0])) {
    titleBlock = proseBlocks[0];
    contentBlocks = proseBlocks.slice(1);
  } else if (
    titleBlock &&
    contentBlocks.length > 0 &&
    contentBlocks[0].replace(/\*\*/g, "").trim().toLowerCase() ===
      titleBlock.toLowerCase()
  ) {
    // Drop a duplicated first line that restates the group title.
    contentBlocks = contentBlocks.slice(1);
  }

  // Tier 2: inline title without separator (legacy data). For summary_completion,
  // detect a heading phrase at the start of the single prose block that ends right
  // before a capital letter beginning the actual prose sentence.
  // Handles two patterns:
  //   question title:   "Is streaming effective? According to…"
  //   noun-phrase title: "Ancient Rome and piracy Piracy was…"
  if (
    !titleBlock &&
    group.type === "summary_completion" &&
    proseBlocks.length === 1
  ) {
    const block = proseBlocks[0];
    // The first item's prompt is the first sentence of the prose, so where it
    // starts is where the title ends — "Looking for Asian honey bees | Birds
    // called Rainbow Bee Eaters…". The capital-letter guess below stopped at
    // the first capital and printed "Looking for" as the title.
    const opening = (group.items[0]?.prompt ?? "")
      .split(/\d{0,2}_{3,}/)[0]
      .trim()
      .split(/\s+/)
      .slice(0, 4)
      .join(" ");
    // Only a prompt that opens a sentence marks the boundary; one lifted from
    // the middle ("originally drew it for a…") would cut the first sentence in
    // half and print its front as the title.
    const openingAt =
      opening.split(" ").length >= 3 && /^[A-Z]/.test(opening) ? block.indexOf(opening) : -1;
    const lead = openingAt > 0 ? block.slice(0, openingAt).trim() : "";
    if (lead && lead.length <= 70 && !/[.!]$/.test(lead) && !hasAnswerBlank(lead)) {
      titleBlock = lead;
      contentBlocks = [block.slice(openingAt)];
    } else if (openingAt !== 0) {
      const m =
        /^([A-Z][^!\n]*?[?!])\s+(?=[A-Z])/.exec(block) ||
        /^([A-Z][^.!?\n]{10,60}?)\s+(?=[A-Z])/.exec(block);
      // "The architects who designed the | London Eye…" is one sentence, not a
      // title and a sentence: a heading does not stop on "the".
      if (m && !hasAnswerBlank(m[1]) && !DANGLING_WORD.test(m[1])) {
        titleBlock = m[1];
        contentBlocks = [block.slice(m[0].length)];
      }
    }
  }
  // One counter across all paragraphs so bare `_____` blanks stay sequential.
  const proseCounter = { value: group.range[0] };
  return (
    <div
      className={
        cd
          ? "bg-white text-[16px] text-black"
          : "border border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm text-foreground"
      }
    >
      {titleBlock && (
        cd ? (
          <h5
            className={cn(
              "mb-3 text-center text-[17px] font-bold text-black",
              titleBlockStyle && styledTitleClass({ ...titleBlockStyle, align: "center" }),
            )}
          >
            {titleBlock}
          </h5>
        ) : (
          <div className="border-b border-slate-200 px-5 pt-3 pb-2">
            <h5 className={cn("font-bold text-center text-slate-900", titleBlockStyle && styledTitleClass({ ...titleBlockStyle, align: "center" }))}>{titleBlock}</h5>
          </div>
        )
      )}
      <div className={cd ? (keepLines && !sentenceList ? "space-y-1" : "space-y-3") : "px-5 py-4 space-y-3"}>
        {contentBlocks.map((proseText, i) => {
          // Section subheadings (e.g. "Military Adoption") in a summary/notes
          // skeleton render bold, like real IELTS papers. A block is a heading
          // when it has no answer blank, is short, and isn't a full sentence.
          const heading = proseText.replace(/\*\*/g, "").trim();
          const isSubheading =
            !hasAnswerBlank(proseText) &&
            heading.length > 0 &&
            heading.split(/\s+/).length <= 8 &&
            !/[.!?]$/.test(heading) &&
            /^[A-Z0-9]/.test(heading);
          if (isSubheading) {
            return (
              <h6
                key={i}
                className="font-bold text-slate-900 dark:text-slate-100 pt-1 first:pt-0"
              >
                {heading}
              </h6>
            );
          }
          return (
            <p
              key={i}
              className={cn(
                cd ? "leading-[28px] text-black" : "leading-[2.6] text-slate-800 dark:text-slate-200",
              )}
            >
              {renderContextWithBlanks(
                proseText,
                group.range,
                answers,
                onAnswer,
                submitted,
                proseCounter,
                blankOpts,
              )}
            </p>
          );
        })}
      </div>
    </div>
  );
}
