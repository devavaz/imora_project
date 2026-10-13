import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { InstructionBlocks, renderInstructions } from "./instructions";

const html = (text: string) => renderToStaticMarkup(<>{renderInstructions(text)}</>);
const blocks = (text: string) => renderToStaticMarkup(<InstructionBlocks text={text} />);

/**
 * The word limit is one bold phrase however the book words it. A fixed list of
 * spellings bolded "NO" and left "MORE THAN ONE NUMBER" plain.
 */
describe("renderInstructions", () => {
  it.each([
    ["Write NO MORE THAN ONE NUMBER for each answer.", "NO MORE THAN ONE NUMBER"],
    ["Write NO MORE THAN TWO NUMBERS for each answer.", "NO MORE THAN TWO NUMBERS"],
    ["Write NO MORE THAN THREE WORDS OR A NUMBER for each answer.", "NO MORE THAN THREE WORDS OR A NUMBER"],
    ["Write ONE WORD for each answer.", "ONE WORD"],
    ["Write ONE WORD AND/OR A NUMBER for each answer.", "ONE WORD AND/OR A NUMBER"],
  ])("bolds the whole limit in %j", (text, limit) => {
    expect(html(text)).toContain(`<strong class="font-bold text-black">${limit}</strong>`);
  });

  it("does not bold a stray capital letter or an option range", () => {
    const out = html("Choose the correct letter, A, B or C. A number of answers are possible.");
    expect(out).not.toContain("<strong");
  });

  it("still bolds the verdict words and answer counts", () => {
    expect(html("Choose TWO letters, A-E.")).toContain(">TWO</strong>");
    expect(html("Write TRUE if the statement agrees")).toContain(">TRUE</strong>");
  });
});

describe("InstructionBlocks", () => {
  it("drops a line that only repeats the question range", () => {
    expect(blocks("Questions 16–20\nWhat is planned for each facility?")).not.toContain("Questions 16");
  });

  it("prints a title left on the end of the instructions as a heading", () => {
    const own = blocks("Choose the correct letter, A, B or C.\n\nGlobal Design Competition");
    expect(own).toContain('font-bold">Global Design Competition</p>');
    const glued = blocks("Write ONE WORD ONLY for each answer. Paxton Nature Reserve.");
    expect(glued).toContain('font-bold">Paxton Nature Reserve</p>');
  });

  it("leaves a closing instruction sentence as an instruction", () => {
    const out = blocks("Complete the notes below.\nWrite your answers in boxes 1-5 on your answer sheet.");
    expect(out).not.toContain("text-[17px]");
    const example = blocks("Complete the table. The first one has been done as an example.");
    expect(example).not.toContain("text-[17px]");
  });

  it("keeps NB with the sentence it introduces", () => {
    expect(blocks("NB You may use any letter more than once.")).toContain(
      "<p>NB You may use any letter more than once.</p>",
    );
  });
});
