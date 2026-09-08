import { randomBytes } from "crypto";
import { applyDocumentUpdates } from "./patch";
import { isFieldValue, type FieldValueOp } from "./field-value";
import { httpClient, withTransaction, type SqlClient } from "./client";

const NUMERIC_ORDER = new Set([
  "xp",
  "coins",
  "streak",
  "amount",
  "correct_count",
  "total_questions",
  "time_spent_seconds",
  "band_estimate",
]);

function autoId(): string {
  return randomBytes(10).toString("hex");
}

function assertIdent(name: string, label: string): string {
  if (!/^[A-Za-z0-9_./:+-]+$/.test(name) || name.length > 400) {
    throw new Error(`Invalid ${label}`);
  }
  return name;
}

/**
 * Document ids carry real-world keys, not code constants: email_unsubscribes
 * is keyed by the address itself (user@example.com), so @ has to be legal
 * here. Both the collection and the id reach Postgres as bound parameters
 * ($1/$2), never as interpolated identifiers, so this is a shape check rather
 * than an injection defence: non-empty, bounded, and no control characters.
 */
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

function assertDocId(id: string): string {
  if (!id || id.length > 400 || CONTROL_CHARS.test(id)) {
    throw new Error("Invalid id");
  }
  return id;
}

function jsonPath(field: string): string {
  const parts = field.split(".").map((p) => {
    if (!/^[A-Za-z0-9_]+$/.test(p)) throw new Error(`Invalid field "${field}"`);
    return p;
  });
  return `'{${parts.join(",")}}'`;
}

/**
 * `serverTimestamp` rendered by Postgres in exactly the shape
 * `new Date().toISOString()` produces, so a value written by either path sorts
 * and parses the same as the other.
 */
const SQL_NOW_ISO = `to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/**
 * Compile a merge payload into one SQL expression over `base` (the row's
 * current `data`), or return null when the payload needs the JS path.
 *
 * Covers what nearly every merge write in the product is made of: plain
 * top-level values, `increment`, and `serverTimestamp`. Dotted paths,
 * `arrayUnion` and `delete` use a locked transaction in `applyDocumentUpdates`.
 *
 * Why: a merge that reads the document, patches it in JS and upserts the whole
 * thing is two round trips and a lost-update race — a concurrent `xp`
 * increment landing between the read and the write is silently overwritten.
 * Done as a single `UPDATE ... SET data = jsonb_set(base || $plain, ...)` the
 * database applies the increment against the row it holds, atomically.
 *
 * Semantics mirror `applyDocumentUpdates(existing, data, { merge: true })`:
 * top-level keys replace (jsonb `||` is a shallow merge) and a non-numeric
 * current value increments from zero.
 */
export function buildMergeSql(
  base: string,
  data: DocData,
  params: unknown[],
): string | null {
  const plain: Record<string, unknown> = {};
  const ops: Array<[string, FieldValueOp]> = [];
  for (const [key, raw] of Object.entries(data)) {
    if (key.includes(".")) return null;
    if (!/^[A-Za-z0-9_]+$/.test(key)) return null;
    if (isFieldValue(raw)) {
      if (raw._fv === "arrayUnion" || raw._fv === "delete") return null;
      ops.push([key, raw]);
    } else if (raw !== undefined) {
      // `undefined` is dropped by JSON.stringify on the JS path too, so the
      // key is left untouched rather than nulled.
      plain[key] = raw;
    }
  }
  params.push(JSON.stringify(plain));
  let expr = `${base} || $${params.length}::jsonb`;
  for (const [key, op] of ops) {
    const path = `'{${key}}'`;
    if (op._fv === "increment") {
      params.push(op.n);
      const current = `CASE WHEN jsonb_typeof(${base} #> ${path}) = 'number' THEN (${base} #>> ${path})::numeric ELSE 0 END`;
      expr = `jsonb_set(${expr}, ${path}, to_jsonb(${current} + $${params.length}::numeric))`;
    } else {
      expr = `jsonb_set(${expr}, ${path}, to_jsonb(${SQL_NOW_ISO}))`;
    }
  }
  return expr;
}

/**
 * Loose document body — same shape as Firestore `DocumentData`.
 * Deliberately `any` (not `unknown`) so the hundreds of pre-migration call
 * sites that read `snap.data().field` keep compiling without casts.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DocData = { [field: string]: any };

export class DocSnap {
  readonly id: string;
  readonly exists: boolean;
  readonly ref: DocRef;
  private readonly _data: DocData | undefined;

  constructor(ref: DocRef, data: DocData | undefined) {
    this.ref = ref;
    this.id = ref.id;
    this.exists = data !== undefined;
    this._data = data;
  }

  data(): DocData {
    return this._data ? { ...this._data } : {};
  }
}

type WriteOp =
  | { kind: "set"; ref: DocRef; data: DocData; merge: boolean }
  | { kind: "update"; ref: DocRef; data: DocData }
  | { kind: "delete"; ref: DocRef };

export class DocRef {
  constructor(
    readonly col: string,
    readonly id: string,
    private readonly exec: StoreExec,
  ) {
    assertIdent(col, "collection");
    assertDocId(id);
  }

  get path() {
    return `${this.col}/${this.id}`;
  }

  collection(sub: string): CollectionRef {
    return new CollectionRef(`${this.col}/${this.id}/${assertIdent(sub, "subcollection")}`, this.exec);
  }

  async get(): Promise<DocSnap> {
    return this.exec.get(this);
  }

  async set(data: object, opts?: { merge?: boolean }): Promise<void> {
    await this.exec.set(this, data as DocData, opts?.merge === true);
  }

  async update(data: object): Promise<void> {
    await this.exec.update(this, data as DocData);
  }

  async delete(): Promise<void> {
    await this.exec.delete(this);
  }
}

type Filter =
  | { field: string; op: "=="; value: unknown }
  | { field: string; op: "in"; value: unknown[] };

type Order = { field: string; dir: "asc" | "desc" };

export class Query {
  private filters: Filter[] = [];
  private order: Order | null = null;
  private limitN: number | null = null;
  private lastN = false;
  private after: unknown = undefined;
  private before: unknown = undefined;

  constructor(
    readonly collection: string,
    protected readonly exec: StoreExec,
  ) {}

  where(field: string, op: "==" | "in", value: unknown): Query {
    const q = this.clone();
    if (op === "in") {
      q.filters.push({ field, op: "in", value: Array.isArray(value) ? value : [] });
    } else {
      q.filters.push({ field, op: "==", value });
    }
    return q;
  }

  orderBy(field: string, dir: "asc" | "desc" = "asc"): Query {
    const q = this.clone();
    q.order = { field, dir };
    return q;
  }

  limit(n: number): Query {
    const q = this.clone();
    q.limitN = n;
    q.lastN = false;
    return q;
  }

  limitToLast(n: number): Query {
    const q = this.clone();
    q.limitN = n;
    q.lastN = true;
    return q;
  }

  startAfter(cursor: unknown): Query {
    const q = this.clone();
    q.after = cursor;
    return q;
  }

  endBefore(cursor: unknown): Query {
    const q = this.clone();
    q.before = cursor;
    return q;
  }

  count() {
    return {
      get: async () => {
        const n = await this.exec.count(this);
        return { data: () => ({ count: n }) };
      },
    };
  }

  async get(): Promise<QuerySnap> {
    return this.exec.query(this);
  }

  /** @internal — exposed so tests can pin the emitted SQL against db-init.mjs. */
  _sql(): { text: string; params: unknown[] } {
    const { text, params } = this.exec._buildSelectFor(this);
    return { text, params };
  }

  /** @internal */
  _state() {
    return {
      collection: this.collection,
      filters: this.filters,
      order: this.order,
      limitN: this.limitN,
      lastN: this.lastN,
      after: this.after,
      before: this.before,
    };
  }

  private clone(): Query {
    const q = new Query(this.collection, this.exec);
    q.filters = [...this.filters];
    q.order = this.order;
    q.limitN = this.limitN;
    q.lastN = this.lastN;
    q.after = this.after;
    q.before = this.before;
    return q;
  }
}

export class QuerySnap {
  readonly docs: DocSnap[];
  constructor(docs: DocSnap[]) {
    this.docs = docs;
  }
  get empty() {
    return this.docs.length === 0;
  }
  get size() {
    return this.docs.length;
  }
  forEach(fn: (d: DocSnap) => void) {
    this.docs.forEach(fn);
  }
}

export class CollectionRef extends Query {
  constructor(collection: string, exec: StoreExec) {
    super(collection, exec);
  }

  doc(id?: string): DocRef {
    return new DocRef(this.collection, id ?? autoId(), this.exec);
  }

  async add(data: DocData): Promise<DocRef> {
    const ref = this.doc();
    await ref.set(data);
    return ref;
  }
}

export class WriteBatch {
  private ops: WriteOp[] = [];
  constructor(private readonly exec: StoreExec) {}

  set(ref: DocRef, data: object, opts?: { merge?: boolean }): WriteBatch {
    this.ops.push({ kind: "set", ref, data: data as DocData, merge: opts?.merge === true });
    return this;
  }
  update(ref: DocRef, data: object): WriteBatch {
    this.ops.push({ kind: "update", ref, data: data as DocData });
    return this;
  }
  delete(ref: DocRef): WriteBatch {
    this.ops.push({ kind: "delete", ref });
    return this;
  }
  async commit(): Promise<void> {
    await this.exec.commit(this.ops);
  }
}

export type Tx = {
  get: (ref: DocRef) => Promise<DocSnap>;
  set: (ref: DocRef, data: object, opts?: { merge?: boolean }) => void;
  update: (ref: DocRef, data: object) => void;
  delete: (ref: DocRef) => void;
  /**
   * Insert this document **only if it does not exist**, and say whether we are
   * the transaction that created it. The one operation `get`-then-`set` cannot
   * express.
   *
   * `tx.get` issues `SELECT … FOR UPDATE`, which takes no lock on a row that is
   * not there — so under READ COMMITTED two concurrent transactions both see a
   * document missing and both go on to write it, and the second `set` silently
   * overwrites the first. Any "one of these per user, ever" rule built on a
   * read-then-write is therefore not a rule at all. `INSERT … ON CONFLICT DO
   * NOTHING` decides it in the one place that can: the unique index. A loser
   * blocks until the winner commits (Postgres waits on the uncommitted row)
   * and then returns false, so a re-read afterwards sees the winner's document
   * rather than a phantom.
   *
   * Runs immediately rather than queueing with the other writes — the answer
   * is what the rest of the transaction branches on.
   */
  claim: (ref: DocRef, data: object) => Promise<boolean>;
};

class StoreExec {
  constructor(
    private readonly client: SqlClient,
    private readonly inTransaction = false,
  ) {}

  async get(ref: DocRef): Promise<DocSnap> {
    const rows = await this.client.query<{ data: DocData }>(
      `SELECT data FROM documents WHERE collection = $1 AND id = $2`,
      [ref.col, ref.id],
    );
    return new DocSnap(ref, rows[0]?.data);
  }

  async set(ref: DocRef, data: DocData, merge: boolean): Promise<void> {
    if (!merge) {
      const next = applyDocumentUpdates(null, data, { merge: false });
      await this.upsert(ref, next);
      return;
    }
    // One statement: insert the JS-computed document when the row is new,
    // otherwise merge in SQL against the row as it is *now* (see buildMergeSql).
    const params: unknown[] = [ref.col, ref.id];
    const mergeExpr = buildMergeSql("documents.data", data, params);
    if (mergeExpr) {
      const fresh = applyDocumentUpdates(null, data, { merge: true });
      params.push(JSON.stringify(fresh));
      await this.client.query(
        `INSERT INTO documents (collection, id, data, updated_at)
         VALUES ($1, $2, $${params.length}::jsonb, now())
         ON CONFLICT (collection, id)
         DO UPDATE SET data = ${mergeExpr}, updated_at = now()`,
        params,
      );
      return;
    }
    await this.patchWithLock(ref, data, false);
  }

  async update(ref: DocRef, data: DocData): Promise<void> {
    const params: unknown[] = [ref.col, ref.id];
    const mergeExpr = buildMergeSql("documents.data", data, params);
    if (mergeExpr) {
      const rows = await this.client.query<{ id: string }>(
        `UPDATE documents SET data = ${mergeExpr}, updated_at = now()
         WHERE collection = $1 AND id = $2 RETURNING id`,
        params,
      );
      if (rows.length === 0) throw new Error(`No document to update: ${ref.path}`);
      return;
    }
    await this.patchWithLock(ref, data, true);
  }

  private async patchWithLock(ref: DocRef, data: DocData, mustExist: boolean): Promise<void> {
    if (!this.inTransaction) {
      await withTransaction((client) =>
        new StoreExec(client, true).patchWithLock(ref, data, mustExist),
      );
      return;
    }

    // A SELECT FOR UPDATE cannot lock a missing row. For merge-set, the
    // unique index arbitrates creation and the no-op conflict update locks
    // the existing row, returning its latest committed data. Hold that lock
    // until the patched document is written and the transaction commits.
    const rows = await this.client.query<{ data: DocData }>(
      mustExist
        ? `SELECT data FROM documents WHERE collection = $1 AND id = $2 FOR UPDATE`
        : `INSERT INTO documents (collection, id, data, updated_at)
           VALUES ($1, $2, '{}'::jsonb, now())
           ON CONFLICT (collection, id)
           DO UPDATE SET data = documents.data RETURNING data`,
      [ref.col, ref.id],
    );
    if (mustExist && rows.length === 0) {
      throw new Error(`No document to update: ${ref.path}`);
    }
    const next = applyDocumentUpdates(rows[0]?.data ?? null, data, { merge: true });
    await this.upsert(ref, next);
  }

  async delete(ref: DocRef): Promise<void> {
    await this.client.query(`DELETE FROM documents WHERE collection = $1 AND id = $2`, [
      ref.col,
      ref.id,
    ]);
  }

  async upsert(ref: DocRef, data: DocData): Promise<void> {
    await this.client.query(
      `INSERT INTO documents (collection, id, data, updated_at)
       VALUES ($1, $2, $3::jsonb, now())
       ON CONFLICT (collection, id)
       DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [ref.col, ref.id, JSON.stringify(data)],
    );
  }

  async commit(ops: WriteOp[]): Promise<void> {
    if (ops.length === 0) return;
    await withTransaction(async (tx) => {
      const exec = new StoreExec(tx, true);
      for (const op of ops) {
        if (op.kind === "set") await exec.set(op.ref, op.data, op.merge);
        else if (op.kind === "update") await exec.update(op.ref, op.data);
        else await exec.delete(op.ref);
      }
    });
  }

  async runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withTransaction(async (sqlTx) => {
      const exec = new StoreExec(sqlTx, true);
      const cache = new Map<string, DocData | undefined>();
      const writes: WriteOp[] = [];

      const load = async (ref: DocRef): Promise<DocSnap> => {
        const key = ref.path;
        if (!cache.has(key)) {
          const rows = await sqlTx.query<{ data: DocData }>(
            `SELECT data FROM documents WHERE collection = $1 AND id = $2 FOR UPDATE`,
            [ref.col, ref.id],
          );
          cache.set(key, rows[0]?.data);
        }
        return new DocSnap(ref, cache.get(key));
      };

      const tx: Tx = {
        get: load,
        async claim(ref, data) {
          const next = applyDocumentUpdates(null, data as DocData, { merge: false });
          const rows = await sqlTx.query<{ id: string }>(
            `INSERT INTO documents (collection, id, data, updated_at)
             VALUES ($1, $2, $3::jsonb, now())
             ON CONFLICT (collection, id) DO NOTHING
             RETURNING id`,
            [ref.col, ref.id, JSON.stringify(next)],
          );
          const won = rows.length > 0;
          // Either way the cache is now wrong: on a win the row is ours, on a
          // loss somebody else's is committed. Drop it so the next `get`
          // re-reads (and, on a loss, sees theirs).
          if (won) cache.set(ref.path, next);
          else cache.delete(ref.path);
          return won;
        },
        set(ref, data, opts) {
          writes.push({ kind: "set", ref, data, merge: opts?.merge === true });
        },
        update(ref, data) {
          writes.push({ kind: "update", ref, data });
        },
        delete(ref) {
          writes.push({ kind: "delete", ref });
        },
      };

      const result = await fn(tx);

      for (const op of writes) {
        // Use the same atomic write paths as standalone/batch operations.
        // In particular, a cached missing read holds no row lock and must
        // never be merged in JS and upserted over a concurrent creator.
        if (op.kind === "delete") await exec.delete(op.ref);
        else if (op.kind === "update") await exec.update(op.ref, op.data);
        else await exec.set(op.ref, op.data, op.merge);
      }

      return result;
    });
  }

  async count(q: Query): Promise<number> {
    const { text, params } = this.buildSelect(q, { count: true });
    const rows = await this.client.query<{ n: number }>(text, params);
    return Number(rows[0]?.n ?? 0);
  }

  async query(q: Query): Promise<QuerySnap> {
    const { text, params, reverse } = this.buildSelect(q, { count: false });
    const rows = await this.client.query<{ id: string; data: DocData }>(text, params);
    const docs = rows.map((r) => new DocSnap(new DocRef(q.collection, r.id, this), r.data));
    if (reverse) docs.reverse();
    return new QuerySnap(docs);
  }

  /** @internal — test hook; see Query._sql(). */
  _buildSelectFor(q: Query) {
    return this.buildSelect(q, { count: false });
  }

  private buildSelect(q: Query, opts: { count: boolean }): {
    text: string;
    params: unknown[];
    reverse: boolean;
  } {
    const s = q._state();
    const params: unknown[] = [s.collection];
    const where = ["collection = $1"];

    for (const f of s.filters) {
      if (f.field === "__name__" && f.op === "in") {
        params.push(f.value.map(String));
        where.push(`id = ANY($${params.length}::text[])`);
        continue;
      }
      if (f.field === "__name__" && f.op === "==") {
        params.push(String(f.value));
        where.push(`id = $${params.length}`);
        continue;
      }
      const path = jsonPath(f.field);
      if (f.op === "in") {
        params.push(JSON.stringify(f.value));
        where.push(`data #> ${path} = ANY(SELECT jsonb_array_elements($${params.length}::jsonb))`);
        continue;
      }
      params.push(JSON.stringify(f.value));
      where.push(`data #> ${path} = $${params.length}::jsonb`);
    }

    const orderField = s.order?.field;
    let orderSql = "id ASC";
    let dir = s.order?.dir ?? "asc";
    if (s.lastN) dir = dir === "asc" ? "desc" : "asc";

    if (orderField && orderField !== "__name__") {
      const path = jsonPath(orderField);
      const expr = NUMERIC_ORDER.has(orderField)
        ? `NULLIF(data #>> ${path}, '')::numeric`
        : `data #>> ${path}`;
      orderSql = `${expr} ${dir === "desc" ? "DESC" : "ASC"} NULLS LAST, id ${dir === "desc" ? "DESC" : "ASC"}`;

      if (s.after !== undefined) {
        params.push(String(s.after));
        where.push(
          `${expr} ${s.order?.dir === "desc" ? "<" : ">"} $${params.length}`,
        );
      }
      if (s.before !== undefined) {
        params.push(String(s.before));
        where.push(
          `${expr} ${s.order?.dir === "desc" ? ">" : "<"} $${params.length}`,
        );
      }
    } else {
      // No orderBy, or orderBy("__name__"): id order. `dir` already carries
      // the limitToLast flip, so the unordered case honours it too — it used
      // to stay pinned to `id ASC` and return the *first* N reversed.
      orderSql = `id ${dir === "desc" ? "DESC" : "ASC"}`;
      if (s.after !== undefined) {
        params.push(String(s.after));
        where.push(`id ${s.order?.dir === "desc" ? "<" : ">"} $${params.length}`);
      }
      if (s.before !== undefined) {
        params.push(String(s.before));
        where.push(`id ${s.order?.dir === "desc" ? ">" : "<"} $${params.length}`);
      }
    }

    if (opts.count) {
      return {
        text: `SELECT COUNT(*)::int AS n FROM documents WHERE ${where.join(" AND ")}`,
        params,
        reverse: false,
      };
    }

    let limitSql = "";
    if (s.limitN != null) {
      params.push(s.limitN);
      limitSql = ` LIMIT $${params.length}`;
    }

    return {
      text: `SELECT id, data FROM documents WHERE ${where.join(" AND ")} ORDER BY ${orderSql}${limitSql}`,
      params,
      reverse: s.lastN,
    };
  }
}

class Db {
  private readonly exec = new StoreExec(httpClient());

  collection(name: string): CollectionRef {
    return new CollectionRef(assertIdent(name, "collection"), this.exec);
  }

  doc(path: string): DocRef {
    const parts = path.split("/").filter(Boolean);
    if (parts.length < 2 || parts.length % 2 !== 0) {
      throw new Error(`Invalid document path: ${path}`);
    }
    const id = parts.pop()!;
    const collection = parts.join("/");
    return new DocRef(collection, id, this.exec);
  }

  batch(): WriteBatch {
    return new WriteBatch(this.exec);
  }

  runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.exec.runTransaction(fn);
  }
}

export const db = new Db();
