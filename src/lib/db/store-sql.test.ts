import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Pins the SQL the query builder emits, and pins scripts/db-init.mjs to it.
 *
 * Postgres matches expression indexes by parse-tree equality: an index on
 * data->>'field' is invisible to a query that filters on data #> '{field}'.
 * This drifted once (every index in the original schema was unusable), so both
 * sides are asserted here — if the builder's emission changes, this test
 * fails and db-init.mjs must be updated in the same commit (and re-run).
 */

process.env.DATABASE_URL ??= "postgres://unit:test@localhost/unit";

import { db, Query } from "./store";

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
    schema = readFileSync(resolve(process.cwd(), "scripts/db-init.mjs"), "utf8");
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
  ];

  it.each(mustBeIndexed)("indexes %s", (expr) => {
    expect(schema).toContain(expr);
  });

  it("does not keep the old ->> index expressions", () => {
    // The pre-fix schema indexed data->>'field', which the builder never emits.
    expect(schema).not.toMatch(/ON documents \(\(data->>'/);
  });
});
