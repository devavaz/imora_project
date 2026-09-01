/**
 * The IELTS Grammar Curriculum — the path's spine.
 *
 * Ordered by grammar's own logic, not by exam paper: each stage stands on the
 * one before it. What makes it an *IELTS* curriculum is the `rule` line —
 * every node names what the structure costs you, in which paper. A learner
 * should never have to guess why a lesson is here.
 *
 * This is deliberately not the A1–A2 road at `/general/grammar`. Some forms
 * appear on both (articles, plurals, present perfect) at different altitudes:
 * there the question is "I bought a book"; here it is which article goes
 * before an abstract noun in a Task 2 body paragraph, and why a missing -s
 * voids a Listening answer. Keep the framing exam-level or the two paths
 * become the same course twice.
 *
 * A node's body is `src/data/curriculum/lessons/<id>.mdx` — same id, no
 * registration step. Nodes without a file render the "being written" board.
 *
 * `glyph` is the node's token, shown on the 84px tile and beside the path.
 * Two to four characters; the display face does not wrap.
 */

export type CurriculumChapter =
  | "start"
  | "foundation"
  | "time"
  | "complex"
  | "precision"
  | "register";

export type CurriculumNode = {
  id: string;
  title: string;
  glyph: string;
  chapter: CurriculumChapter;
  rule: string;
};

export const CHAPTERS: Record<CurriculumChapter, { label: string }> = {
  start: { label: "Kirish" },
  foundation: { label: "Asos" },
  time: { label: "Zamonlar" },
  complex: { label: "Murakkab gap" },
  precision: { label: "Aniqlik" },
  register: { label: "Akademik ohang" },
};

export const NODES: CurriculumNode[] = [
  {
    id: "what-this-is",
    title: "Bu bo'lim nima",
    glyph: "?",
    chapter: "start",
    rule: "Grammatika qaysi bo'limlarda ball keltiradi va bu yo'l qanday tuzilgan.",
  },

  /* Asos — xatolarni kamaytiradi. Band 6.5 uchun yetarli. */
  {
    id: "clause",
    title: "Clause: subject + verb",
    glyph: "S+V",
    chapter: "foundation",
    rule: "Har bir gapda bitta ega va bitta shaxsli fe'l bo'lishi shart. Fragment — Writing'da eng ko'p uchraydigan xato.",
  },
  {
    id: "agreement",
    title: "Subject–verb agreement",
    glyph: "-s",
    chapter: "foundation",
    rule: "Uchinchi shaxs birlikdagi -s. Baholovchi eng ko'p sanaydigan grammatik xato.",
  },
  {
    id: "word-order",
    title: "Word order",
    glyph: "SVO",
    chapter: "foundation",
    rule: "Ingliz tilida so'z tartibi erkin emas — ravish va to'ldiruvchining o'rni qat'iy.",
  },
  {
    id: "punctuation",
    title: "Commas and full stops",
    glyph: ",",
    chapter: "foundation",
    rule: "Comma splice — Task 2'da eng ko'p ball yo'qotadigan tinish belgisi xatosi.",
  },

  /* Zamonlar — vaqtni to'g'ri ko'rsatish. */
  {
    id: "present-simple-continuous",
    title: "Present simple vs continuous",
    glyph: "now",
    chapter: "time",
    rule: "Doimiy fakt va hozirgi jarayon farqi. Task 1 tavsifi va Speaking Part 1'da kerak.",
  },
  {
    id: "past-consistency",
    title: "Past simple and consistency",
    glyph: "-ed",
    chapter: "time",
    rule: "Bir xatboshi ichida zamonni almashtirib yubormaslik — Speaking Part 2'da ham xuddi shunday.",
  },
  {
    id: "present-perfect",
    title: "Present perfect",
    glyph: "have",
    chapter: "time",
    rule: "since va for. Past simple bilan farqi — og'zaki javoblarda eng ko'p tuzatiladigan xato.",
  },
  {
    id: "past-perfect",
    title: "Past perfect in narrative",
    glyph: "had",
    chapter: "time",
    rule: "Voqealar tartibini ko'rsatish. Speaking Part 2 hikoyasini band 7 darajasiga chiqaradi.",
  },
  {
    id: "future-forms",
    title: "Future forms",
    glyph: "will",
    chapter: "time",
    rule: "will, going to, is likely to. Task 2 oqibatlari va Part 3 prognozlari shu yerdan chiqadi.",
  },

  /* Murakkab gap — 6 dan 7 ga. */
  {
    id: "relative-clauses",
    title: "Relative clauses",
    glyph: "who",
    chapter: "complex",
    rule: "which, who, that. Band 7 murakkabligiga eng arzon va eng ishonchli yo'l.",
  },
  {
    id: "conditionals",
    title: "Conditionals",
    glyph: "if",
    chapter: "complex",
    rule: "Task 2'da oqibat, Part 3'da faraz. Ikkinchi shart gapi eng ko'p noto'g'ri tuziladi.",
  },
  {
    id: "contrast",
    title: "Contrast and concession",
    glyph: "vs",
    chapter: "complex",
    rule: "although, despite, whereas — eng ko'p noto'g'ri ishlatiladigan uchlik.",
  },
  {
    id: "noun-clauses",
    title: "Noun clauses",
    glyph: "that",
    chapter: "complex",
    rule: "the fact that, whether, what. Butun bir fikrni gap bo'lagi sifatida joylash.",
  },
  {
    id: "participle-clauses",
    title: "Participle clauses",
    glyph: "-ing",
    chapter: "complex",
    rule: "Ikkita gapni bittaga siqish. Baholovchi uchun band 7+ belgisi.",
  },

  /* Aniqlik — Listening va Reading'dagi yo'qolgan ballarni qaytaradi. */
  {
    id: "articles",
    title: "Articles: a, an, the",
    glyph: "the",
    chapter: "precision",
    rule: "To'rttala bo'limda ham ball turadi va to'rttalasida ham eng ko'p takrorlanadi.",
  },
  {
    id: "countability",
    title: "Countable and uncountable",
    glyph: "much",
    chapter: "precision",
    rule: "information, advice, research — sanoqsiz. much va many tanlovi shundan kelib chiqadi.",
  },
  {
    id: "plural-forms",
    title: "Plural forms in answers",
    glyph: "-es",
    chapter: "precision",
    rule: "Listening va Reading javobida tushib qolgan -s = yo'qolgan ball. Mezon emas, lekin xato.",
  },
  {
    id: "prepositions",
    title: "Dependent prepositions",
    glyph: "in",
    chapter: "precision",
    rule: "increase in, interested in, result of. Qoidadan chiqarilmaydi — juftlik sifatida yodlanadi.",
  },

  /* Akademik ohang — diapazonni kengaytiradi. */
  {
    id: "passive",
    title: "The passive",
    glyph: "was",
    chapter: "register",
    rule: "Task 1 jarayon diagrammalari va shaxssiz akademik ohang uchun.",
  },
  {
    id: "nominalisation",
    title: "Nominalisation",
    glyph: "-ion",
    chapter: "register",
    rule: "Fe'lni otga aylantirish — akademik zichlikni oshiradigan asosiy vosita.",
  },
  {
    id: "hedging",
    title: "Hedging and certainty",
    glyph: "may",
    chapter: "register",
    rule: "may, tend to, is likely to. Reading'dagi Not Given ham shu tildan o'qiladi.",
  },
  {
    id: "comparison",
    title: "Comparison language",
    glyph: "than",
    chapter: "register",
    rule: "Task 1'da ma'lumotni taqqoslash tili — twice as many, a slight rise in.",
  },
];
