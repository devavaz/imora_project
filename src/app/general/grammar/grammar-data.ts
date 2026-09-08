/**
 * The Grammar Path — content for /general/grammar.
 *
 * Twelve lessons on one road, chess-style: an Opening you cannot skip, a
 * Middlegame where tenses start interacting, an Endgame of the structures
 * learners stall on. Each lesson carries the one rule it teaches, a matched
 * pair of specimens (the right sentence and the wrong one learners actually
 * write), and three drills.
 *
 * `glyph` is the lesson's *piece* — the particle it teaches, shown on the tile
 * and echoed as the decorative token floating beside the path. Keep it two or
 * three characters; the tile is 96px and the display face does not wrap.
 *
 * Content lives here rather than in the database on purpose: this path is
 * fixed, short, and read on every visit. When it grows past a chapter or two,
 * or needs editing without a deploy, move it to the `curriculum` collection
 * (src/lib/db) and keep this shape as the row type.
 */

export type Chapter = "opening" | "middlegame" | "endgame";

export type Drill = {
  /** The sentence, with `___` marking the blank. */
  prompt: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  /** Shown after the answer lands, right or wrong. */
  why: string;
};

export type Lesson = {
  id: string;
  title: string;
  glyph: string;
  chapter: Chapter;
  /** Coach's line, in the speech bubble. One sentence, plain. */
  coach: string;
  /** The rule, in one sentence. */
  rule: string;
  right: { sentence: string; note: string };
  wrong: { sentence: string; note: string };
  drills: Drill[];
};

/**
 * The line between a lesson's teaser and the part Pro buys.
 *
 * Same split as the career map's (`lib/kasb/body.ts`) and for the same reason:
 * this data used to reach the browser whole. `grammar-path.tsx` imported
 * `LESSONS` directly, so all twelve lessons — the worked pair, the three
 * drills and **the answer key to every one of them** — sat in a JavaScript
 * chunk that every visitor downloaded, and the paywall was drawn over the top
 * of it in the browser.
 *
 * The teaser is the title, the glyph, the coach's line and the rule: enough to
 * say what the tile teaches and to keep the page worth indexing. What is
 * withheld is the demonstration and the practice — which is also where the
 * answers are.
 */
export const GATED_LESSON_KEYS = ["right", "wrong", "drills"] as const;

export type GatedLessonKey = (typeof GATED_LESSON_KEYS)[number];

/** A lesson's paid half. */
export type LessonBody = Pick<Lesson, GatedLessonKey>;

/** A lesson with that half removed — what a locked tile is built from. */
export type TeaserLesson = Omit<Lesson, GatedLessonKey> & Partial<LessonBody>;

export function stripLesson(lesson: Lesson): TeaserLesson {
  const teaser = { ...lesson } as Record<string, unknown>;
  for (const key of GATED_LESSON_KEYS) delete teaser[key];
  return teaser as TeaserLesson;
}

/**
 * The body already on this lesson, or `null` when it was stripped. A guard in
 * function form, so the stage can be handed a real `Lesson` with no cast.
 */
export function readLessonBody(lesson: TeaserLesson): LessonBody | null {
  if (!lesson.right || !lesson.wrong || !lesson.drills) return null;
  return { right: lesson.right, wrong: lesson.wrong, drills: lesson.drills };
}

export const CHAPTERS: Record<Chapter, { label: string; blurb: string }> = {
  opening: {
    label: "Opening",
    blurb: "The moves every sentence needs before anything else works.",
  },
  middlegame: {
    label: "Middlegame",
    blurb: "Tenses start interacting. This is where sentences gain time.",
  },
  endgame: {
    label: "Endgame",
    blurb: "The structures learners stall on, long after they can hold a conversation.",
  },
};

export const LESSONS: Lesson[] = [
  {
    id: "articles",
    title: "A, an, the",
    glyph: "the",
    chapter: "opening",
    coach: "Learn when English says a, when it says an, and when it says the.",
    rule: "Use a or an the first time you mention something. Use the once we both know which one you mean.",
    right: {
      sentence: "I bought **a** book. **The** book was about chess.",
      note: "New thing, then the same thing again.",
    },
    wrong: {
      sentence: "I bought **the** book. **A** book was about chess.",
      note: "The second sentence introduces a book we already met.",
    },
    drills: [
      {
        prompt: "She works at ___ university near the river.",
        options: ["a", "an", "the"],
        answer: 0,
        why: "University starts with a /juː/ sound — a consonant sound — so it takes a, not an.",
      },
      {
        prompt: "Can you pass me ___ salt?",
        options: ["a", "the", "an"],
        answer: 1,
        why: "There is one salt on this table and we can both see it, so it is the.",
      },
      {
        prompt: "He's ___ engineer.",
        options: ["a", "an", "the"],
        answer: 1,
        why: "Engineer opens with a vowel sound, so an. Jobs take a or an, never the.",
      },
    ],
  },
  {
    id: "plurals",
    title: "Plurals",
    glyph: "-es",
    chapter: "opening",
    coach: "Most plurals just take -s. Learn the handful that don't.",
    rule: "Add -s. After -s, -sh, -ch or -x add -es. A consonant plus -y becomes -ies.",
    right: {
      sentence: "two box**es**, three cit**ies**, four day**s**",
      note: "day keeps its -s: the y follows a vowel.",
    },
    wrong: {
      sentence: "two box**s**, three cit**ys**, four dai**es**",
      note: "Three different endings, three different rules.",
    },
    drills: [
      {
        prompt: "There are three ___ in the drawer.",
        options: ["knifes", "knives", "knifs"],
        answer: 1,
        why: "A few nouns swap -f for -ves: knife → knives, leaf → leaves, wife → wives.",
      },
      {
        prompt: "She took two ___ off work.",
        options: ["days", "daies", "dayes"],
        answer: 0,
        why: "The -ies rule needs a consonant before the y. In day the y follows a vowel, so plain -s.",
      },
      {
        prompt: "He owns two ___.",
        options: ["watchs", "watches", "watch"],
        answer: 1,
        why: "Words ending in -ch take -es, so the ending stays pronounceable.",
      },
    ],
  },
  {
    id: "be",
    title: "The verb be",
    glyph: "am",
    chapter: "opening",
    coach: "am, is, are — the first verb every learner needs.",
    rule: "am goes with I. is goes with he, she and it. are goes with you, we and they.",
    right: {
      sentence: "I **am** tired, she **is** busy, they **are** late.",
      note: "Three subjects, three forms.",
    },
    wrong: {
      sentence: "I **is** tired, she **are** busy, they **is** late.",
      note: "be is the one verb that changes for every person.",
    },
    drills: [
      {
        prompt: "My parents ___ from Bukhara.",
        options: ["is", "are", "am"],
        answer: 1,
        why: "Parents is plural — it behaves like they, so are.",
      },
      {
        prompt: "___ she your sister?",
        options: ["Is", "Are", "Am"],
        answer: 0,
        why: "Questions with be just move it to the front: she is → is she.",
      },
      {
        prompt: "I ___ not ready yet.",
        options: ["are", "am", "is"],
        answer: 1,
        why: "I always takes am, in statements and negatives alike.",
      },
    ],
  },
  {
    id: "present-simple",
    title: "Present simple",
    glyph: "does",
    chapter: "opening",
    coach: "Present simple is regular everywhere except he, she and it.",
    rule: "Use the bare verb. Add -s only for he, she and it.",
    right: {
      sentence: "She work**s** late. They work late.",
      note: "One -s, and only on the third person.",
    },
    wrong: {
      sentence: "She work late. They work**s** late.",
      note: "The -s has been given to the wrong subject.",
    },
    drills: [
      {
        prompt: "He ___ coffee every morning.",
        options: ["drink", "drinks", "drinking"],
        answer: 1,
        why: "He is third person singular, so the verb takes -s. Every morning tells you it is a habit.",
      },
      {
        prompt: "We ___ in Tashkent.",
        options: ["live", "lives"],
        answer: 0,
        why: "We takes the bare verb. Only he, she and it collect the -s.",
      },
      {
        prompt: "It ___ a lot in March.",
        options: ["rain", "rains"],
        answer: 1,
        why: "It counts as third person singular, so rains.",
      },
    ],
  },
  {
    id: "questions",
    title: "Questions & negatives",
    glyph: "?",
    chapter: "middlegame",
    coach: "do and does carry the question, so the main verb relaxes.",
    rule: "do and does take the tense and the -s. The main verb goes back to its bare form.",
    right: {
      sentence: "**Does** she **work** here? She **doesn't work** here.",
      note: "does holds the -s; work is bare.",
    },
    wrong: {
      sentence: "**Does** she **works** here? She **doesn't works** here.",
      note: "Two verbs marked for the same thing.",
    },
    drills: [
      {
        prompt: "___ they know the answer?",
        options: ["Do", "Does", "Are"],
        answer: 0,
        why: "They takes do. Does is reserved for he, she and it.",
      },
      {
        prompt: "He ___ eat meat.",
        options: ["doesn't", "don't", "isn't"],
        answer: 0,
        why: "He needs does, so the negative is doesn't — and eat stays bare.",
      },
      {
        prompt: "Where ___ your brother study?",
        options: ["do", "does", "is"],
        answer: 1,
        why: "Your brother is one person: does. Note that study loses nothing.",
      },
    ],
  },
  {
    id: "present-continuous",
    title: "Present continuous",
    glyph: "-ing",
    chapter: "middlegame",
    coach: "Use -ing for what is happening as you speak.",
    rule: "am, is or are plus -ing: happening right now, or around now.",
    right: {
      sentence: "Quiet — the baby **is sleeping**.",
      note: "Right now, as you speak.",
    },
    wrong: {
      sentence: "Quiet — the baby **sleeps**.",
      note: "That describes a habit, not this moment.",
    },
    drills: [
      {
        prompt: "They ___ for the bus right now.",
        options: ["wait", "are waiting"],
        answer: 1,
        why: "Right now is the signal for the continuous: are + waiting.",
      },
      {
        prompt: "I ___ to music at the moment.",
        options: ["listen", "am listening"],
        answer: 1,
        why: "At the moment pins it to now, so am listening.",
      },
      {
        prompt: "She ___ Spanish this year.",
        options: ["is learning", "learns"],
        answer: 0,
        why: "This year is a stretch around now, not a permanent habit — the continuous fits.",
      },
    ],
  },
  {
    id: "past-simple",
    title: "Past simple",
    glyph: "-ed",
    chapter: "middlegame",
    coach: "Regular past tense: add -ed, then let did take over.",
    rule: "Regular verbs add -ed. After did or didn't, the verb drops back to its bare form.",
    right: {
      sentence: "She walk**ed** home. **Did** she **walk** home?",
      note: "did carries the past; walk goes bare.",
    },
    wrong: {
      sentence: "**Did** she **walked** home?",
      note: "The past is marked twice.",
    },
    drills: [
      {
        prompt: "We ___ the film last night.",
        options: ["watch", "watched", "watching"],
        answer: 1,
        why: "Last night is finished time, so the past simple: watched.",
      },
      {
        prompt: "___ you finish the report?",
        options: ["Did", "Do", "Does"],
        answer: 0,
        why: "Did puts the question in the past and lets finish stay bare.",
      },
      {
        prompt: "He didn't ___ me.",
        options: ["called", "call"],
        answer: 1,
        why: "didn't is already past, so call keeps its bare form.",
      },
    ],
  },
  {
    id: "irregular-verbs",
    title: "Irregular verbs",
    glyph: "went",
    chapter: "middlegame",
    coach: "The most common verbs are the irregular ones. Meet the first three.",
    rule: "The everyday verbs don't take -ed — they change shape, and you learn them one at a time.",
    right: {
      sentence: "go → **went**, buy → **bought**, send → **sent**",
      note: "The more common the verb, the likelier it is irregular.",
    },
    wrong: {
      sentence: "go → **goed**, buy → **buyed**, send → **sended**",
      note: "Reasonable guesses. English disagrees.",
    },
    drills: [
      {
        prompt: "I ___ to the market yesterday.",
        options: ["goed", "went", "gone"],
        answer: 1,
        why: "went is the past of go. gone needs have in front of it.",
      },
      {
        prompt: "She ___ me a message.",
        options: ["sended", "sent"],
        answer: 1,
        why: "send → sent. The -d ending is doing the work of -ed.",
      },
      {
        prompt: "They ___ dinner at eight.",
        options: ["eated", "ate"],
        answer: 1,
        why: "eat → ate → eaten. Three forms, all worth memorising together.",
      },
    ],
  },
  {
    id: "quantifiers",
    title: "Countable & uncountable",
    glyph: "some",
    chapter: "endgame",
    coach: "Some nouns can't be counted — and they change the words around them.",
    rule: "Uncountable nouns take no plural -s. Use some, much and a little with them.",
    right: {
      sentence: "**some** advice, **much** water, **a little** money",
      note: "No plural, no a or an.",
    },
    wrong: {
      sentence: "**an** advice, **many** waters, **a** money",
      note: "All three try to count something uncountable.",
    },
    drills: [
      {
        prompt: "Can you give me ___ advice?",
        options: ["an", "some", "a"],
        answer: 1,
        why: "advice is uncountable. If you need to count it, say a piece of advice.",
      },
      {
        prompt: "How ___ money do you need?",
        options: ["many", "much"],
        answer: 1,
        why: "much goes with uncountables, many with things you can count.",
      },
      {
        prompt: "There aren't ___ chairs.",
        options: ["much", "many"],
        answer: 1,
        why: "Chairs are countable — you can have one, two, three — so many.",
      },
    ],
  },
  {
    id: "comparatives",
    title: "Comparatives",
    glyph: "-er",
    chapter: "endgame",
    coach: "Compare two things with -er, or with more. Never with both.",
    rule: "Short adjectives take -er and -est. Longer ones take more and most.",
    right: {
      sentence: "cheap**er**, **more** expensive, the cheap**est**",
      note: "One syllable takes the ending; three take the word.",
    },
    wrong: {
      sentence: "**more** cheap**er**, expensive**er**",
      note: "Doubled on the left, overloaded on the right.",
    },
    drills: [
      {
        prompt: "This road is ___ than that one.",
        options: ["more short", "shorter"],
        answer: 1,
        why: "short is one syllable, so it takes -er.",
      },
      {
        prompt: "It's the ___ film I've seen.",
        options: ["most interesting", "interestingest"],
        answer: 0,
        why: "interesting is four syllables — far past the point where -est stops working.",
      },
      {
        prompt: "Today is ___ than yesterday.",
        options: ["more warm", "warmer"],
        answer: 1,
        why: "One syllable again: warmer. Same for colder, older, faster.",
      },
    ],
  },
  {
    id: "prepositions-time",
    title: "Prepositions of time",
    glyph: "at",
    chapter: "endgame",
    coach: "at, on, in — three prepositions, three sizes of time.",
    rule: "at a clock time, on a day or date, in a month, season or year.",
    right: {
      sentence: "**at** 7pm, **on** Monday, **in** July",
      note: "The window widens from left to right.",
    },
    wrong: {
      sentence: "**in** 7pm, **at** Monday, **on** July",
      note: "Right words, wrong sizes.",
    },
    drills: [
      {
        prompt: "The class starts ___ 9 o'clock.",
        options: ["in", "on", "at"],
        answer: 2,
        why: "A point on the clock takes at. Same for at midnight and at noon.",
      },
      {
        prompt: "I was born ___ 1999.",
        options: ["at", "in", "on"],
        answer: 1,
        why: "Years, months and seasons are wide windows, so in.",
      },
      {
        prompt: "We'll meet ___ Friday.",
        options: ["in", "on", "at"],
        answer: 1,
        why: "Days and dates take on: on Friday, on 3 March.",
      },
    ],
  },
  {
    id: "present-perfect",
    title: "Present perfect",
    glyph: "have",
    chapter: "endgame",
    coach: "Link the past to right now with have and has.",
    rule: "have or has plus the past participle — for the past that still touches now. No finished time expression.",
    right: {
      sentence: "I **have lived** here **for** six years.",
      note: "Started in the past, still true.",
    },
    wrong: {
      sentence: "I **have lived** here **in 2019**.",
      note: "in 2019 is closed and finished — that needs the past simple.",
    },
    drills: [
      {
        prompt: "She ___ just left.",
        options: ["has", "have", "is"],
        answer: 0,
        why: "She takes has. just, already and yet are the present perfect's usual company.",
      },
      {
        prompt: "I ___ never been to Paris.",
        options: ["have", "has", "am"],
        answer: 0,
        why: "I takes have. never been covers your whole life up to now.",
      },
      {
        prompt: "We ___ here since May.",
        options: ["live", "have lived"],
        answer: 1,
        why: "since May runs from a point in the past to right now — the present perfect's job.",
      },
    ],
  },
];

export function chapterOf(lesson: Lesson) {
  return CHAPTERS[lesson.chapter];
}
