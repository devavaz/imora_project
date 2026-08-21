import { isFieldValue, type FieldValueOp } from "./field-value";

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v) && !isFieldValue(v);
}

function cloneJson<T>(v: T): T {
  return v == null ? v : (JSON.parse(JSON.stringify(v)) as T);
}

function getPath(obj: Record<string, unknown>, parts: string[]): unknown {
  let cur: unknown = obj;
  for (const p of parts) {
    if (!isPlainObject(cur)) return undefined;
    cur = cur[p];
  }
  return cur;
}

function setPath(
  obj: Record<string, unknown>,
  parts: string[],
  value: unknown,
  remove: boolean,
): void {
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i]!;
    const next = cur[p];
    if (!isPlainObject(next)) cur[p] = {};
    cur = cur[p] as Record<string, unknown>;
  }
  const last = parts[parts.length - 1]!;
  if (remove) delete cur[last];
  else cur[last] = value;
}

function applyOp(current: unknown, op: FieldValueOp): { remove: boolean; value: unknown } {
  switch (op._fv) {
    case "increment": {
      const n = typeof current === "number" && Number.isFinite(current) ? current : 0;
      return { remove: false, value: n + op.n };
    }
    case "arrayUnion": {
      const arr = Array.isArray(current) ? [...current] : [];
      for (const item of op.items) {
        const json = JSON.stringify(item);
        if (!arr.some((x) => JSON.stringify(x) === json)) arr.push(cloneJson(item));
      }
      return { remove: false, value: arr };
    }
    case "serverTimestamp":
      return { remove: false, value: new Date().toISOString() };
    case "delete":
      return { remove: true, value: undefined };
  }
}

/**
 * Apply a Firestore-style set/update payload onto an existing document.
 * `merge` matches Firestore: top-level keys replace (not deep-merge).
 * Dotted keys (`words.hello`) walk into nested objects.
 */
export function applyDocumentUpdates(
  existing: Record<string, unknown> | null,
  updates: Record<string, unknown>,
  opts: { merge: boolean },
): Record<string, unknown> {
  const base: Record<string, unknown> =
    opts.merge && existing ? cloneJson(existing) : {};

  if (!opts.merge) {
    for (const [key, raw] of Object.entries(updates)) {
      if (isFieldValue(raw)) {
        const { remove, value } = applyOp(undefined, raw);
        if (!remove) base[key] = value;
      } else {
        base[key] = cloneJson(raw);
      }
    }
    return base;
  }

  for (const [key, raw] of Object.entries(updates)) {
    const parts = key.split(".");
    const current = parts.length === 1 ? base[key] : getPath(base, parts);
    if (isFieldValue(raw)) {
      const { remove, value } = applyOp(current, raw);
      if (parts.length === 1) {
        if (remove) delete base[key];
        else base[key] = value;
      } else {
        setPath(base, parts, value, remove);
      }
    } else if (parts.length > 1) {
      setPath(base, parts, cloneJson(raw), false);
    } else {
      base[key] = cloneJson(raw);
    }
  }
  return base;
}
