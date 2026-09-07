import { db, FieldValue } from "../../src/lib/db";

const failed: string[] = [];
function ok(name: string, extra = "") {
  console.log(`  PASS  ${name}${extra ? ` — ${extra}` : ""}`);
}
function fail(name: string, err: unknown) {
  failed.push(name);
  console.log(`  FAIL  ${name} — ${err instanceof Error ? err.message : String(err)}`);
}

async function main() {
const testId = `__health_${Date.now()}__`;
const ref = db.collection("profiles").doc(testId);

try {
  const top = await db.collection("profiles").orderBy("xp", "desc").limit(3).get();
  if (top.empty) throw new Error("no profiles");
  ok(
    "orderBy xp",
    top.docs.map((d) => `${d.data().displayName}:${d.data().xp}`).join(", "),
  );
} catch (e) {
  fail("orderBy xp", e);
}

try {
  const sessions = await db
    .collection("practice_sessions")
    .orderBy("completed_at", "desc")
    .limit(5)
    .get();
  if (sessions.empty) throw new Error("no sessions");
  const uid = sessions.docs[0].data().user_id as string;
  const mine = await db
    .collection("practice_sessions")
    .where("user_id", "==", uid)
    .orderBy("completed_at", "desc")
    .limit(3)
    .get();
  ok(
    "session query",
    `${sessions.size} recent, ${mine.size} for user ${uid.slice(0, 8)}…`,
  );
} catch (e) {
  fail("session query", e);
}

try {
  const drills = await db
    .collection("drills")
    .where("question_type", "==", "note_completion")
    .limit(2)
    .get();
  if (drills.empty) throw new Error("no note_completion drills");
  ok("drill where", `${drills.size} note_completion, e.g. ${drills.docs[0].id}`);
} catch (e) {
  fail("drill where", e);
}

try {
  const meta = await db.doc("drills_meta/daily").get();
  const counts = meta.data().typeCounts as Record<string, number> | undefined;
  const n = Object.values(counts ?? {}).reduce((a, b) => a + (Number(b) || 0), 0);
  if (!meta.exists || n < 1) throw new Error("drills_meta/daily missing or empty");
  ok("drills_meta", `${n} counted drills`);
} catch (e) {
  fail("drills_meta", e);
}

try {
  const cur = await db.doc("curriculum/ielts").get();
  if (!cur.exists || !Array.isArray(cur.data().skills)) {
    throw new Error("curriculum/ielts missing skills");
  }
  ok("curriculum doc", `${cur.data().skills.length} skills`);
} catch (e) {
  fail("curriculum doc", e);
}

try {
  await ref.set({ displayName: "HealthCheck", xp: 10, email: "health@test.local" });
  const created = await ref.get();
  if (!created.exists || created.data().xp !== 10) throw new Error("set/get mismatch");
  ok("set/get");

  await db.runTransaction(async (tx) => {
    await tx.get(ref);
    tx.set(ref, { xp: FieldValue.increment(7) }, { merge: true });
  });
  const after = await ref.get();
  if (after.data().xp !== 17) throw new Error(`increment got ${after.data().xp}`);
  ok("transaction increment", "10+7=17");

  const q = await db
    .collection("profiles")
    .where("email", "==", "health@test.local")
    .limit(1)
    .get();
  if (q.empty || q.docs[0].id !== testId) throw new Error("where missed test doc");
  ok("where email");
} catch (e) {
  fail("write path", e);
} finally {
  try {
    await ref.delete();
    const gone = await ref.get();
    if (gone.exists) throw new Error("row still there");
    ok("delete");
  } catch (e) {
    fail("delete", e);
  }
}

if (failed.length) {
  console.log(`\n${failed.length} store check(s) failed`);
  process.exit(1);
}
console.log("\nApp store layer is working.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
