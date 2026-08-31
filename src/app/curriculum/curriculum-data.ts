/**
 * IELTS Curriculum path — skeleton only.
 *
 * The road and board are live; lesson bodies are not. Nodes are the exam's
 * own shape so the shell already reads as IELTS, not as the English-track
 * grammar path. Fill each node when the curriculum is written — same ids.
 */

export type CurriculumChapter =
  | "start"
  | "listening"
  | "reading"
  | "writing"
  | "speaking";

export type CurriculumNode = {
  id: string;
  title: string;
  glyph: string;
  chapter: CurriculumChapter;
  rule: string;
};

export const CHAPTERS: Record<CurriculumChapter, { label: string }> = {
  start: { label: "Start" },
  listening: { label: "Listening" },
  reading: { label: "Reading" },
  writing: { label: "Writing" },
  speaking: { label: "Speaking" },
};

export const NODES: CurriculumNode[] = [
  {
    id: "exam",
    title: "How the exam works",
    glyph: "IEL",
    chapter: "start",
    rule: "Four papers, one band — what you sit, and in what order.",
  },
  {
    id: "bands",
    title: "Band scores",
    glyph: "9.0",
    chapter: "start",
    rule: "How a raw mark becomes a band, and what 7 actually asks of you.",
  },
  {
    id: "listening-12",
    title: "Sections 1–2",
    glyph: "L12",
    chapter: "listening",
    rule: "Everyday conversation and a short talk. Detail, not inference.",
  },
  {
    id: "listening-34",
    title: "Sections 3–4",
    glyph: "L34",
    chapter: "listening",
    rule: "Academic discussion and a lecture. Follow the argument.",
  },
  {
    id: "reading-12",
    title: "Passages 1–2",
    glyph: "R12",
    chapter: "reading",
    rule: "Factual and discursive prose. Find it; don't reread it.",
  },
  {
    id: "reading-3",
    title: "Passage 3",
    glyph: "R3",
    chapter: "reading",
    rule: "The hard paper. Argument, attitude, and time pressure.",
  },
  {
    id: "writing-1",
    title: "Task 1",
    glyph: "T1",
    chapter: "writing",
    rule: "Describe a chart, map or process in 20 minutes. No opinion.",
  },
  {
    id: "writing-2",
    title: "Task 2",
    glyph: "T2",
    chapter: "writing",
    rule: "A 250-word essay. Position, paragraphs, and the clock.",
  },
  {
    id: "speaking-1",
    title: "Part 1",
    glyph: "S1",
    chapter: "speaking",
    rule: "Familiar questions. Short, direct answers.",
  },
  {
    id: "speaking-2",
    title: "Part 2",
    glyph: "S2",
    chapter: "speaking",
    rule: "One minute to prepare, two minutes to talk from the cue card.",
  },
  {
    id: "speaking-3",
    title: "Part 3",
    glyph: "S3",
    chapter: "speaking",
    rule: "Abstract follow-ups. Develop the idea, don't recap Part 2.",
  },
];
