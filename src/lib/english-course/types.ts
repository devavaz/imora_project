export type ActivityKind =
  | "flashcards"
  | "pronunciation"
  | "dictation"
  | "comprehension";

export interface FlashcardItem {
  word: string;
  definition: string;
  example?: string;
}

export interface PronunciationItem {
  word: string;
  phonetic?: string;
}

export interface DictationItem {
  sentence: string;
}

export interface ComprehensionQuestion {
  question: string;
  options: string[];
  answer: number;
}

export interface ComprehensionData {
  passage: string;
  questions: ComprehensionQuestion[];
}

export type ActivityItems =
  | { kind: "flashcards"; cards: FlashcardItem[] }
  | { kind: "pronunciation"; words: PronunciationItem[] }
  | { kind: "dictation"; sentences: DictationItem[] }
  | { kind: "comprehension"; data: ComprehensionData };

export interface Activity {
  slug: string;
  kind: ActivityKind;
  title: string;
  stepNumber: number;
  items: ActivityItems;
}

export interface CourseUnit {
  id: string;
  title: string;
  glyph: string;
  chapter: string;
  rule: string;
  activities: Activity[];
}

export interface CourseChapter {
  label: string;
}
