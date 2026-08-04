export type TfngAnswer = "TRUE" | "FALSE" | "NOT GIVEN";

export interface ArticleTfngItem {
  id: string;
  statement: string;
  answer: TfngAnswer;
}

export interface ArticleSummaryItem {
  id: string;
  /** Text before the blank. */
  before: string;
  /** Text after the blank. */
  after: string;
  answer: string;
  /** Acceptable variants (case-insensitive). */
  accept?: string[];
}

export interface ArticleQuestionSet {
  tfng: {
    instructions: string;
    items: ArticleTfngItem[];
  };
  summary: {
    instructions: string;
    title: string;
    items: ArticleSummaryItem[];
  };
}

export const ARTICLE_QUESTIONS: Record<string, ArticleQuestionSet> = {
  "rivers-running-dry": {
    tfng: {
      instructions:
        "Do the following statements agree with the information in the article? Write TRUE, FALSE or NOT GIVEN.",
      items: [
        {
          id: "q1",
          statement: "The Colorado River flows into the Gulf of California all year round.",
          answer: "FALSE",
        },
        {
          id: "q2",
          statement: "Irrigated agriculture accounts for roughly seven tenths of human river withdrawals.",
          answer: "TRUE",
        },
        {
          id: "q3",
          statement: "The Yellow River has reached the sea every year since 1999.",
          answer: "TRUE",
        },
        {
          id: "q4",
          statement: "The 1922 Colorado compact allocated less water than the river produces in an average year.",
          answer: "FALSE",
        },
        {
          id: "q5",
          statement: "Improving irrigation efficiency always reduces total consumption within a basin.",
          answer: "FALSE",
        },
        {
          id: "q6",
          statement: "Australia's Murray-Darling reform included buying back water entitlements from sellers.",
          answer: "TRUE",
        },
        {
          id: "q7",
          statement: "The 2014 pulse release proved the Colorado delta was permanently restored.",
          answer: "FALSE",
        },
      ],
    },
    summary: {
      instructions: "Complete the summary below. Choose NO MORE THAN TWO WORDS from the article for each answer.",
      title: "Closed basins and the limits of efficiency",
      items: [
        {
          id: "q8",
          before: "When withdrawals exceed reliable supply, the shortfall is often met by pumping from ",
          after: ", which are harder to see than reservoirs.",
          answer: "aquifers",
        },
        {
          id: "q9",
          before: "After 1999, Beijing imposed a ",
          after: " on provinces along the Yellow river.",
          answer: "basin-wide allocation",
          accept: ["basin wide allocation", "allocation"],
        },
        {
          id: "q10",
          before: "Warmer winters mean snowpack melts ",
          after: ", pushing water past reservoirs at the wrong time.",
          answer: "earlier",
          accept: ["earlier and faster"],
        },
        {
          id: "q11",
          before: "What actually cuts consumption is a hard cap on volume, with freedom to ",
          after: " the entitlement.",
          answer: "trade",
        },
        {
          id: "q12",
          before: "The 2014 pulse showed the delta was ",
          after: " rather than dead.",
          answer: "dormant",
        },
        {
          id: "q13",
          before: "The obstacle to restoring the delta was that no one had written it into the ",
          after: ".",
          answer: "ledger",
        },
      ],
    },
  },
};

export function findArticleQuestions(articleId: string): ArticleQuestionSet | undefined {
  return ARTICLE_QUESTIONS[articleId];
}

export interface ArticleScoreResult {
  correct: number;
  total: number;
  byId: Record<string, boolean>;
}

function norm(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function isSummaryCorrect(item: ArticleSummaryItem, user: string | undefined): boolean {
  if (!user?.trim()) return false;
  const n = norm(user);
  if (norm(item.answer) === n) return true;
  return (item.accept ?? []).some((alt) => norm(alt) === n);
}

export function scoreArticleAnswers(
  questions: ArticleQuestionSet,
  answers: Record<string, string>,
): ArticleScoreResult {
  const byId: Record<string, boolean> = {};
  let correct = 0;

  for (const item of questions.tfng.items) {
    const ok = answers[item.id] === item.answer;
    byId[item.id] = ok;
    if (ok) correct += 1;
  }

  for (const item of questions.summary.items) {
    const ok = isSummaryCorrect(item, answers[item.id]);
    byId[item.id] = ok;
    if (ok) correct += 1;
  }

  const total = questions.tfng.items.length + questions.summary.items.length;
  return { correct, total, byId };
}

export function articleQuestionCount(questions: ArticleQuestionSet): number {
  return questions.tfng.items.length + questions.summary.items.length;
}
