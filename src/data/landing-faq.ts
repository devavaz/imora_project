/**
 * The landing page's FAQ — the questions and the `FAQPage` markup, from one
 * array.
 *
 * ── Why this file exists ───────────────────────────────────────────────────
 * The five Q&As used to be a literal inside `src/app/page.tsx`, feeding
 * `FAQPage` JSON-LD and nothing else: the page shipped structured data for an
 * FAQ **that appeared nowhere on it**. The nearest visible copy was on
 * `/pricing#faq`, a different page.
 *
 * That is not a missed opportunity, it is a policy break. Google's structured
 * data guidelines require the marked-up content to be visible to the reader on
 * the page carrying the markup, and hidden FAQ markup is the exact pattern
 * spam actions cite. It was also buying nothing: FAQ rich results were retired
 * for all but government and health sites in 2023, so the page was carrying
 * the risk with none of the upside.
 *
 * Splitting the text out is what makes the fix permanent rather than a
 * one-time sync. `landing/faq.tsx` renders this array and `page.tsx` marks up
 * the same array, so the visible answer and the answer in the markup are the
 * same string by construction — there is no drift to police.
 *
 * ── Rules for an entry ─────────────────────────────────────────────────────
 * Plain text, no markup: it has to survive being read as a JSON-LD string.
 * Every count in an answer is pinned by `landing-facts.test.ts` (this file is
 * in its `ALL` list), so a figure edited here fails the suite unless the data
 * moved with it. Keep answers to a paragraph — an FAQ that needs two is a page
 * that needs a link.
 */

export interface LandingFaq {
  /** The question as a reader would ask it, not as we would title it. */
  q: string;
  /** One paragraph. Plain text — it is also the JSON-LD answer. */
  a: string;
}

export const LANDING_FAQ: readonly LandingFaq[] = [
  {
    q: "What is Imora?",
    a: "Imora is an education and career guidance platform for students in Uzbekistan. It covers the whole path in one place: IELTS preparation on real Cambridge tests with AI marking, choosing a study destination from 29 country tracks, building the application with a mentor, and mapping the careers a degree actually leads to.",
  },
  {
    q: "Which IELTS skills does Imora cover?",
    a: "All four: Listening, Reading, Writing (Task 1 and Task 2) and Speaking. There are 200+ authentic Cambridge and partner practice tests on a reconstruction of the computer-delivered exam screen, 2,700+ drills covering all 16 question types, and AI marking that scores writing and speaking against the four official criteria and quotes the phrases costing you marks.",
  },
  {
    q: "Which countries can I study in, and what do they require?",
    a: "Imora publishes 29 destination tracks — including Türkiye, South Korea, Italy, Germany, Poland, Hungary, the United Kingdom, Canada, the United States, Japan, the UAE and Malaysia — each with its published annual fee range, its application deadline and the score it asks for. Entry scores differ: Korea from IELTS 5.5, Türkiye and Italy from 6.0, Germany from 6.5. Seven destinations are not gated on IELTS at all but on German, TOEFL, JLPT or HSK, and each track states which.",
  },
  {
    q: "Does Imora help with choosing a career or a major?",
    a: "Yes. Imora maps 55 fields — from IT, finance and medicine to nuclear engineering, gemmology and speech therapy — as landscapes of real jobs rather than lists of majors. Each job says what a working day in it is, whether it requires a degree, how long it takes to a first salary, the English level it asks for, and whether you can do it remotely from Uzbekistan, only in the country you move to, or only by moving again.",
  },
  {
    q: "Is Imora free to use?",
    a: "The career maps are free and need no account. Imora free also includes one full test from every category, one drill per question type, and one vocabulary card. Pro unlocks the full test library, AI feedback, unlimited practice and the admission tracks.",
  },
];

/**
 * The `FAQPage` markup, derived from the array above.
 *
 * A function rather than a const so nothing can mutate a shared object between
 * the two renders that read it, and so the shape is built in one place if a
 * second surface ever needs it.
 */
export function faqPageSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: LANDING_FAQ.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
