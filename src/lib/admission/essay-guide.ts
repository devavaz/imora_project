/**
 * How to write a motivation letter — the teaching that sits beside the editor.
 *
 * Authored, not generated: every example is invented for this guide and is not
 * about a real applicant or a real programme. The samples are in English
 * because the letter is; the explanation around them is plain English too.
 *
 * Each part is one paragraph of the letter. A part carries the job of that
 * paragraph, the mistake most drafts make in it, and a weak and a strong
 * version of the same idea, so the difference is something the student can see
 * rather than be told.
 */

export type GuidePart = {
  key: "field" | "proof" | "university" | "plan";
  title: string;
  /** What this paragraph has to do, in one sentence. */
  job: string;
  /** The way most drafts go wrong here. */
  mistake: string;
  weak: string;
  strong: string;
  /** Why the strong one works — the transferable rule. */
  why: string;
};

export const GUIDE_PARTS: readonly GuidePart[] = [
  {
    key: "field",
    title: "Why this field",
    job: "Give one real moment that made you choose it.",
    mistake: "Opening with a big statement about the subject, or about how much you love it.",
    weak: "Since childhood I have been passionate about computer science, which is the future of the world.",
    strong:
      "At sixteen I rebuilt my school's timetable spreadsheet as a small script, and watched two hours of weekly work turn into two seconds.",
    why: "A moment someone can picture beats a feeling they have to take on trust.",
  },
  {
    key: "proof",
    title: "What you have done",
    job: "Show two or three things that prove the interest is real.",
    mistake: "Listing every certificate you own instead of choosing the ones that matter.",
    weak: "I have participated in many olympiads and courses and I am a hard-working and responsible student.",
    strong:
      "I placed third in my region's informatics olympiad and, for a local shop, built an order sheet that cut their daily counting from an hour to ten minutes.",
    why: "Name what you did and what changed. Adjectives about yourself prove nothing; results do.",
  },
  {
    key: "university",
    title: "Why this university",
    job: "Tie your plans to something specific this programme offers.",
    mistake: "Praising the university's ranking, which could be pasted into any other letter.",
    weak: "Your university is one of the best in the world, and I dream of studying in such a prestigious place.",
    strong:
      "The second-year Data Systems module, taught with a real company each term, is the kind of project work I have only been able to imitate on my own.",
    why: "If a sentence still works after you swap the university's name, it is not about this university.",
  },
  {
    key: "plan",
    title: "What you will do after",
    job: "Describe a believable next step, and where it leads.",
    mistake: "Promising to change the world, or to return and fix a whole industry.",
    weak: "After graduating I will become a great specialist and bring huge benefit to my country.",
    strong:
      "After the degree I want to work on logistics software, then bring that experience back to help Uzbek small businesses replace paper records.",
    why: "Small and concrete sounds honest. A modest plan you clearly understand is more convincing than a large one.",
  },
];

/**
 * Run through these before asking a mentor. Each is a yes/no the student can
 * answer alone, which is the point: a mentor's time is better spent on the
 * parts a checklist cannot judge.
 */
export const FINAL_CHECKS: readonly string[] = [
  "Would this letter still make sense if you swapped in another university's name? If yes, the third paragraph is not specific enough.",
  "Is there at least one sentence only you could have written — a real event, a real number?",
  "Have you cut phrases like \"since childhood\", \"passionate\" and \"prestigious\"?",
  "Does it sit inside the length the university asks for? Check their page; this guide's range is only a guess.",
  "Did you read it aloud once? Anything you stumble over, rewrite.",
];

/** The difference the student keeps mixing up, said once. */
export const LETTER_VS_STATEMENT =
  "A motivation letter answers \"why this programme, and why you?\" for one university, so it changes every time. A personal statement tells your own story once and is often reused across applications, mostly for UK and US routes. If a university names one of them, write that one; if it names neither, a motivation letter is the safe default.";
