import { describe, expect, it } from "vitest";
import { parseFlowChartSteps } from "./flow-chart-parse";

describe("parseFlowChartSteps", () => {
  it("splits standalone-arrow charts into steps", () => {
    // A blank-free short first chunk is read as the chart title, not a step.
    const { title, steps } = parseFlowChartSteps(
      "Take notes\n↓\nCheck the facts\n↓\nReply",
    );
    expect(title).toBe("Take notes");
    expect(steps).toEqual(["Check the facts", "Reply"]);
  });

  it("splits a chart flattened onto one line with inline ▼", () => {
    // road-to-ielts-reading test-3 Q22-27 ships the whole chart on one line.
    // ▼ used to be treated as ordinary text, collapsing it into one step card.
    const { title, steps } = parseFlowChartSteps(
      "Handling telephone complaints: note the customer's 22_____ ▼ state your name and give your 23_____ ▼ promise to deal with the issue until it is resolved",
    );
    expect(title).toBeUndefined();
    expect(steps).toEqual([
      "Handling telephone complaints: note the customer's 22_____",
      "state your name and give your 23_____",
      "promise to deal with the issue until it is resolved",
    ]);
  });

  it("treats ⬇ the same as ▼ and ↓ when used inline", () => {
    const { steps } = parseFlowChartSteps(
      "First step 1_____ ⬇ second step ⬇ third step",
    );
    expect(steps).toEqual(["First step 1_____", "second step", "third step"]);
  });

  it("keeps a leading title out of the step list", () => {
    const { title, steps } = parseFlowChartSteps(
      "Making paper\n\nPulp the wood\n↓\nPress the 5_____\n↓\nDry the sheets",
    );
    expect(title).toBe("Making paper");
    expect(steps).toEqual(["Pulp the wood", "Press the 5_____", "Dry the sheets"]);
  });

  it("falls back to one step per line when there are no arrows", () => {
    const { steps } = parseFlowChartSteps("Collect data\nAnalyse 3_____\nPublish");
    expect(steps).toEqual(["Analyse 3_____", "Publish"]);
  });
});
