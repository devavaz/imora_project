import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The two-read design is the thing worth locking down: the probe exists so
 * unplanned practice never detoasts a 37KB plan, and the transaction re-reads
 * under the lock so a tick cannot be applied to a task that moved.
 */
// `server-only` throws outside a server bundle; under vitest there is no
// bundler condition to satisfy it, and the guard is a build-time one anyway.
vi.mock("server-only", () => ({}));

const query = vi.fn();
vi.mock("@/lib/db/client", () => ({ sql: () => ({ query }) }));

let planDoc: Record<string, unknown> | undefined;
const written: Record<string, unknown>[] = [];
const runTransaction = vi.fn(async (fn: (tx: unknown) => unknown) =>
  fn({
    get: async () => ({ exists: planDoc !== undefined, data: () => planDoc }),
    set: (_ref: unknown, data: Record<string, unknown>) => written.push(data),
  }),
);

vi.mock("@/lib/db", () => ({
  db: { collection: () => ({ doc: () => ({}) }), runTransaction },
}));

const { autoCompletePlanTasks } = await import("./auto-complete.server");

const DAY = "2026-09-04";
const drill = { id: "t-drill", title: "Drill", type: "reading", timeEstimate: "20m", href: "/drills/true-false-not-given?id=rd-tfng-immune-system&source=daily" };
const vocab = { id: "t-vocab", title: "Vocab", type: "vocab", timeEstimate: "10m", href: "/vocabulary" };

const finishedDrill = {
  module: "drill",
  activityType: "true_false_not_given",
  source: "daily",
  drillIds: ["rd-tfng-immune-system"],
};

beforeEach(() => {
  query.mockReset();
  runTransaction.mockClear();
  written.length = 0;
  planDoc = { tasks: { [DAY]: [drill, vocab] } };
  query.mockResolvedValue([{ tasks: [drill, vocab] }]);
});

describe("autoCompletePlanTasks", () => {
  it("ticks the task the session proves, and stamps the plan", async () => {
    const marked = await autoCompletePlanTasks("u1", DAY, finishedDrill);

    expect(marked).toEqual(["t-drill"]);
    const [write] = written;
    const tasks = (write.tasks as Record<string, { id: string; done?: boolean }[]>)[DAY];
    expect(tasks.find((t) => t.id === "t-drill")?.done).toBe(true);
    // Untouched, not rewritten as done: the plan is a record the learner trusts.
    expect(tasks.find((t) => t.id === "t-vocab")?.done).toBeUndefined();
    // Without the stamp the tick reaches this device and stops.
    expect(typeof write.updated_at).toBe("string");
  });

  it("does not read the plan at all for work no task can name", async () => {
    // Vocabulary review, a podcast, free practice — most sessions, in fact.
    const marked = await autoCompletePlanTasks("u1", DAY, {
      module: "speaking",
      source: "cue-card",
    });

    expect(marked).toEqual([]);
    expect(query).not.toHaveBeenCalled();
    expect(runTransaction).not.toHaveBeenCalled();
  });

  it("stops at the probe when today's plan has no matching task", async () => {
    query.mockResolvedValue([{ tasks: [vocab] }]);

    expect(await autoCompletePlanTasks("u1", DAY, finishedDrill)).toEqual([]);
    expect(query).toHaveBeenCalledOnce();
    expect(runTransaction).not.toHaveBeenCalled();
  });

  it("re-derives under the lock, so a task deleted after the probe is not ticked", async () => {
    planDoc = { tasks: { [DAY]: [vocab] } }; // drag-drop removed it meanwhile

    expect(await autoCompletePlanTasks("u1", DAY, finishedDrill)).toEqual([]);
    expect(written).toEqual([]);
  });

  it("writes nothing when the learner has no plan", async () => {
    query.mockResolvedValue([]);

    expect(await autoCompletePlanTasks("u1", DAY, finishedDrill)).toEqual([]);
    expect(runTransaction).not.toHaveBeenCalled();
  });

  it("never re-ticks a task already marked done", async () => {
    const done = { ...drill, done: true };
    query.mockResolvedValue([{ tasks: [done] }]);
    planDoc = { tasks: { [DAY]: [done] } };

    expect(await autoCompletePlanTasks("u1", DAY, finishedDrill)).toEqual([]);
    expect(runTransaction).not.toHaveBeenCalled();
  });
});
