import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ContextBlock } from "./context-block";
import type { QuestionGroup } from "@/data/cambridge/types";

/**
 * A pipe row whose first cell is empty is ambiguous: it is either markdown
 * fencing (`| a | b |`) or a Cambridge continuation row whose first column is
 * deliberately blank. Reading a continuation as a fence shifts every value one
 * column left, which puts a live exam question under the wrong header.
 */

function group(context: string, range: [number, number]): QuestionGroup {
  const items = [];
  for (let n = range[0]; n <= range[1]; n++) items.push({ number: n, prompt: `blank ${n}` });
  return {
    range,
    type: "table_completion",
    context,
    items,
  } as unknown as QuestionGroup;
}

function render(context: string, range: [number, number]) {
  return renderToStaticMarkup(
    <ContextBlock
      group={group(context, range)}
      answers={{}}
      onAnswer={() => {}}
      submitted={false}
      correctAnswers={{}}
      registerQuestionRef={() => {}}
      setActiveQuestion={() => {}}
    />,
  );
}

/** The cells of each rendered <tr>, in order. */
function rows(html: string): string[][] {
  return [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((tr) =>
    [...tr[1].matchAll(/<(?:td|th)[^>]*>([\s\S]*?)<\/(?:td|th)>/g)].map((c) =>
      c[1].replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").trim(),
    ),
  );
}

describe("ContextBlock — pipe table columns", () => {
  it("keeps a continuation row under the header it continues", () => {
    // gold-1/test-43. "Lecturer:…" continues CONTENT; it must not land in
    // LOCATION, which is what the per-line fence rule did.
    const html = render(
      [
        "TIME | CONTENT | LOCATION",
        "9:00 a.m.  | Title of the lecture: 11_____ | Main Hall",
        "           | Lecturer: John Smith from the 12_____ |",
        "10:30 a.m. | Presentation of papers | Garden Room",
      ].join("\n"),
      [11, 12],
    );

    const lecturer = rows(html).find((r) => r.some((c) => c.includes("Lecturer")));
    expect(lecturer, "row carrying the Lecturer cell").toBeTruthy();
    const col = lecturer!.findIndex((c) => c.includes("Lecturer"));
    // CONTENT is column index 1; LOCATION is 2.
    expect(col, `Lecturer landed in column ${col} of ${JSON.stringify(lecturer)}`).toBe(1);
  });

  it("still strips the fence of a fully fenced markdown table", () => {
    const html = render(
      ["| Days | Class | Age |", "| Wed | Tennis 1_____ | teens |"].join("\n"),
      [1, 1],
    );
    const body = rows(html).find((r) => r.some((c) => c.includes("Tennis")));
    expect(body).toBeTruthy();
    // Three real columns — no phantom empty column from the outer pipes.
    expect(body!.length).toBe(3);
    expect(body![0]).toBe("Wed");
  });

  it("strips only the over-wide fenced row when a table mixes both", () => {
    const html = render(
      [
        "| | Cristina | Ibrahim |",
        "Enjoyed: | • camera 21_____ | • instructions",
      ].join("\n"),
      [21, 21],
    );
    const header = rows(html)[0];
    expect(header.length).toBe(3);
    expect(header[1]).toContain("Cristina");
  });

  it("does not move a genuinely right-column continuation", () => {
    // "The lift…" really does belong in LOCATION: three unfenced cells, content last.
    const html = render(
      [
        "TIME | CONTENT | LOCATION",
        "1:00 p.m. | Lunch | Sea View Restaurant",
        "          |       | The lift on the 14_____",
      ].join("\n"),
      [14, 14],
    );
    const lift = rows(html).find((r) => r.some((c) => c.includes("The lift")));
    expect(lift!.findIndex((c) => c.includes("The lift"))).toBe(2);
  });
});
