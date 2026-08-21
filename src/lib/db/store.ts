import { randomBytes } from "crypto";
import { applyDocumentUpdates } from "./patch";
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

function jsonPath(field: string): string {
  const parts = field.split(".").map((p) => {
    if (!/^[A-Za-z0-9_]+$/.test(p)) throw new Error(`Invalid field "${field}"`);
    return p;
  });
  return `'{${parts.join(",")}}'`;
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
    assertIdent(id, "id");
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
};

class StoreExec {
  constructor(private readonly client: SqlClient) {}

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
    const cur = await this.get(ref);
    const next = applyDocumentUpdates(cur.data() ?? null, data, { merge: true });
    await this.upsert(ref, next);
  }

  async update(ref: DocRef, data: DocData): Promise<void> {
    const cur = await this.get(ref);
    if (!cur.exists) throw new Error(`No document to update: ${ref.path}`);
    const next = applyDocumentUpdates(cur.data() ?? {}, data, { merge: true });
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
      const exec = new StoreExec(tx);
      for (const op of ops) {
        if (op.kind === "set") await exec.set(op.ref, op.data, op.merge);
        else if (op.kind === "update") await exec.update(op.ref, op.data);
        else await exec.delete(op.ref);
      }
    });
  }

  async runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return withTransaction(async (sqlTx) => {
      const exec = new StoreExec(sqlTx);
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
        const key = op.ref.path;
        if (op.kind === "delete") {
          await exec.delete(op.ref);
          cache.set(key, undefined);
          continue;
        }
        const current = cache.has(key) ? cache.get(key) : (await load(op.ref)).data();
        if (op.kind === "update" && current === undefined) {
          throw new Error(`No document to update: ${op.ref.path}`);
        }
        const next = applyDocumentUpdates(
          current ?? null,
          op.data,
          { merge: op.kind === "update" || op.merge },
        );
        await exec.upsert(op.ref, next);
        cache.set(key, next);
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
    } else if (orderField === "__name__") {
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
