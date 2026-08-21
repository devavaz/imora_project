/** Firestore-compatible sentinels so existing call sites stay unchanged. */

export type IncrementOp = { readonly _fv: "increment"; readonly n: number };
export type ArrayUnionOp = { readonly _fv: "arrayUnion"; readonly items: unknown[] };
export type ServerTimestampOp = { readonly _fv: "serverTimestamp" };
export type DeleteOp = { readonly _fv: "delete" };
export type FieldValueOp = IncrementOp | ArrayUnionOp | ServerTimestampOp | DeleteOp;

export const FieldValue = {
  increment(n: number): IncrementOp {
    return { _fv: "increment", n };
  },
  arrayUnion(...items: unknown[]): ArrayUnionOp {
    return { _fv: "arrayUnion", items };
  },
  serverTimestamp(): ServerTimestampOp {
    return { _fv: "serverTimestamp" };
  },
  delete(): DeleteOp {
    return { _fv: "delete" };
  },
};

export function isFieldValue(v: unknown): v is FieldValueOp {
  return Boolean(v && typeof v === "object" && "_fv" in (v as object));
}
