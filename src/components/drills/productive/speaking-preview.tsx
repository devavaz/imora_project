/**
 * The Speaking drill cards' previews.
 *
 * Same frame and palette as the Task 1 archetypes (`type-preview.tsx`) so the
 * two hubs read as one product — but deliberately *not* the same vocabulary,
 * which is the mistake this file was rewritten to fix.
 *
 * The first version drew rapid fire as five filled tracks, extend-it as four
 * rows of increasing length, and word stress as four blocks standing on a
 * rule. Every one of those is a bar chart, and a bar chart is the *Writing*
 * hub's own subject — so the Speaking grid was borrowing Task 1's visual
 * language to talk about talking, and a reader glancing between the two hubs
 * saw charts on both.
 *
 * So everything here is drawn as **sound**, in one idiom:
 *
 * - Bars are **mirrored about a centreline**, never standing on a floor.
 *   That single rule is what separates a waveform from a chart, and it is why
 *   the stressed syllable now reads as a loud noise rather than a tall column.
 * - **Silence is a gap, loudness is height, time runs left to right.** A
 *   drill's shape is therefore the shape of the recording it is asking you
 *   for: five short bursts, one unbroken two-minute take, a quiet answer
 *   beside a developed one.
 * - **Ink is the voice, accent is the point.** The Task 1 archetypes lead
 *   with ink and spend green only on the feature the drill asks about — the
 *   crossover, the new blocks, the one row worth reporting — and drawing five
 *   of these six mostly-green made the Speaking grid read as a different,
 *   louder product. So green marks one thing per card: the bullet where the
 *   marks are, your take under the model's, the half of the answer that was
 *   developed, the syllable that is loud.
 * - The one exception is the cue card, and it is exact rather than sloppy.
 *   Part 2 is the only task in the test built on a physical printed prompt,
 *   so it is the only card that draws an object — and the only drawing here
 *   that could never be mistaken for a chart anyway.
 */

const BOX = "0 0 200 76";

/** The waveform centreline. Everything is mirrored about it. */
const MID = 38;

const INK = "var(--pv-ink)";
const ACCENT = "var(--pv-accent)";
const SOFT = "var(--pv-soft)";
const MID_TONE = "var(--pv-mid)";

/** Shared with the Task 1 archetypes so the two grids read as one hand. */
const PALETTE =
  "[--pv-ink:#2a3a55] [--pv-accent:#6db802] [--pv-mid:#a9b6ca] [--pv-soft:#dfe3ec] [--pv-ground:#ffffff] " +
  "dark:[--pv-ink:#93a7c9] dark:[--pv-accent:#7ecc10] dark:[--pv-mid:#55617a] dark:[--pv-soft:#333a4a] dark:[--pv-ground:#1c1c26]";

function Art({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox={BOX}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
      className={`h-full w-auto max-w-full ${PALETTE}`}
    >
      {children}
    </svg>
  );
}

/**
 * A run of waveform bars from `x`, mirrored about `mid`.
 *
 * Fully rounded caps, and the height floors at the bar width so a quiet
 * moment renders as a dot rather than vanishing — a waveform with holes in it
 * reads as missing data, which is the one thing none of these drawings mean.
 */
function Wave({
  heights,
  x = 0,
  pitch = 7,
  width = 4,
  fill,
  mid = MID,
}: {
  heights: readonly number[];
  x?: number;
  pitch?: number;
  width?: number;
  fill: string;
  mid?: number;
}) {
  return (
    <>
      {heights.map((h, i) => {
        const height = Math.max(width, h);
        return (
          <rect
            key={i}
            x={x + i * pitch}
            y={mid - height / 2}
            width={width}
            height={height}
            rx={width / 2}
            fill={fill}
          />
        );
      })}
    </>
  );
}

/**
 * Part 1 rapid fire: five questions, twenty seconds each.
 *
 * Five bursts of speech with silence between them — the shape a Part 1 set
 * actually makes on a recording. The third burst is the drill's whole trap
 * drawn rather than described: a four-word answer that dies after two
 * seconds, sitting beside four that fill the slot.
 */
function RapidFireArt() {
  const bursts: { heights: number[]; short?: boolean }[] = [
    { heights: [16, 34, 46, 30, 15] },
    { heights: [13, 30, 42, 37, 19] },
    { heights: [7, 11, 9, 6, 5], short: true },
    { heights: [15, 33, 48, 34, 17] },
    { heights: [12, 26, 36, 24, 13] },
  ];
  return (
    <Art>
      {bursts.map((b, i) => (
        <Wave
          key={i}
          heights={b.heights}
          x={9 + i * 38}
          pitch={5.8}
          width={4}
          fill={b.short ? MID_TONE : INK}
        />
      ))}
    </Art>
  );
}

/**
 * Cover the cue card: the card itself.
 *
 * The fourth bullet is accent because the fourth is where the marks are — it
 * is the "and explain why" nobody reaches after ninety seconds on bullet one,
 * which is the only thing this drill is about.
 */
function CueCardArt() {
  const bullets = [126, 110, 134, 102];
  return (
    <Art>
      <rect x={26} y={7} width={148} height={62} rx={8} fill="none" stroke={SOFT} strokeWidth={2} />
      {/* The task line. */}
      <rect x={38} y={17} width={86} height={7} rx={3.5} fill={INK} />
      {bullets.map((w, i) => {
        const y = 33 + i * 9;
        const last = i === bullets.length - 1;
        return (
          <g key={y}>
            <circle cx={41} cy={y + 2.5} r={2.5} fill={last ? ACCENT : MID_TONE} />
            <rect x={49} y={y} width={w} height={5} rx={2.5} fill={last ? ACCENT : SOFT} />
          </g>
        );
      })}
    </Art>
  );
}

/**
 * Shadowing: your voice over the model's.
 *
 * Two takes of one phrase — the model above, yours below, the same envelope
 * running a beat behind and a little ragged, which is what shadowing looks
 * like when it is going well.
 */
function ShadowingArt() {
  const model = [9, 20, 30, 23, 12, 26, 36, 28, 16, 9, 19, 33, 27, 14, 22, 12];
  const you = [7, 16, 27, 25, 9, 21, 32, 30, 12, 7, 15, 29, 30, 11, 18, 8];
  return (
    <Art>
      <Wave heights={model.map((h) => h * 0.58)} x={18} pitch={10.5} width={5} fill={INK} mid={21} />
      <Wave heights={you.map((h) => h * 0.58)} x={18} pitch={10.5} width={5} fill={ACCENT} mid={55} />
    </Art>
  );
}

/**
 * Extend it: a one-line answer, then a developed one.
 *
 * Two takes of the same question side by side — the four-second version that
 * stops at the opinion, and the one that carries a reason, an example and a
 * contrast. Part 3 is scored on the difference between them, so the
 * difference is the drawing.
 */
function ExtendArt() {
  const stub = [10, 15, 12, 8];
  const full = [11, 24, 38, 30, 18, 33, 45, 36, 21, 14, 28, 41, 34, 19, 25, 13];
  return (
    <Art>
      <Wave heights={stub} x={10} pitch={7} width={4} fill={MID_TONE} />
      {/* Where the short answer gave up and the long one kept going. */}
      <line
        x1={48}
        y1={20}
        x2={48}
        y2={56}
        stroke={SOFT}
        strokeWidth={2}
        strokeDasharray="3 4"
        strokeLinecap="round"
      />
      <Wave heights={full} x={60} pitch={8.6} width={4.5} fill={ACCENT} />
    </Art>
  );
}

/**
 * Word stress: pho-TO-gra-phy.
 *
 * Four syllables as four noises, one of them three times the size of the
 * others — the real ratio, not a polite 1.4x, because one loud syllable is
 * the entire rule. Mirrored, so it reads as a loud sound and not as a tall
 * column.
 */
function StressArt() {
  const syllables: { heights: number[]; loud?: boolean }[] = [
    { heights: [9, 13, 11, 8] },
    { heights: [24, 44, 52, 30], loud: true },
    { heights: [8, 11, 9, 7] },
    { heights: [10, 15, 13, 9] },
  ];
  return (
    <Art>
      {syllables.map((s, i) => (
        <Wave
          key={i}
          heights={s.heights}
          x={26 + i * 40}
          pitch={6.5}
          width={4.5}
          fill={s.loud ? ACCENT : MID_TONE}
        />
      ))}
      {/* The stress mark a dictionary prints, over the syllable that carries it. */}
      <rect x={75.5} y={4} width={5} height={7} rx={2.5} fill={ACCENT} />
    </Art>
  );
}

/**
 * Full Part 2: the whole two-minute take.
 *
 * The longest, densest, unbroken waveform of the six — no bursts, no gaps, no
 * second track. That is the whole difference between this drill and every one
 * above it, and it is the thing candidates find hard: two minutes with nobody
 * interrupting.
 */
function FullTakeArt() {
  const take = [
    8, 18, 31, 24, 14, 27, 40, 33, 19, 11, 23, 36, 44, 30, 17, 25, 38, 29, 15, 21, 34, 26, 13, 19, 28, 12,
  ];
  return (
    <Art>
      <Wave heights={take} x={9} pitch={7.4} width={4} fill={INK} />
    </Art>
  );
}

/**
 * Examiner room: two voices taking turns.
 *
 * The examiner's short question on the upper line, the reader's long answer
 * below it and after it — a conversation drawn as two tracks rather than one.
 * Green is the reader, because the reader's answer is the point.
 */
function RoomArt() {
  return (
    <Art>
      <Wave heights={[8, 16, 22, 14, 9]} x={20} pitch={7} width={4} fill={MID_TONE} mid={24} />
      <Wave
        heights={[10, 20, 30, 24, 16, 26, 34, 28, 18, 12, 22, 30, 20, 11]}
        x={70}
        pitch={7.4}
        width={4}
        fill={ACCENT}
        mid={50}
      />
      <Wave heights={[7, 14, 10]} x={176} pitch={7} width={4} fill={MID_TONE} mid={24} />
    </Art>
  );
}

const ART: Record<string, () => React.ReactElement> = {
  "examiner-room": RoomArt,
  "rapid-fire": RapidFireArt,
  "cue-card": CueCardArt,
  shadowing: ShadowingArt,
  "extend-it": ExtendArt,
  "word-stress": StressArt,
  "full-part-2": FullTakeArt,
};

/** Whether this speaking drill has a preview. True for all six today. */
export function hasSpeakingPreview(slug: string): boolean {
  return slug in ART;
}

/** One archetype on its own, sized by the height its container gives it. */
export function SpeakingArt({ slug }: { slug: string }) {
  const Drawing = ART[slug];
  return Drawing ? <Drawing /> : null;
}
