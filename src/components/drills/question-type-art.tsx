/**
 * The Reading and Listening type cards' archetypes.
 *
 * The Writing and Speaking hubs lead each card with a miniature of the thing
 * the drill actually deals (`productive/type-preview.tsx`,
 * `productive/speaking-preview.tsx`); Reading and Listening still led with a
 * Phosphor-style glyph in a 36px tile, so twelve cards carried near-identical
 * marks — a `CheckSquare` for both three-way types, the same `StickyNote` for
 * form and note completion, the same `ImageIcon` for map and diagram — and the
 * grid could only be read by its headings.
 *
 * What a question type has, that a glyph cannot show, is a *shape on the
 * page*: a table with one cell missing, a flow chart with one box to fill,
 * three options with one circle marked, two columns joined by a line. That
 * shape is what a candidate recognises on the real paper before they have
 * read a word of it, so it is what the card draws.
 *
 * Three rules, the same ones the Writing archetypes are drawn under:
 *
 * **Archetypes, not real drills.** The corpus lives in Neon and in the
 * Cambridge JSON; the hub is a client component, so a thumbnail drawn from
 * live content would ship the corpus to the browser. It would also lie — a
 * card drawn from one drill promises a handout the next one may not deal.
 *
 * **Accent marks the answer.** Green is always the part the reader supplies:
 * the blank, the chosen option, the joined ending. Everything else is the
 * handout around it. A card can therefore be read for what the *work* is,
 * not just what the type is called.
 *
 * **One shape per type, and no two alike.** The four matching families are
 * the hard case and are drawn by what actually separates them: headings pair
 * a numbered list to paragraphs, information locates *which* paragraph,
 * features cross names against statements, sentence endings join one half to
 * its other half.
 *
 * No `<text>` anywhere — a letter at 88px is a smudge, and it would need
 * translating.
 */

import { ACCENT, Art, GROUND, INK, MID, SOFT } from "./preview-banner";

import type { QuestionType } from "@/data/cambridge/types";

/* ── shared parts ────────────────────────────────────────────────────────── */

/** A line of print. */
function L({
  x,
  y,
  w,
  h = 5,
  fill = SOFT,
}: {
  x: number;
  y: number;
  w: number;
  h?: number;
  fill?: string;
}) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />;
}

/** A gap the reader fills. Taller than a printed line, and always accent. */
function Blank({ x, y, w }: { x: number; y: number; w: number }) {
  return <rect x={x} y={y} width={w} height={8} rx={2} fill={ACCENT} />;
}

/** The tick, cross and dash of a three-way verdict. */
function VerdictChips({ y = 36 }: { y?: number }) {
  const h = 24;
  const mid = y + h / 2;
  return (
    <>
      <rect x={22} y={y} width={44} height={h} rx={7} fill={ACCENT} />
      <polyline
        points={`${33},${mid} ${40},${mid + 6} ${55},${mid - 8}`}
        fill="none"
        stroke={GROUND}
        strokeWidth={3.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[78, 134].map((x) => (
        <rect key={x} x={x} y={y} width={44} height={h} rx={7} fill="none" stroke={SOFT} strokeWidth={2} />
      ))}
      <g stroke={MID} strokeWidth={3} strokeLinecap="round">
        <line x1={93} y1={mid - 6} x2={107} y2={mid + 6} />
        <line x1={107} y1={mid - 6} x2={93} y2={mid + 6} />
        <line x1={146} y1={mid} x2={166} y2={mid} />
      </g>
    </>
  );
}

/* ── the three-way types ─────────────────────────────────────────────────── */

/** A statement, and the three verdicts it can carry. */
function TrueFalseArt() {
  return (
    <Art>
      <L x={24} y={10} w={152} />
      <L x={24} y={20} w={104} />
      <VerdictChips />
    </Art>
  );
}

/**
 * The same three verdicts, against a *claim* rather than a fact — so the line
 * being judged is quoted: a margin rule beside it, the way an opinion is
 * marked up.
 */
function YesNoArt() {
  return (
    <Art>
      <rect x={18} y={8} width={4} height={20} rx={2} fill={ACCENT} />
      <L x={30} y={9} w={146} />
      <L x={30} y={19} w={118} fill={INK} />
      <VerdictChips />
    </Art>
  );
}

/* ── the matching family ─────────────────────────────────────────────────── */

/** A numbered list of headings against paragraphs; one is chosen. */
function MatchingHeadingsArt() {
  const rows = [6, 30, 54];
  return (
    <Art>
      {rows.map((y, i) => (
        <g key={y}>
          <rect x={12} y={y} width={62} height={16} rx={4} fill={i === 1 ? ACCENT : SOFT} />
          <rect x={19} y={y + 6} width={9} height={4} rx={2} fill={i === 1 ? GROUND : MID} />
        </g>
      ))}
      <path d="M76,38 C94,38 92,14 108,14" fill="none" stroke={ACCENT} strokeWidth={2.5} strokeLinecap="round" />
      {rows.map((y) => (
        <g key={`p${y}`}>
          <L x={112} y={y + 2} w={76} h={4} />
          <L x={112} y={y + 9} w={62} h={4} />
        </g>
      ))}
    </Art>
  );
}

/** Which lettered paragraph holds it — the answer is a place, not a word. */
function MatchingInformationArt() {
  const rows = [8, 30, 52];
  return (
    <Art>
      {rows.map((y, i) => {
        const on = i === 1;
        return (
          <g key={y}>
            <rect x={14} y={y} width={13} height={13} rx={3.5} fill={on ? ACCENT : SOFT} />
            <L x={34} y={y + 1} w={106} h={4} fill={on ? INK : SOFT} />
            <L x={34} y={y + 8} w={84} h={4} fill={on ? INK : SOFT} />
          </g>
        );
      })}
      <g stroke={ACCENT} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <line x1={178} y1={36} x2={152} y2={36} />
        <polyline points="158,31 152,36 158,41" />
      </g>
    </Art>
  );
}

/** Names against what is said about each — the lines cross, and that is the trap. */
function MatchingFeaturesArt() {
  const left = [16, 38, 60];
  const right = [16, 38, 60];
  const links: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 0],
  ];
  return (
    <Art>
      {links.map(([a, b], i) => (
        <line
          key={`${a}-${b}`}
          x1={34}
          y1={left[a]}
          x2={114}
          y2={right[b]}
          stroke={i === 0 ? ACCENT : SOFT}
          strokeWidth={i === 0 ? 2.5 : 2}
          strokeLinecap="round"
        />
      ))}
      {left.map((y, i) => (
        <circle key={y} cx={26} cy={y} r={6} fill={i === 0 ? ACCENT : INK} />
      ))}
      {right.map((y, i) => (
        <rect key={y} x={120} y={y - 5} width={64} height={10} rx={5} fill={i === 1 ? ACCENT : SOFT} />
      ))}
    </Art>
  );
}

/** Half a sentence, and the half that finishes it. */
function MatchingEndingsArt() {
  const rows = [14, 36, 58];
  return (
    <Art>
      {rows.map((y, i) => (
        <rect key={y} x={14} y={y} width={74} height={6} rx={3} fill={i === 1 ? INK : SOFT} />
      ))}
      <path d="M90,39 C104,39 102,61 114,61" fill="none" stroke={ACCENT} strokeWidth={2.5} strokeLinecap="round" />
      {rows.map((y, i) => (
        <rect key={`r${y}`} x={116} y={y} width={70} height={6} rx={3} fill={i === 2 ? ACCENT : SOFT} />
      ))}
    </Art>
  );
}

/* ── the choosing types ──────────────────────────────────────────────────── */

/** One question, three options, one circle filled. */
function MultipleChoiceArt() {
  const rows = [32, 48, 64];
  return (
    <Art>
      <L x={20} y={10} w={140} />
      {rows.map((y, i) => {
        const on = i === 1;
        return (
          <g key={y}>
            {on ? (
              <>
                <circle cx={28} cy={y} r={6.5} fill={ACCENT} />
                <circle cx={28} cy={y} r={2.5} fill={GROUND} />
              </>
            ) : (
              <circle cx={28} cy={y} r={6.5} fill="none" stroke={SOFT} strokeWidth={2} />
            )}
            <L x={44} y={y - 2.5} w={on ? 132 : 108} fill={on ? INK : SOFT} />
          </g>
        );
      })}
    </Art>
  );
}

/** Two answers out of a shared list — boxes, not circles, and two are ticked. */
function MultipleChoiceMultiArt() {
  const rows = [24, 38, 52, 66];
  const ticked = [0, 2];
  return (
    <Art>
      <L x={20} y={5} w={140} />
      {rows.map((y, i) => {
        const on = ticked.includes(i);
        return (
          <g key={y}>
            <rect
              x={20}
              y={y - 5}
              width={11}
              height={11}
              rx={3}
              fill={on ? ACCENT : "none"}
              stroke={on ? ACCENT : SOFT}
              strokeWidth={2}
            />
            {on && (
              <polyline
                points={`${23},${y} ${25.5},${y + 2.5} ${28.5},${y - 3}`}
                fill="none"
                stroke={GROUND}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            <L x={40} y={y - 2.5} w={on ? 140 : 116} fill={on ? INK : SOFT} />
          </g>
        );
      })}
    </Art>
  );
}

/* ── the completion types ────────────────────────────────────────────────── */

/** A sentence with a hole in the middle of it. */
function SentenceCompletionArt() {
  return (
    <Art>
      <L x={18} y={24} w={164} />
      <L x={18} y={38} w={58} />
      <Blank x={84} y={36.5} w={46} />
      <L x={138} y={38} w={44} />
      <L x={18} y={52} w={118} />
    </Art>
  );
}

/** A paragraph of someone else's words, and the box you take them from. */
function SummaryCompletionArt() {
  return (
    <Art>
      <L x={14} y={11} w={110} h={4} />
      <L x={14} y={21} w={40} h={4} />
      <Blank x={60} y={19} w={32} />
      <L x={98} y={21} w={26} h={4} />
      <L x={14} y={33} w={110} h={4} />
      <L x={14} y={43} w={48} h={4} />
      <Blank x={68} y={41} w={30} />
      <L x={104} y={43} w={20} h={4} />
      <L x={14} y={55} w={78} h={4} />
      <rect x={140} y={9} width={48} height={58} rx={7} fill="none" stroke={SOFT} strokeWidth={2} />
      {[18, 30, 42, 54].map((y, i) => (
        <rect key={y} x={148} y={y} width={32} height={7} rx={3.5} fill={i === 1 ? ACCENT : MID} />
      ))}
    </Art>
  );
}

/** A form or a page of notes: label on the left, the missing value on the right. */
function NoteCompletionArt() {
  const rows = [28, 41, 54, 67];
  return (
    <Art>
      <rect x={20} y={8} width={58} height={8} rx={2} fill={INK} />
      {rows.map((y, i) => (
        <g key={y}>
          <circle cx={24} cy={y} r={2.5} fill={MID} />
          <L x={34} y={y - 2} w={52} h={4} />
          {i % 2 === 1 ? <Blank x={98} y={y - 4} w={58} /> : <L x={98} y={y - 2.5} w={48} fill={MID} />}
        </g>
      ))}
    </Art>
  );
}

/** A grid, and the one cell that is missing. */
function TableCompletionArt() {
  const cols = [16, 73, 130];
  const rows = [27, 41, 55];
  return (
    <Art>
      <rect x={16} y={9} width={168} height={12} rx={3} fill={INK} />
      {rows.map((y, r) =>
        cols.map((x, c) =>
          r === 1 && c === 1 ? (
            <rect key={`${r}-${c}`} x={x} y={y} width={54} height={11} rx={2.5} fill={ACCENT} />
          ) : (
            <rect key={`${r}-${c}`} x={x} y={y} width={54} height={11} rx={2.5} fill={SOFT} />
          ),
        ),
      )}
    </Art>
  );
}

/** Stages in order, top to bottom, with one stage to name. */
function FlowChartArt() {
  const boxes = [5, 30, 55];
  return (
    <Art>
      {boxes.map((y, i) =>
        i === 1 ? (
          <rect key={y} x={52} y={y} width={96} height={15} rx={5} fill={ACCENT} />
        ) : (
          <g key={y}>
            <rect x={52} y={y} width={96} height={15} rx={5} fill="none" stroke={SOFT} strokeWidth={2} />
            <rect x={64} y={y + 5.5} width={72} height={4} rx={2} fill={MID} />
          </g>
        ),
      )}
      {[22, 47].map((y) => (
        <g key={y} stroke={MID} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <line x1={100} y1={y} x2={100} y2={y + 6} />
          <polyline points={`96,${y + 2.5} 100,${y + 7} 104,${y + 2.5}`} />
        </g>
      ))}
    </Art>
  );
}

/** A cross-section with leader lines running out to its labels. */
function DiagramLabelArt() {
  return (
    <Art>
      <rect x={24} y={14} width={62} height={48} rx={10} fill="none" stroke={INK} strokeWidth={2.5} />
      <circle cx={55} cy={38} r={13} fill={SOFT} />
      <circle cx={55} cy={38} r={5} fill={MID} />
      <rect x={16} y={30} width={9} height={16} rx={3} fill={MID} />
      {[
        { y: 22, on: false, w: 58 },
        { y: 54, on: true, w: 46 },
      ].map(({ y, on, w }) => (
        <g key={y}>
          <line
            x1={86}
            y1={y}
            x2={114}
            y2={y}
            stroke={on ? ACCENT : SOFT}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <circle cx={86} cy={y} r={2.5} fill={on ? ACCENT : MID} />
          <rect x={118} y={y - 4} width={w} height={8} rx={4} fill={on ? ACCENT : SOFT} />
        </g>
      ))}
    </Art>
  );
}

/** A plan with lettered positions on it — one of them is the answer. */
function MapLabelArt() {
  return (
    <Art>
      <rect x={12} y={8} width={176} height={60} rx={9} fill="none" stroke={SOFT} strokeWidth={2} />
      {/* One road that turns, with the lettered positions standing *on* it —
          the way a plan letters a site. Blocks with markers laid over them
          read as a table with dots in it. */}
      <polyline
        points="24,54 92,54 92,24 176,24"
        fill="none"
        stroke={SOFT}
        strokeWidth={6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x={26} y={16} width={42} height={24} rx={3} fill={MID} />
      <rect x={112} y={36} width={44} height={22} rx={3} fill={MID} />
      {[
        [58, 54],
        [142, 24],
      ].map(([cx, cy]) => (
        <circle key={cx} cx={cx} cy={cy} r={6.5} fill={GROUND} stroke={INK} strokeWidth={2} />
      ))}
      <circle cx={92} cy={39} r={7} fill={ACCENT} stroke={GROUND} strokeWidth={2} />
    </Art>
  );
}

/** A question, and the two or three words that answer it. */
function ShortAnswerArt() {
  return (
    <Art>
      <L x={20} y={14} w={124} />
      <path
        d="M152,15 a7,7 0 1 1 8,8 v3"
        fill="none"
        stroke={INK}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={160} cy={31} r={2.2} fill={INK} />
      <Blank x={20} y={44} w={44} />
      <Blank x={72} y={44} w={44} />
      <rect x={124} y={44} width={44} height={8} rx={2} fill={SOFT} />
    </Art>
  );
}

/* ── the registry ────────────────────────────────────────────────────────── */

const ART: Partial<Record<QuestionType, () => React.ReactElement>> = {
  true_false_not_given: TrueFalseArt,
  yes_no_not_given: YesNoArt,
  matching_headings: MatchingHeadingsArt,
  matching_information: MatchingInformationArt,
  matching_features: MatchingFeaturesArt,
  matching_sentence_endings: MatchingEndingsArt,
  multiple_choice: MultipleChoiceArt,
  multiple_choice_multi: MultipleChoiceMultiArt,
  sentence_completion: SentenceCompletionArt,
  summary_completion: SummaryCompletionArt,
  note_completion: NoteCompletionArt,
  form_completion: NoteCompletionArt,
  table_completion: TableCompletionArt,
  flow_chart_completion: FlowChartArt,
  diagram_labeling: DiagramLabelArt,
  map_labeling: MapLabelArt,
  short_answer: ShortAnswerArt,
};

/** Whether this question type has an archetype. Every listed drill type does. */
export function hasQuestionTypeArt(type: QuestionType): boolean {
  return type in ART;
}

/** One archetype, at whatever size its container gives it. */
export function QuestionTypeArt({ type }: { type: QuestionType }) {
  const Drawing = ART[type];
  return Drawing ? <Drawing /> : null;
}
