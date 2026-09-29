import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Pins the SQL the query builder emits, and pins scripts/db/db-init.mjs to it.
 *
 * Postgres matches expression indexes by parse-tree equality: an index on
 * data->>'field' is invisible to a query that filters on data #> '{field}'.
 * This drifted once (every index in the original schema was unusable), so both
 * sides are asserted here — if the builder's emission changes, this test
 * fails and db-init.mjs must be updated in the same commit (and re-run).
 */

process.env.DATABASE_URL ??= "postgres://unit:test@localhost/unit";

import { buildMergeSql, db, Query } from "./store";
import { FieldValue } from "./field-value";

const sqlOf = (q: Query) => q._sql().text;

describe("emitted SQL", () => {
  it("sessions per user, newest first", () => {
    const q = db
      .collection("practice_sessions")
      .where("user_id", "==", "u1")
      .orderBy("completed_at", "desc")
      .limit(20);
    expect(sqlOf(q)).toBe(
      "SELECT id, data FROM documents WHERE collection = $1 " +
        "AND data #> '{user_id}' = $2::jsonb " +
        "ORDER BY data #>> '{completed_at}' DESC NULLS LAST, id DESC LIMIT $3",
    );
  });

  it("limitToLast with no orderBy takes the last N ids, not the first", () => {
    // Emitted DESC and reversed by the executor. Used to stay `id ASC`, which
    // handed back the *first* N documents in reverse order.
    const q = db.collection("drills").limitToLast(5);
    expect(sqlOf(q)).toBe(
      "SELECT id, data FROM documents WHERE collection = $1 ORDER BY id DESC LIMIT $2",
    );
    expect(q._state().lastN).toBe(true);
  });

  it("leaderboard: profiles by xp (numeric order path)", () => {
    const q = db.collection("profiles").orderBy("xp", "desc").limit(10);
    expect(sqlOf(q)).toBe(
      "SELECT id, data FROM documents WHERE collection = $1 " +
        "ORDER BY NULLIF(data #>> '{xp}', '')::numeric DESC NULLS LAST, id DESC LIMIT $2",
    );
  });

  it("telegram cron: reminder-enabled profiles", () => {
    const q = db
      .collection("profiles")
      .where("telegramRemindersEnabled", "==", true);
    expect(sqlOf(q)).toBe(
      "SELECT id, data FROM documents WHERE collection = $1 " +
        "AND data #> '{telegramRemindersEnabled}' = $2::jsonb ORDER BY id ASC",
    );
  });

  it("nested field paths use one #> chain", () => {
    const q = db.collection("payment_orders").where("meta.teacherUid", "==", "t1");
    expect(sqlOf(q)).toContain("data #> '{meta,teacherUid}' = $2::jsonb");
  });

  it("pages by id with orderBy __name__ + startAfter", () => {
    const q = db
      .collection("profiles")
      .orderBy("__name__")
      .startAfter("cursor-id")
      .limit(200);
    const text = sqlOf(q);
    expect(text).toContain("id > $");
    expect(text).toContain("ORDER BY id ASC");
  });

  it("descending id pages backwards", () => {
    const q = db.collection("profiles").orderBy("__name__", "desc").startAfter("x");
    expect(sqlOf(q)).toContain("id < $");
  });
});

describe("db-init.mjs indexes match the emitted expressions", () => {
  let schema: string;
  beforeAll(() => {
    schema = readFileSync(resolve(process.cwd(), "scripts/db/db-init.mjs"), "utf8");
  });

  // Every expression the hot queries put in WHERE / ORDER BY must appear
  // verbatim in an index definition, or the index cannot fire.
  const mustBeIndexed = [
    "(data #> '{user_id}')",
    "(data #> '{tab}')",
    "(data #>> '{completed_at}') DESC NULLS LAST",
    "((NULLIF(data #>> '{xp}', ''))::numeric) DESC NULLS LAST",
    "(data #> '{telegramRemindersEnabled}')",
    "(data #> '{teacherUid}')",
    "(data #> '{promoCode}')",
    "(data #> '{meta,teacherUid}')",
    "(data #> '{question_type}')",
    "(data #> '{difficulty}')",
  ];

  it.each(mustBeIndexed)("indexes %s", (expr) => {
    expect(schema).toContain(expr);
  });

  it("does not keep the old ->> index expressions", () => {
    // The pre-fix schema indexed data->>'field', which the builder never emits.
    expect(schema).not.toMatch(/ON documents \(\(data->>'/);
  });

  /**
   * The drill list writes its own SQL (it needs a projection the store cannot
   * express), so nothing else pins its filter to the index. Written any other
   * way — `data->>'question_type'`, say — it silently reverts to a sequential
   * scan of every document in the product: measured 287ms and ~21MB of buffers
   * to return 65 rows, against 2.7ms on the index.
   */
  it("the drill list's hand-written filter matches documents_drills_type_idx", () => {
    const list = readFileSync(resolve(process.cwd(), "src/data/drills/list.ts"), "utf8");
    expect(list).toContain("data #> '{question_type}' = $1::jsonb");
    expect(schema).toContain("documents_drills_type_idx");
  });

  /** The list page must never select whole drill bodies to draw titles. */
  it("the drill list projects columns instead of selecting data", () => {
    const list = readFileSync(resolve(process.cwd(), "src/data/drills/list.ts"), "utf8");
    expect(list).not.toMatch(/SELECT id, data FROM documents/);
    expect(list).toContain("data -> 'data' -> 'passage' ->> 'title'");
  });
});

describe("buildMergeSql — single-statement merge writes", () => {
  it("shallow-merges plain values with jsonb ||", () => {
    const params: unknown[] = ["profiles", "u1"];
    const expr = buildMergeSql("documents.data", { streak: 3, lastLoginDate: "2026-09-03" }, params);
    expect(expr).toBe("documents.data || $3::jsonb");
    expect(params[2]).toBe(JSON.stringify({ streak: 3, lastLoginDate: "2026-09-03" }));
  });

  it("applies increments against the stored row, from zero when absent", () => {
    const params: unknown[] = ["profiles", "u1"];
    const expr = buildMergeSql(
      "documents.data",
      { xp: FieldValue.increment(25), last_active_date: "2026-09-03" },
      params,
    );
    expect(expr).toBe(
      "jsonb_set(documents.data || $3::jsonb, '{xp}', to_jsonb(" +
        "CASE WHEN jsonb_typeof(documents.data #> '{xp}') = 'number' " +
        "THEN (documents.data #>> '{xp}')::numeric ELSE 0 END + $4::numeric))",
    );
    expect(params[2]).toBe(JSON.stringify({ last_active_date: "2026-09-03" }));
    expect(params[3]).toBe(25);
  });

  it("renders serverTimestamp in toISOString() shape", () => {
    const params: unknown[] = ["a", "b"];
    const expr = buildMergeSql("documents.data", { updatedAt: FieldValue.serverTimestamp() }, params);
    expect(expr).toContain(`'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`);
    expect(expr).toContain("'{updatedAt}'");
  });

  it("leaves undefined values untouched instead of nulling them", () => {
    const params: unknown[] = ["a", "b"];
    buildMergeSql("documents.data", { a: 1, b: undefined }, params);
    expect(params[2]).toBe(JSON.stringify({ a: 1 }));
  });

  it("drops a top-level key with jsonb -, keeping the rest of the merge", () => {
    const params: unknown[] = ["a", "b"];
    const expr = buildMergeSql("documents.data", { keep: 1, gone: FieldValue.delete() }, params);
    expect(expr).toBe("(documents.data || $3::jsonb) - 'gone'::text");
    expect(params[2]).toBe(JSON.stringify({ keep: 1 }));
  });

  it("falls back to the JS path for dotted keys and arrayUnion", () => {
    const params: unknown[] = [];
    expect(buildMergeSql("d", { "courseProgress.x": true }, params)).toBeNull();
    expect(buildMergeSql("d", { ids: FieldValue.arrayUnion("a") }, params)).toBeNull();
    expect(buildMergeSql("d", { "bad key": 1 }, params)).toBeNull();
    // A refusal must not leave half-pushed parameters behind.
    expect(params).toEqual([]);
  });
});
