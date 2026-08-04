"use client";

// TEMPORARY design harness for the reading exam shell. Lives under /pricing so
// AuthGate lets it through without a session. Delete once the design is signed off.

import { ReadingExam } from "@/app/tests/(exam)/reading/reading-exam";
import type { CambridgeTest, ReadingPassage } from "@/data/cambridge/types";

const PARAS = [
  "Marie Curie is probably the most famous woman scientist who has ever lived. Born Maria Sklodowska in Poland in 1867, she is famous for her work on radioactivity, and was twice a winner of the Nobel Prize. With her husband, Pierre Curie, and Henri Becquerel, she was awarded the 1903 Nobel Prize for Physics, and was then sole winner of the 1911 Nobel Prize for Chemistry. She was the first woman to win a Nobel Prize.",
  "From childhood, Marie was remarkable for her prodigious memory, and at the age of 16 won a gold medal on completion of her secondary education. Because her father lost his savings through bad investment, she then had to take work as a teacher. From her earnings she was able to finance her sister Bronia's medical studies in Paris, on the understanding that Bronia would, in turn, later help her to get an education.",
  "In 1891 this promise was fulfilled and Marie went to Paris and began to study at the Sorbonne (the University of Paris). She often worked far into the night and lived on little more than bread and butter and tea. She came first in the examination in the physical sciences in 1893, and in 1894 was placed second in the examination in mathematical sciences. It was not until the spring of that year that she was introduced to Pierre Curie.",
  "The marriage of Pierre and Marie Curie in 1895 marked the start of a partnership that was soon to achieve results of world significance. Following Henri Becquerel's discovery in 1896 of a new phenomenon, which Marie later called 'radioactivity', Marie Curie decided to find out if the radioactivity discovered in uranium was to be found in other elements. She discovered that this was true for thorium.",
];

const passage = (number: 1 | 2 | 3, groups: ReadingPassage["groups"], range: [number, number]): ReadingPassage => ({
  number,
  title: "The life and work of Marie Curie",
  paragraphs: PARAS.map((text) => ({ text })),
  questionRange: range,
  groups,
});

const test: CambridgeTest = {
  bookId: "preview",
  testNumber: 1,
  reading: [
    passage(
      1,
      [
        {
          range: [1, 3],
          type: "true_false_not_given",
          instructions:
            "Choose TRUE if the statement agrees with the information given in the text, choose FALSE if the statement contradicts the information, or choose NOT GIVEN if there is no information on this.",
          items: [
            { number: 1, prompt: "Marie Curie's husband was a joint winner of both Marie's Nobel Prizes." },
            { number: 2, prompt: "Marie became interested in science when she was a child." },
            { number: 3, prompt: "Marie was able to attend the Sorbonne because of her sister's financial contribution." },
          ],
        },
        {
          range: [4, 6],
          type: "note_completion",
          instructions: "Complete the notes. Write ONE WORD ONLY from the text for each answer.",
          title: "Marie Curie's research on radioactivity",
          context:
            "• When uranium was discovered to be radioactive, Marie Curie found that the element called 4_____ had the same property.\n• Marie and Pierre Curie's research into the radioactivity of the mineral known as 5_____ led to the discovery of two new elements.\n• In 1911, Marie Curie received recognition for her work on the element 6_____.",
          items: [
            { number: 4, prompt: "4_____" },
            { number: 5, prompt: "5_____" },
            { number: 6, prompt: "6_____" },
          ],
        },
      ],
      [1, 6],
    ),
    passage(
      2,
      [
        {
          range: [7, 8],
          type: "multiple_choice_multi",
          instructions: "Choose TWO correct answers.",
          items: [
            {
              number: 7,
              prompt:
                "The list below gives some of the advantages of employing older workers. Which TWO advantages are mentioned by the writer of the text?",
              options: [
                { label: "A", text: "They are less likely to be involved in careless accidents." },
                { label: "B", text: "They can predict areas that may cause trouble in the future." },
                { label: "C", text: "They are able to train younger workers." },
                { label: "D", text: "They can deal with unexpected problems." },
                { label: "E", text: "They are more conscientious." },
              ],
            },
            { number: 8, prompt: "" },
          ],
        },
        {
          range: [9, 12],
          type: "matching_features",
          instructions: "Choose the correct group, A–E, for each item. You may choose any group more than once.",
          title: "First invented or used by",
          choices: [
            { label: "A", text: "the Chinese" },
            { label: "B", text: "the Indians" },
            { label: "C", text: "the British" },
            { label: "D", text: "the Arabs" },
            { label: "E", text: "the Americans" },
          ],
          items: [
            { number: 9, prompt: "black powder" },
            { number: 10, prompt: "rocket-propelled arrows for fighting" },
            { number: 11, prompt: "rockets as war weapons" },
            { number: 12, prompt: "the rocket launcher" },
          ],
        },
      ],
      [7, 12],
    ),
    passage(
      3,
      [
        {
          range: [13, 15],
          type: "matching_sentence_endings",
          instructions:
            "Complete each sentence with the correct ending. Choose the correct answer and move it into the gap.",
          choices: [
            { label: "A", text: "she has the greatest knowledge of Elizabethan London." },
            { label: "B", text: "she started by seeking to understand how basic terms were used in the past." },
            { label: "C", text: "they worked as individuals rather than as a group." },
            { label: "D", text: "she examined how their methods evolved and changed." },
            { label: "E", text: "they used old ways of analysing written information for new purposes." },
          ],
          items: [
            { number: 13, prompt: "Harkness's research method was different to that of other writers because" },
            { number: 14, prompt: "Harkness's reconstruction of the 16th-century London scientific groups was new because" },
            { number: 15, prompt: "Harkness shows that the 16th-century London scientists were innovative because" },
          ],
        },
        {
          range: [16, 18],
          type: "multiple_choice",
          instructions: "Choose the correct letter, A, B, C or D.",
          items: [
            {
              number: 16,
              prompt: "What does the writer say about Harkness's book?",
              options: [
                { label: "A", text: "It is the first study of its kind." },
                { label: "B", text: "It maps London's scientific communities with precision." },
                { label: "C", text: "It relies too heavily on printed sources." },
                { label: "D", text: "It ignores the role of women." },
              ],
            },
            {
              number: 17,
              prompt: "Apothecaries in 16th-century London settled mainly in",
              options: [
                { label: "A", text: "Southwark." },
                { label: "B", text: "Lime Street." },
                { label: "C", text: "the parishes near St Paul's Cathedral." },
                { label: "D", text: "the King's Bench prison." },
              ],
            },
            {
              number: 18,
              prompt: "Clement Draper is described as",
              options: [
                { label: "A", text: "a clockmaker." },
                { label: "B", text: "a foreign craftsman." },
                { label: "C", text: "a once wealthy merchant." },
                { label: "D", text: "a university scholar." },
              ],
            },
          ],
        },
      ],
      [13, 18],
    ),
  ],
  listening: [] as unknown as CambridgeTest["listening"],
  writing: [] as unknown as CambridgeTest["writing"],
  speaking: [] as unknown as CambridgeTest["speaking"],
  answerKey: {} as CambridgeTest["answerKey"],
};

export default function ReadingPreviewPage() {
  // Dev-only: /pricing/* is public (AuthGate lets it through).
  if (process.env.NODE_ENV === "production") return null;
  const part =
    typeof window !== "undefined"
      ? Number(new URLSearchParams(window.location.search).get("part") || 0)
      : 0;
  // Same sidebar escape the real exam layout does, so measurements match.
  return (
    <div className="exam-shell flex flex-col min-h-screen w-screen min-[901px]:-ml-[180px]">
      <ReadingExam test={test} restrictToPart={part === 2 ? 2 : part === 3 ? 3 : undefined} />
    </div>
  );
}
