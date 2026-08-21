/**
 * Personal "My words" deck — pure helpers + localStorage for guests.
 * No import from vocabulary/data (keeps this lib lightweight).
 */

/** Dedicated deck id for user-saved vocabulary (not Essential IELTS Words). */
export const MY_WORDS_DECK_ID = "mine";

export type SavedWord = {
  word: string;
  ipa: string;
  pos: string;
  band: string;
  definition: string;
  example: string;
  collocations: string[];
  /** Optional origin deck (e.g. awl-1). */
  sourceDeckId?: string | null;
  savedAt: number;
};

/** Flashcard shape without pulling full data.ts into this module. */
export type SavedFlashcard = {
  word: string;
  ipa: string;
  pos: string;
  band: string;
  definition: string;
  example: string;
  collocations: string[];
  box: number;
  state: "new" | "learning" | "mastered";
  due: string;
};

const LS_KEY = "imora:vocab_saved_v1";

export function normalizeWordKey(word: string): string {
  return word.trim().toLowerCase();
}

export function savedToFlashcard(s: SavedWord): SavedFlashcard {
  return {
    word: s.word,
    ipa: s.ipa || "",
    pos: s.pos || "—",
    band: s.band || "Band 7+",
    definition: s.definition || "",
    example: s.example || "",
    collocations: Array.isArray(s.collocations) ? s.collocations : [],
    box: 0,
    state: "new",
    due: "New",
  };
}

export function readLocalSaved(): SavedWord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (w): w is SavedWord =>
        !!w && typeof w === "object" && typeof (w as SavedWord).word === "string",
    );
  } catch {
    return [];
  }
}

export function writeLocalSaved(words: SavedWord[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(words));
  } catch {
    // ignore
  }
}

export function upsertLocalSaved(entry: SavedWord): SavedWord[] {
  const key = normalizeWordKey(entry.word);
  const list = readLocalSaved().filter((w) => normalizeWordKey(w.word) !== key);
  list.unshift(entry);
  writeLocalSaved(list);
  return list;
}

export function removeLocalSaved(word: string): SavedWord[] {
  const key = normalizeWordKey(word);
  const list = readLocalSaved().filter((w) => normalizeWordKey(w.word) !== key);
  writeLocalSaved(list);
  return list;
}

export function isSavedLocally(word: string): boolean {
  const key = normalizeWordKey(word);
  return readLocalSaved().some((w) => normalizeWordKey(w.word) === key);
}
