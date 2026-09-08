/**
 * Shape checks for content files.
 *
 * A content file is data somebody typed, and the one guarantee worth having is
 * that a bad one fails a *test*, not a page. Every loader under `src/lib/content`
 * runs its files through one of these on load; `ContentError` names the file
 * and the path inside it, so the failure reads as "decks/health.json
 * words[12].collocations[0]: expected a non-empty string" rather than as a
 * blank card three screens later.
 *
 * Deliberately tiny — the six shapes content actually uses — rather than a
 * schema library. Zero imports, so it is safe anywhere.
 */

export class ContentError extends Error {
  constructor(
    readonly path: string,
    detail: string,
  ) {
    super(`${path}: ${detail}`);
    this.name = "ContentError";
  }
}

export type Validator<T> = (value: unknown, path: string) => T;

export const str: Validator<string> = (v, p) => {
  if (typeof v !== "string") throw new ContentError(p, "expected a string");
  return v;
};

export const nonEmpty: Validator<string> = (v, p) => {
  if (typeof v !== "string" || v.trim() === "") {
    throw new ContentError(p, "expected a non-empty string");
  }
  return v;
};

export const num: Validator<number> = (v, p) => {
  if (typeof v !== "number" || !Number.isFinite(v)) {
    throw new ContentError(p, "expected a number");
  }
  return v;
};

export const bool: Validator<boolean> = (v, p) => {
  if (typeof v !== "boolean") throw new ContentError(p, "expected a boolean");
  return v;
};

export function opt<T>(item: Validator<T>): Validator<T | undefined> {
  return (v, p) => (v === undefined || v === null ? undefined : item(v, p));
}

export function arr<T>(item: Validator<T>): Validator<T[]> {
  return (v, p) => {
    if (!Array.isArray(v)) throw new ContentError(p, "expected an array");
    return v.map((x, i) => item(x, `${p}[${i}]`));
  };
}

export function oneOf<const T extends readonly string[]>(
  values: T,
): Validator<T[number]> {
  return (v, p) => {
    if (typeof v !== "string" || !values.includes(v)) {
      throw new ContentError(p, `expected one of ${values.join(" | ")}`);
    }
    return v as T[number];
  };
}

type Shape = Record<string, Validator<unknown>>;
type Infer<S extends Shape> = { [K in keyof S]: ReturnType<S[K]> };

/**
 * An object with exactly these keys. Unknown keys are an error too: a typo in
 * a field name ("colocations") would otherwise validate as "absent" and ship
 * as a card with no collocations.
 */
export function obj<S extends Shape>(shape: S): Validator<Infer<S>> {
  return (v, p) => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) {
      throw new ContentError(p, "expected an object");
    }
    const rec = v as Record<string, unknown>;
    for (const key of Object.keys(rec)) {
      if (!(key in shape)) throw new ContentError(`${p}.${key}`, "unknown field");
    }
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(shape)) {
      out[key] = shape[key](rec[key], `${p}.${key}`);
    }
    return out as Infer<S>;
  };
}
