import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ContextBlock } from "./context-block";
import type { QuestionGroup } from "@/data/cambridge/types";
import zimTest2 from "@/data/cambridge/books/zim-1/test-2.json";
import zimTest3 from "@/data/cambridge/books/zim-1/test-3.json";
import zimTest5 from "@/data/cambridge/books/zim-1/test-5.json";
import succeedTest9 from "@/data/cambridge/books/succeed-ielts-9/test-9.json";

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

describe("ContextBlock — Test 9 prototype table", () => {
  it("keeps its merged three-column handout and all five answer fields", () => {
    const testGroup = succeedTest9.listening[2].groups[1] as QuestionGroup;
    const html = renderToStaticMarkup(
      <ContextBlock
        group={testGroup}
        answers={{}}
        onAnswer={() => {}}
        submitted={false}
        correctAnswers={{}}
        registerQuestionRef={() => {}}
        setActiveQuestion={() => {}}
        cd
      />,
    );
    expect(html).toContain("PROTOTYPE DESIGN");
    expect(html).toContain("TESTING");
    expect(html).toContain('rowSpan="4"');
    expect(html).toContain('rowSpan="3"');
    expect(html).toContain("5 professional athletes");
    for (let number = 26; number <= 30; number++) {
      expect(html.match(new RegExp(`aria-label="Question ${number}`, "g"))?.length).toBe(1);
    }
  });
});

describe("ContextBlock — Test 9 surfing table", () => {
  it("renders the printed six-column grid with only Q24–26 inputs", () => {
    const testGroup = succeedTest9.reading[1].groups.at(-1) as QuestionGroup;
    const html = renderToStaticMarkup(
      <ContextBlock
        group={testGroup}
        answers={{}}
        onAnswer={() => {}}
        submitted={false}
        correctAnswers={{}}
        registerQuestionRef={() => {}}
        setActiveQuestion={() => {}}
      />,
    );
    const tableRows = rows(html);
    expect(tableRows).toHaveLength(5);
    expect(tableRows[0]).toContain("Longboarding");
    expect(tableRows[0]).toContain("Shortboarding");
    expect(tableRows[2]).toContain("difficult water conditions");
    expect(tableRows[4]).toContain("accommodation");
    expect(tableRows[4]).toContain("equipment");
    expect(html).toContain('colSpan="3"');
    expect(html).toContain("bg-slate-200");
    for (let number = 24; number <= 26; number++) {
      expect(html.match(new RegExp(`aria-label="Question ${number}`, "g"))?.length).toBe(1);
    }
  });
});

describe("ContextBlock — listening handout title alignment", () => {
  function renderListeningGroup(group: QuestionGroup) {
    return renderToStaticMarkup(
      <ContextBlock
        group={group}
        answers={{}}
        onAnswer={() => {}}
        submitted={false}
        correctAnswers={{}}
        registerQuestionRef={() => {}}
        setActiveQuestion={() => {}}
        cd
      />,
    );
  }

  it("bounds a context-owned form title to the paper column", () => {
    const html = renderListeningGroup({
      range: [1, 3],
      type: "form_completion",
      instructions: "Complete the form below.",
      context: "**Cianfanelli Property Loss/Damage Report Form**\n**Name:** Cirilla Fionna\n**Phone number:** 1_____\n**Address:** 2_____\n**Date of arrival:** 3_____",
      items: [1, 2, 3].map((number) => ({ number, prompt: `blank ${number}` })),
    } as QuestionGroup);

    expect(html).toContain("max-w-[42rem]");
    expect(html).toContain("text-center text-[17px]");
  });

  it("bounds a first-line notes title to the paper column", () => {
    const html = renderListeningGroup({
      range: [11, 15],
      type: "note_completion",
      instructions: "Complete the notes below.",
      context: "**KINNEY HOTEL**\nLocated near the 11_____\nRated by a 12_____\nRoom: 13_____\nFood: 14_____\nFacility: 15_____",
      items: [11, 12, 13, 14, 15].map((number) => ({ number, prompt: `blank ${number}` })),
    } as QuestionGroup);

    expect(html).toContain("max-w-[42rem]");
    expect(html).toMatch(/class="[^"]*text-center[^"]*"[^>]*>KINNEY HOTEL</);
  });

  it("renders a post-table notes heading left-aligned and keeps a wide table", () => {
    const html = renderListeningGroup({
      range: [31, 40],
      type: "table_completion",
      instructions: "Complete the notes below.",
      context: [
        "**SECOND LANGUAGE ACQUISITION**",
        "Learners encounter 31_____ while acquiring a language.",
        "Stage | Name | Language development",
        "1 | **Silent/Receptive** | Learners may engage in 33_____ while developing vocabulary.",
        "2 | **Early Production** | Learners form 35_____ with grammatical inaccuracy.",
        "",
        "**Final notes**",
        "- Practice and 39_____ enhance language proficiency.",
        "- Practice history, 40_____ and writing.",
      ].join("\n"),
      items: Array.from({ length: 10 }, (_, i) => ({
        number: i + 31,
        prompt: `blank ${i + 31}`,
      })),
    } as QuestionGroup);

    expect(html).toMatch(
      /class="[^"]*text-left[^"]*text-\[17px\][^"]*"[^>]*>Final notes</,
    );
    expect(html).toContain("min-w-[56rem]");
    expect(html).toMatch(/<table[^>]*class="[^"]*text-left/);
  });

  it("renders Final notes from the actual ZIM 1 Test 2 payload", () => {
    const actual = zimTest2.listening[3].groups[0] as unknown as QuestionGroup;
    const html = renderListeningGroup(actual);

    expect(actual.context).toContain("**Final notes**");
    expect(html).toContain(">Language development<");
    expect(html).toMatch(/>Final notes<\/p>/);
    expect(html).toContain("min-w-[56rem]");
  });

  it("renders the actual ZIM 1 Test 3 baggage form as grouped sections", () => {
    const actual = zimTest3.listening[0].groups[0] as unknown as QuestionGroup;
    const html = renderListeningGroup(actual);

    expect(html).toContain("max-w-[64rem]");
    expect(html).toContain("grid-cols-[11rem_minmax(0,1fr)]");
    expect(html).toMatch(/class="[^"]*font-bold[^"]*"[^>]*>Flight information<\/div><div[^>]*col-start-2[^>]*>/);
    expect(html).toMatch(/class="[^"]*font-bold[^"]*"[^>]*>Pre-order<\/div><div[^>]*col-start-2[^>]*>/);
    expect(html).toMatch(/class="[^"]*font-bold[^"]*"[^>]*>Important Notice<\/div><div[^>]*col-start-2[^>]*>/);
    expect(actual.context).toContain("Maximum weight for carry-on: 7 kilograms");
    expect(html).toContain(">Maximum weight for carry-on:<");
    expect(html).toContain("7 kilograms</div>");
  });

  it("preserves ZIM 1 Test 5 part 4's nested Pioneering Effect notes", () => {
    const actual = zimTest5.listening[3].groups[0] as unknown as QuestionGroup;
    const html = renderListeningGroup(actual);
    const pioneering = html.slice(html.indexOf("The Pioneering Effect:"));

    expect(actual.range).toEqual([31, 40]);
    expect(actual.layout?.asAuthored).toBe(true);
    expect(pioneering).toContain("The Pioneering Effect:</div>");
    expect(pioneering).toMatch(/aria-hidden="true">–<\/span>/);
    expect(pioneering).not.toMatch(/aria-hidden="true">•<\/span>/);
    expect(actual.context).toContain("\n- Since late 1900s-2000s:\n  - The number");
    expect(pioneering).toMatch(/font-medium[^>]*>1891:<\/span> technology started/);
    expect(pioneering).toMatch(/font-medium[^>]*>1800s-1900s:<\/span> people thought/);
    expect(pioneering).toMatch(/font-medium[^>]*>Since late 1900s-2000s:<\/span>/);
    expect(pioneering).not.toMatch(/font-bold[^>]*>technology started/);
    expect(pioneering).not.toMatch(/font-bold[^>]*>people thought/);
    expect(pioneering).toContain('style="padding-left:44px"');
    expect(pioneering).toMatch(
      />The number of people who were interested in locating and [\s\S]*aria-label="Question 38"/,
    );
  });
});

function renderCd(context: string, range: [number, number], type = "table_completion") {
  return renderToStaticMarkup(
    <ContextBlock
      group={{ ...group(context, range), type } as QuestionGroup}
      answers={{}}
      onAnswer={() => {}}
      submitted={false}
      correctAnswers={{}}
      registerQuestionRef={() => {}}
      setActiveQuestion={() => {}}
      cd
    />,
  );
}

/**
 * Bold in a table means "this is a heading". A first column under a header of
 * its own — Date, Name, Duration — is data, and was being set bold on every
 * table in the corpus.
 */
describe("ContextBlock — which first column is bold", () => {
  it("leaves a first column that has its own header plain", () => {
    const html = renderCd(
      ["Date | Event", "19 Oct | 8_____", "18 Nov | dance"].join("\n"),
      [8, 8],
    );
    expect(html).toContain("19 Oct");
    expect(html).not.toMatch(/font-bold[^>]*>\s*19 Oct/);
  });

  it("keeps row headings bold when the corner cell is empty", () => {
    const html = renderCd(
      [" | Number of days | Total distance", "Trip One | 12 days | 7_____ km", "Trip Two | 9 days | 980 km"].join("\n"),
      [7, 7],
    );
    expect(html).toMatch(/font-bold[^>]*>\s*Trip One/);
  });
});

describe("ContextBlock — gaps in running text", () => {
  it("draws one box for a sentence whose list number was extracted as a gap", () => {
    const html = renderCd(
      "11_____ The museum closes at 11_____ p.m. on Mondays.\n12_____ The museum is not open on 12_____.",
      [11, 12],
      "sentence_completion",
    );
    expect(html.match(/<input/g)).toHaveLength(2);
  });

  it("closes the space between a box and the full stop after it", () => {
    const html = renderCd("The tour costs $ 7_____ .\n\nA 8_____ deposit is required.", [7, 8], "sentence_completion");
    expect(html).not.toMatch(/<\/span>\s+\./);
    expect(html).toMatch(/\$<span/);
  });

  it("does not print the front of a sentence as the summary's title", () => {
    const html = renderCd(
      "The architects who designed the London Eye originally drew it for a 31_____ in 1993.",
      [31, 31],
      "summary_completion",
    );
    expect(html).not.toContain("<h5");
  });
});
