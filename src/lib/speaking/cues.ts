/**
 * Part 2 cue cards for the speaking gym.
 * Fallback bank when catalog is empty; live cues load from Cambridge via API.
 */

export interface CueCard {
  id: string;
  topic: string;
  bullets: string[];
  /** e.g. "Cambridge 18 · Test 2" */
  source?: string;
  bookId?: string;
  testNumber?: number;
}

export function cuePrompt(c: CueCard): string {
  return `${c.topic}\nYou should say: ${c.bullets.join("; ")}.`;
}

/** Pick from a bank (live catalog or fallback). */
export function pickCueFrom(
  bank: CueCard[],
  excludeId?: string,
  seed?: number,
): CueCard {
  const list = bank.length > 0 ? bank : CUE_CARDS;
  const pool = excludeId ? list.filter((c) => c.id !== excludeId) : list;
  if (pool.length === 0) return list[0] ?? CUE_CARDS[0]!;
  const r =
    typeof seed === "number"
      ? Math.abs(Math.sin(seed) * 10000) % 1
      : Math.random();
  return pool[Math.floor(r * pool.length)]!;
}

/** @deprecated Prefer pickCueFrom(bank) after loading catalog. */
export function pickCue(excludeId?: string, seed?: number): CueCard {
  return pickCueFrom(CUE_CARDS, excludeId, seed);
}

export const CUE_CARDS: CueCard[] = [
  {
    id: "book-influence",
    topic: "Describe a book that had a major influence on you.",
    bullets: [
      "what book it is and who wrote it",
      "when you read it",
      "what it is about",
      "and explain why it influenced you",
    ],
  },
  {
    id: "place-relax",
    topic: "Describe a place you go to relax.",
    bullets: [
      "where it is",
      "how often you go there",
      "what you do there",
      "and explain why it helps you relax",
    ],
  },
  {
    id: "person-admire",
    topic: "Describe a person you admire.",
    bullets: [
      "who this person is",
      "how you know them",
      "what they are like",
      "and explain why you admire them",
    ],
  },
  {
    id: "skill-learned",
    topic: "Describe a skill you learned that is useful.",
    bullets: [
      "what the skill is",
      "how you learned it",
      "how often you use it",
      "and explain why it is useful",
    ],
  },
  {
    id: "memorable-trip",
    topic: "Describe a memorable journey you have taken.",
    bullets: [
      "where you went",
      "who you went with",
      "what happened",
      "and explain why it was memorable",
    ],
  },
  {
    id: "favourite-meal",
    topic: "Describe a meal you really enjoyed.",
    bullets: [
      "what you ate",
      "where you had it",
      "who you were with",
      "and explain why you enjoyed it",
    ],
  },
  {
    id: "helpful-app",
    topic: "Describe an app or website that is useful for you.",
    bullets: [
      "what it is",
      "how often you use it",
      "what you use it for",
      "and explain why it is useful",
    ],
  },
  {
    id: "childhood-game",
    topic: "Describe a game you played as a child.",
    bullets: [
      "what the game was",
      "who you played with",
      "how you played it",
      "and explain why you liked it",
    ],
  },
  {
    id: "public-event",
    topic: "Describe a public event you attended.",
    bullets: [
      "what the event was",
      "when and where it happened",
      "what you did there",
      "and explain how you felt about it",
    ],
  },
  {
    id: "important-decision",
    topic: "Describe an important decision you made.",
    bullets: [
      "what the decision was",
      "when you made it",
      "what the result was",
      "and explain why it was important",
    ],
  },
  {
    id: "favourite-season",
    topic: "Describe your favourite season of the year.",
    bullets: [
      "what season it is",
      "what the weather is like",
      "what you usually do then",
      "and explain why you like it",
    ],
  },
  {
    id: "gift-received",
    topic: "Describe a gift you received that was special.",
    bullets: [
      "what the gift was",
      "who gave it to you",
      "when you received it",
      "and explain why it was special",
    ],
  },
  {
    id: "outdoor-activity",
    topic: "Describe an outdoor activity you enjoy.",
    bullets: [
      "what the activity is",
      "where you do it",
      "who you do it with",
      "and explain why you enjoy it",
    ],
  },
  {
    id: "interesting-job",
    topic: "Describe a job you think is interesting.",
    bullets: [
      "what the job is",
      "what people do in this job",
      "what skills it needs",
      "and explain why you find it interesting",
    ],
  },
  {
    id: "film-story",
    topic: "Describe a film or TV show that told a strong story.",
    bullets: [
      "what it was called",
      "what it was about",
      "when you watched it",
      "and explain why the story was strong",
    ],
  },
  {
    id: "neighbour",
    topic: "Describe a neighbour you know well.",
    bullets: [
      "who they are",
      "how long you have known them",
      "how you interact",
      "and explain how you feel about them",
    ],
  },
  {
    id: "local-market",
    topic: "Describe a market you have visited.",
    bullets: [
      "where it is",
      "what people buy there",
      "what it is like",
      "and explain why you went there",
    ],
  },
  {
    id: "challenge",
    topic: "Describe a challenge you faced and overcame.",
    bullets: [
      "what the challenge was",
      "when it happened",
      "how you dealt with it",
      "and explain what you learned",
    ],
  },
  {
    id: "teacher",
    topic: "Describe a teacher who influenced you.",
    bullets: [
      "who they were",
      "what they taught",
      "how they taught",
      "and explain how they influenced you",
    ],
  },
  {
    id: "future-plan",
    topic: "Describe a plan you have for the near future.",
    bullets: [
      "what the plan is",
      "when you want to do it",
      "how you will prepare",
      "and explain why it matters to you",
    ],
  },
];
