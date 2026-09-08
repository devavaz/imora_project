export interface Bookmark {
  id: string | number;
  subject: string;
  question: string;
  difficulty: string;
  bookmarked_at: string;
}

export class BookmarkInputError extends Error {}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validId(value: unknown): value is Bookmark["id"] {
  return (typeof value === "string" && value.trim().length > 0 && value.length <= 400)
    || (typeof value === "number" && Number.isFinite(value) && value !== 0);
}

function optionalText(value: unknown, fallback: string, field: string, max: number): string {
  if (value == null || value === "") return fallback;
  if (typeof value !== "string" || value.length > max) {
    throw new BookmarkInputError(`${field} must be a string of at most ${max} characters`);
  }
  return value;
}

/** The API accepts unknown JSON; only this validated shape reaches persistence. */
export function parseBookmarkInput(value: unknown, now = new Date().toISOString()): Bookmark {
  if (!record(value)) throw new BookmarkInputError("Invalid bookmark data");
  if (!validId(value.question_id)) throw new BookmarkInputError("question_id required (string or finite nonzero number)");
  return {
    id: value.question_id,
    subject: optionalText(value.subject, "General", "subject", 200),
    question: optionalText(value.question, `Question #${value.question_id}`, "question", 20_000),
    difficulty: optionalText(value.difficulty, "Medium", "difficulty", 100),
    bookmarked_at: now,
  };
}

export function parseBookmarkId(value: string | null): string {
  if (!validId(value)) throw new BookmarkInputError("id parameter required (at most 400 characters)");
  return value as string;
}

/** Fail visibly on corrupt stored data rather than rewriting a partially decoded list. */
export function readBookmarks(value: unknown): Bookmark[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error("Invalid stored bookmarks");
  return value.map((entry: unknown) => {
    if (!record(entry) || !validId(entry.id)
      || typeof entry.subject !== "string" || typeof entry.question !== "string"
      || typeof entry.difficulty !== "string" || typeof entry.bookmarked_at !== "string") {
      throw new Error("Invalid stored bookmark");
    }
    return {
      id: entry.id, subject: entry.subject, question: entry.question,
      difficulty: entry.difficulty, bookmarked_at: entry.bookmarked_at,
    };
  });
}
