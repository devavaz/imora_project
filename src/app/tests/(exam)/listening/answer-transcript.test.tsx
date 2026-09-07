import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AnswerTranscript } from "./answer-transcript";
import type { QuestionGroup } from "@/data/cambridge/types";

const TRANSCRIPT = [
  "Receptionist: Good morning, Riverside Leisure Centre.",
  "Caller: I'd like to book lessons. My surname is Fairchild.",
  "Receptionist: And what day suits you? We have space on Thursday.",
  "Caller: Thursday is perfect.",
].join("\n");

const group = (numbers: number[]): QuestionGroup =>
  ({
    range: [numbers[0], numbers[numbers.length - 1]],
    type: "note_completion",
    items: numbers.map((n) => ({ number: n, prompt: `blank ${n}` })),
  }) as QuestionGroup;

function render(node: React.ReactElement) {
  return renderToStaticMarkup(node);
}

describe("AnswerTranscript", () => {
  it("marks each answer where it was said, with its question number", () => {
    const html = render(
      <AnswerTranscript
        transcript={TRANSCRIPT}
        groups={[group([1, 2])]}
        correctAnswers={{ 1: "Fairchild", 2: "Thursday" }}
        range={[1, 2]}
        isCorrect={() => true}
      />,
    );
    expect(html).toContain('data-answer-q="1"');
    expect(html).toContain('data-answer-q="2"');
    expect(html).toContain("Q1");
    expect(html).toContain("Fairchild");
  });

  it("colours a missed answer differently from a correct one", () => {
    const wrong = render(
      <AnswerTranscript
        transcript={TRANSCRIPT}
        groups={[group([1])]}
        correctAnswers={{ 1: "Fairchild" }}
        range={[1, 1]}
        isCorrect={() => false}
      />,
    );
    expect(wrong).toContain("bg-rose-200/80");
    expect(wrong).not.toContain("bg-emerald-200/70");
  });

  it("keeps the speaker chips — the mark sits inside the turn, not beside it", () => {
    const html = render(
      <AnswerTranscript
        transcript={TRANSCRIPT}
        groups={[group([1])]}
        correctAnswers={{ 1: "Fairchild" }}
        range={[1, 1]}
        isCorrect={() => true}
      />,
    );
    expect(html).toContain("Receptionist");
    expect(html).toContain("Caller");
    // The marked words stay inline in the same paragraph as the rest of their
    // line. Splitting the raw transcript on the anchor offsets instead put every
    // highlight on its own block and broke the sentence into three.
    expect(html).toMatch(/<p[^>]*>[^<]*My surname is <mark/);
  });

  it("falls back to the plain transcript when nothing can be located", () => {
    const html = render(
      <AnswerTranscript
        transcript={TRANSCRIPT}
        groups={[group([1])]}
        correctAnswers={{ 1: "B" }}
        range={[1, 1]}
        isCorrect={() => true}
      />,
    );
    expect(html).not.toContain("data-answer-q");
    expect(html).toContain("Riverside Leisure Centre");
  });

  it("ignores answers from another section of the same paper", () => {
    const html = render(
      <AnswerTranscript
        transcript={TRANSCRIPT}
        groups={[group([31])]}
        correctAnswers={{ 1: "Fairchild", 31: "Thursday" }}
        range={[31, 40]}
        isCorrect={() => true}
      />,
    );
    expect(html).toContain('data-answer-q="31"');
    expect(html).not.toContain('data-answer-q="1"');
  });
});

describe("replay", () => {
  const group = ({
    range: [1, 1],
    type: "note_completion",
    items: [{ number: 1, prompt: "blank 1" }],
  }) as QuestionGroup;

  it("offers a replay button only where the episode has been aligned", () => {
    const withTimings = renderToStaticMarkup(
      <AnswerTranscript
        transcript={TRANSCRIPT}
        groups={[group]}
        correctAnswers={{ 1: "Fairchild" }}
        range={[1, 1]}
        timings={{ 1: { at: 12, from: 8, to: 18 } }}
        onReplay={() => {}}
        isCorrect={() => true}
      />,
    );
    expect(withTimings).toContain("Hear question 1 again");

    const withoutTimings = renderToStaticMarkup(
      <AnswerTranscript
        transcript={TRANSCRIPT}
        groups={[group]}
        correctAnswers={{ 1: "Fairchild" }}
        range={[1, 1]}
        isCorrect={() => true}
      />,
    );
    expect(withoutTimings).not.toContain("Hear question 1 again");
    // …and still says something useful about the audio it cannot seek.
    expect(withoutTimings).toContain("Play the audio above");
  });
});
