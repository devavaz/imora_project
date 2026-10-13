import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { CdQuestions, multiSelectQuestion } from "./cd-questions";
import succeedIelts9Test2 from "@/data/cambridge/books/succeed-ielts-9/test-2.json";
import succeedIelts9Test3 from "@/data/cambridge/books/succeed-ielts-9/test-3.json";
import succeedIelts9Test4 from "@/data/cambridge/books/succeed-ielts-9/test-4.json";
import type { QuestionGroup } from "@/data/cambridge/types";

// The renderer reaches Firebase only through the admin image slot, which a
// multiple-choice group never draws — but the import runs regardless, and
// `getAuth` throws without browser credentials. Stub the module, not the tree.
vi.mock("@/lib/firebase/client", () => ({ app: {}, auth: {} }));

/**
 * A multiple-choice question is its options. The renderer reads them as
 * `(item.options?.length ? item.options : group.choices) ?? []`, and a
 * `multiple_choice` group has no `group.choices` — every option is per-item —
 * so anything `item.options` holds that has no `.length` collapses to an empty
 * list and the question draws the stem with nothing to pick.
 *
 * That is not hypothetical: 209 items across 52 live drills stored the map the
 * generator finds natural, `{ "A": "…" }`, instead of the `Choice[]` the
 * contract names. The shape passed every check that looked at the data because
 * it *is* the same data; only `.length` tells them apart, and only the renderer
 * was asking. 80% of the reading multiple-choice pool shipped unanswerable.
 *
 * So this asserts on what reaches the screen rather than on the shape in the
 * row: the option text is present and there is one radio per option. The map
 * case is kept beside it because a test that only proves the good shape works
 * would have passed happily throughout the whole outage.
 */

const OPTIONS = [
  { label: "A", text: "They reflect too much sunlight." },
  { label: "B", text: "They release heat instantly during the day." },
  { label: "C", text: "They have a low capacity for absorbing radiation." },
  { label: "D", text: "They retain solar energy and release it after dark." },
];

function group(options: unknown): QuestionGroup {
  return {
    range: [1, 1],
    type: "multiple_choice",
    instructions: "Choose the correct letter, A, B, C or D.",
    items: [{ number: 1, prompt: "Why do urban surfaces contribute to higher temperatures?", options }],
  } as unknown as QuestionGroup;
}

function render(options: unknown) {
  return renderToStaticMarkup(
    <CdQuestions
      group={group(options)}
      answers={{}}
      onAnswer={() => {}}
      markedQuestions={{}}
      onToggleMark={() => {}}
      activeQuestion={1}
      setActiveQuestion={() => {}}
      registerQuestionRef={() => {}}
      submitted={false}
      correctAnswers={{}}
      module="reading"
    />,
  );
}

const radios = (html: string) => (html.match(/type="radio"/g) ?? []).length;

describe("multiple choice options reach the screen", () => {
  it("draws one choice per option when they are a list", () => {
    const html = render(OPTIONS);
    expect(radios(html)).toBe(4);
    for (const o of OPTIONS) expect(html).toContain(o.text);
  });

  it("shows each authored option label while the question is unanswered", () => {
    const html = render(OPTIONS);
    expect((html.match(/data-option-label="true"/g) ?? []).length).toBe(4);
    for (const o of OPTIONS) {
      expect(html).toContain(`data-option-label="true" class="shrink-0 font-bold">${o.label}</span>`);
    }
  });

  it("draws nothing when they are a map keyed by letter — the shape that shipped", () => {
    const html = render({ A: OPTIONS[0].text, B: OPTIONS[1].text, C: OPTIONS[2].text, D: OPTIONS[3].text });
    // The stem still renders, which is what made this invisible in review:
    // the question looks present and is simply unanswerable.
    expect(html).toContain("Why do urban surfaces");
    expect(radios(html)).toBe(0);
    expect(html).not.toContain(OPTIONS[0].text);
  });
});

/**
 * A multi-select group is ONE question over one pool, and real papers print
 * that question as the instruction above the options ("Which TWO features of
 * the 'flow state' are mentioned in the text? Choose TWO letters, A–E."). The
 * per-item `prompt` is then empty, which `validate-reading-drill` calls a
 * missing prompt — 44 of the 83 multi-select drills are shaped that way.
 *
 * Whether that is a defect depends entirely on whether the instruction reaches
 * the screen, which is a question about the renderer and not about the row. It
 * does, so those 44 read correctly and the finding is a contract mismatch, not
 * an outage. Asserted here so the next person does not have to take that on
 * trust — and so it breaks loudly if the instruction line ever stops rendering.
 */
describe("a multi-select group with no per-item prompt", () => {
  const CHOICES = [
    { label: "A", text: "A heightened awareness of surroundings" },
    { label: "B", text: "A feeling of anxiety during difficult task" },
    { label: "C", text: "A loss of the sense of self-consciousness" },
    { label: "D", text: "A change in the perception of time" },
    { label: "E", text: "A primary focus on the end reward" },
  ];
  const html = renderToStaticMarkup(
    <CdQuestions
      group={{
        range: [1, 2],
        type: "multiple_choice_multi",
        instructions: "Which TWO features of the 'flow state' are mentioned in the text?\nChoose TWO letters, A–E.",
        choices: CHOICES,
        items: [{ number: 1, prompt: "" }, { number: 2, prompt: "" }],
      } as unknown as QuestionGroup}
      answers={{}}
      onAnswer={() => {}}
      markedQuestions={{}}
      onToggleMark={() => {}}
      activeQuestion={1}
      setActiveQuestion={() => {}}
      registerQuestionRef={() => {}}
      submitted={false}
      correctAnswers={{}}
      module="reading"
    />,
  );

  // The renderer emphasises "TWO" with a <strong> and escapes the apostrophe,
  // so the question is only contiguous once markup and entities are out of
  // the way. Asserting on the raw markup instead is how this test first
  // "failed" against a screen that was in fact correct.
  const text = html
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"');

  it("still asks the question, by way of the instruction line", () => {
    expect(text).toContain("Which TWO features of the 'flow state' are mentioned in the text?");
  });

  it("still offers the whole pool to choose from", () => {
    expect((html.match(/type="checkbox"/g) ?? []).length).toBe(5);
    for (const c of CHOICES) expect(html).toContain(c.text);
  });

  it("shows the authored option labels before submission", () => {
    expect((html.match(/data-option-label="true"/g) ?? []).length).toBe(5);
    for (const c of CHOICES) {
      expect(html).toContain(`data-option-label="true" class="shrink-0 font-bold">${c.label}</span>`);
    }
  });
});

describe("diagram-label answer choices", () => {
  const group = succeedIelts9Test2.listening[1].groups[0] as unknown as QuestionGroup;
  const choices = group.choices ?? [];

  it("shows the complete A–H legend and only question numbers in the matrix rows", () => {
    const html = renderToStaticMarkup(
      <CdQuestions
        group={group}
        answers={{}}
        onAnswer={() => {}}
        markedQuestions={{}}
        onToggleMark={() => {}}
        activeQuestion={11}
        setActiveQuestion={() => {}}
        registerQuestionRef={() => {}}
        submitted={false}
        correctAnswers={{}}
        module="listening"
      />,
    );

    for (const choice of choices) expect(html).toContain(choice.text);
    expect(group.items.every((item) => item.prompt.trim().length > 0)).toBe(true);
    expect(html).not.toContain("(see diagram)");
    expect(radios(html)).toBe(6 * choices.length);
  });
});

describe("Succeed IELTS 9 test 4 experimental-design flow chart", () => {
  const group = succeedIelts9Test4.listening[2].groups[1] as unknown as QuestionGroup;
  const html = renderToStaticMarkup(
    <CdQuestions
      group={group}
      answers={{}}
      onAnswer={() => {}}
      markedQuestions={{}}
      onToggleMark={() => {}}
      activeQuestion={26}
      setActiveQuestion={() => {}}
      registerQuestionRef={() => {}}
      submitted={false}
      correctAnswers={{}}
      module="listening"
    />,
  );

  it("keeps the printed side branches, loop labels, and answer bank", () => {
    expect(html).toContain("copy to");
    expect(html).toContain("Professor");
    expect(html).toContain("left-[842px] top-[210px] z-10 w-[76px]");
    expect((html.match(/>No</g) ?? []).length).toBe(2);
    expect((html.match(/>Yes</g) ?? []).length).toBe(2);
    for (const choice of group.choices ?? []) expect(html).toContain(choice.text);
  });

  it("keeps every answer-bank choice draggable by default", () => {
    expect((html.match(/draggable="true"/g) ?? []).length).toBe(group.choices?.length ?? 0);
  });

  it("renders every numbered gap exactly once", () => {
    for (let q = 26; q <= 30; q += 1) {
      expect((html.match(new RegExp(`Gap ${q}(?: —)?`, "g")) ?? []).length).toBe(1);
    }
  });
});

describe("flow-chart completion answer banks", () => {
  it("uses drag-and-drop as the default for a regular completion chart", () => {
    const group = succeedIelts9Test3.listening[2].groups[1] as unknown as QuestionGroup;
    const html = renderToStaticMarkup(
      <CdQuestions
        group={group}
        answers={{}}
        onAnswer={() => {}}
        markedQuestions={{}}
        onToggleMark={() => {}}
        activeQuestion={26}
        setActiveQuestion={() => {}}
        registerQuestionRef={() => {}}
        submitted={false}
        correctAnswers={{}}
        module="listening"
      />,
    );

    expect((html.match(/draggable="true"/g) ?? []).length).toBe(group.choices?.length ?? 0);
    expect(html).toContain("role=\"button\"");
  });
});

/**
 * A "choose TWO" group prints its question once: the fuller sentence from the
 * instructions, beside the numbers, without the extraction's "(first answer)".
 */
describe("multiSelectQuestion", () => {
  it("moves the question out of the instructions and drops the tag", () => {
    expect(
      multiSelectQuestion(
        "Choose TWO letters A-E. Which TWO facilities at the leisure club have recently been improved?",
        "Which TWO facilities have recently been improved? (first answer)",
      ),
    ).toEqual({
      instructions: "Choose TWO letters A-E.",
      prompt: "Which TWO facilities at the leisure club have recently been improved?",
    });
  });

  it.each(["(first)", "(Answer 1 of 3)", "(1st choice)", "(any order)", "(1 of 2)"])(
    "strips %s when the instructions do not repeat the question",
    (tag) => {
      expect(multiSelectQuestion("Choose TWO letters, A–E.", `Which TWO things are mentioned? ${tag}`)).toEqual({
        instructions: "Choose TWO letters, A–E.",
        prompt: "Which TWO things are mentioned?",
      });
    },
  );

  it("keeps a real parenthesis", () => {
    expect(multiSelectQuestion("Choose TWO letters.", "Which TWO apply (in the UK)?").prompt).toBe(
      "Which TWO apply (in the UK)?",
    );
  });
});
