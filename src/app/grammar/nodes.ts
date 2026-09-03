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

/**
 * Which student a node is for.
 *
 * The path is 43 nodes long, and 43 nodes is a wall to anyone who does not yet
 * know which of them are theirs. A candidate writing sentence fragments and one
 * chasing "frequent error-free sentences" are not early and late in the same
 * queue — they have different work, and showing each of them the other's makes
 * the road look longer than it is and the next step harder to find. So the
 * reader says where they are and the roadmap is the one for that answer.
 *
 * The split is the course's own argument, made in the preface: the foundation
 * and tense stages *reduce errors*, which is what gets a candidate to about
 * 6.5; complex sentences and precision *widen range and clean it up*, which is
 * the 6.5 → 7 work; register is what is left once the grammar is already right.
 *
 * **`lang` is the level's content language, and it is not decoration.** A
 * candidate at Band 7 is being assessed on reading English explanations of
 * English grammar, and a translation at that point is a crutch that costs them
 * the exposure. Below that it is the opposite: an Uzbek explanation is what
 * makes the rule land at all. The UI chrome is English at every level — see the
 * note on `COPY` in `stage.tsx`; this is about the lesson body and the
 * exercises, and it is an authoring rule, checked by `bodies.test.ts`.
 */
export type CurriculumLevel = "beginner" | "intermediate" | "advanced";

export const LEVELS: Record<
  CurriculumLevel,
  { label: string; band: string; lang: "uz" | "en" }
> = {
  beginner: { label: "Beginner", band: "Band 5.5–6.5", lang: "uz" },
  intermediate: { label: "Intermediate", band: "Band 6.5–7", lang: "uz" },
  advanced: { label: "Advanced", band: "Band 7+", lang: "en" },
};

export const LEVEL_ORDER: readonly CurriculumLevel[] = [
  "beginner",
  "intermediate",
  "advanced",
] as const;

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
  /**
   * The level whose roadmap carries this node — or `"all"` for the preface,
   * which explains the course and therefore belongs to whoever opens it.
   */
  level: CurriculumLevel | "all";
  rule: string;
};

/**
 * The roadmap one reader sees. Order is preserved, so a level's path is a
 * contiguous slice of the one curriculum rather than a reordering of it.
 *
 * Completion keys are `curriculum/<node id>` and owe nothing to level, so
 * switching level never orphans progress — a node finished as a Beginner is
 * still finished when it reappears under another level.
 */
export function nodesForLevel(level: CurriculumLevel): CurriculumNode[] {
  return NODES.filter((node) => node.level === "all" || node.level === level);
}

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
    level: "all",
    rule: "Grammatika qaysi bo'limlarda ball keltiradi va bu yo'l qanday tuzilgan.",
  },

  /* Asos — xatolarni kamaytiradi. Band 6.5 uchun yetarli. */
  {
    id: "clause",
    title: "Clause: subject + verb",
    glyph: "S+V",
    chapter: "foundation",
    level: "beginner",
    rule: "Har bir gapda bitta ega va bitta shaxsli fe'l bo'lishi shart. Fragment — Writing'da eng ko'p uchraydigan xato.",
  },
  {
    id: "agreement",
    title: "Subject–verb agreement",
    glyph: "-s",
    chapter: "foundation",
    level: "beginner",
    rule: "Uchinchi shaxs birlikdagi -s. Baholovchi eng ko'p sanaydigan grammatik xato.",
  },
  {
    id: "modals",
    title: "Modal verbs",
    glyph: "can",
    chapter: "foundation",
    level: "beginner",
    rule: "Modal'dan keyin to kelmaydi: can to do. Task 2'dagi har ikkinchi gapda modal bor — shakli buzilsa, gap buziladi.",
  },
  {
    id: "there-is-are",
    title: "There is and there are",
    glyph: "T-be",
    chapter: "foundation",
    level: "beginner",
    rule: "There have many people xatosi. Task 1 overview va Listening to'ldirishda borliq gaplari tinmay kerak bo'ladi.",
  },
  {
    id: "possessives",
    title: "Possessives and apostrophes",
    glyph: "'s",
    chapter: "foundation",
    level: "beginner",
    rule: "its va it's, books va book's. Bitta apostrof xatosi butun so'zni boshqa so'zga aylantiradi — Writing'da ham, Listening javobida ham.",
  },
  {
    id: "word-order",
    title: "Word order",
    glyph: "SVO",
    chapter: "foundation",
    level: "beginner",
    rule: "Ingliz tilida so'z tartibi erkin emas — ravish va to'ldiruvchining o'rni qat'iy.",
  },
  {
    id: "basic-connectors",
    title: "And, but, because, so",
    glyph: "and",
    chapter: "foundation",
    level: "beginner",
    rule: "Because'dan keyin gap keladi, nuqta emas. And/but bilan boshlangan har ikkinchi jumla fragment yoki run-on bo'lib chiqadi.",
  },
  {
    id: "punctuation",
    title: "Commas and full stops",
    glyph: ",",
    chapter: "foundation",
    level: "beginner",
    rule: "Comma splice — Task 2'da eng ko'p ball yo'qotadigan tinish belgisi xatosi.",
  },

  /* Zamonlar — vaqtni to'g'ri ko'rsatish. */
  {
    id: "present-simple-continuous",
    title: "Present simple vs continuous",
    glyph: "now",
    chapter: "time",
    level: "beginner",
    rule: "Doimiy fakt va hozirgi jarayon farqi. Task 1 tavsifi va Speaking Part 1'da kerak.",
  },
  {
    id: "past-consistency",
    title: "Past simple and consistency",
    glyph: "-ed",
    chapter: "time",
    level: "beginner",
    rule: "Bir xatboshi ichida zamonni almashtirib yubormaslik — Speaking Part 2'da ham xuddi shunday.",
  },
  {
    id: "past-continuous",
    title: "Past continuous",
    glyph: "when",
    chapter: "time",
    level: "beginner",
    rule: "was doing — cho'zilgan fon, did — bitta voqea. Speaking Part 2 hikoyasida shu ikkisi aralashib ketadi.",
  },
  {
    id: "used-to",
    title: "Used to and would",
    glyph: "used",
    chapter: "time",
    level: "beginner",
    rule: "used to do va be used to doing — turli narsalar. Speaking Part 1 bolalik savollarida eng ko'p yanglishiladigan juftlik.",
  },
  {
    id: "present-perfect",
    title: "Present perfect",
    glyph: "have",
    chapter: "time",
    level: "beginner",
    rule: "since va for. Past simple bilan farqi — og'zaki javoblarda eng ko'p tuzatiladigan xato.",
  },
  {
    id: "past-perfect",
    title: "Past perfect in narrative",
    glyph: "had",
    chapter: "time",
    level: "beginner",
    rule: "Voqealar tartibini ko'rsatish. Speaking Part 2 hikoyasini band 7 darajasiga chiqaradi.",
  },
  {
    id: "future-forms",
    title: "Future forms",
    glyph: "will",
    chapter: "time",
    level: "beginner",
    rule: "will, going to, is likely to. Task 2 oqibatlari va Part 3 prognozlari shu yerdan chiqadi.",
  },

  /* Murakkab gap — 6 dan 7 ga. */
  {
    id: "parallelism",
    title: "Parallel structure",
    glyph: "||",
    chapter: "complex",
    level: "beginner",
    rule: "reading and to swim xatosi. Ro'yxatdagi har bir bo'lak bir xil shaklda bo'lishi shart — Task 2'da har xatboshida ro'yxat bor.",
  },
  {
    id: "relative-clauses",
    title: "Relative clauses",
    glyph: "who",
    chapter: "complex",
    level: "intermediate",
    rule: "which, who, that — va ularning tushirib qoldirilishi. Band 7 murakkabligiga eng arzon va eng ishonchli yo'l.",
  },
  {
    id: "conditionals",
    title: "Conditionals",
    glyph: "if",
    chapter: "complex",
    level: "intermediate",
    rule: "Task 2'da oqibat, Part 3'da faraz. Ikkinchi shart eng ko'p noto'g'ri tuziladi, aralash shart esa deyarli hech kimda yo'q.",
  },
  {
    id: "contrast",
    title: "Contrast and concession",
    glyph: "vs",
    chapter: "complex",
    level: "intermediate",
    rule: "although, despite, whereas — eng ko'p noto'g'ri ishlatiladigan uchlik.",
  },
  {
    id: "cause-effect",
    title: "Cause and effect links",
    glyph: "so",
    chapter: "complex",
    level: "intermediate",
    rule: "because of + gap va the reason is because. Task 2 sabab-oqibat zanjiri shu bog'lovchilarda turadi.",
  },
  {
    id: "noun-clauses",
    title: "Noun clauses",
    glyph: "that",
    chapter: "complex",
    level: "intermediate",
    rule: "the fact that, whether, what. Butun bir fikrni gap bo'lagi sifatida joylash.",
  },
  {
    id: "participle-clauses",
    title: "Participle clauses",
    glyph: "-ing",
    chapter: "complex",
    level: "intermediate",
    rule: "Ikkita gapni bittaga siqish. Baholovchi uchun band 7+ belgisi.",
  },

  /* Aniqlik — Listening va Reading'dagi yo'qolgan ballarni qaytaradi. */
  {
    id: "time-prepositions",
    title: "In, on, at for time",
    glyph: "date",
    chapter: "precision",
    level: "beginner",
    rule: "in 2010, on Monday, at 7:30. Task 1 sanalari va Listening javoblari shu uch so'zda turadi.",
  },
  {
    id: "word-forms",
    title: "Word forms: noun, verb, adjective",
    glyph: "form",
    chapter: "precision",
    level: "beginner",
    rule: "affect/effect, success/successful. Noto'g'ri turkumdagi so'z gapni ham, Listening javobini ham yaroqsiz qiladi.",
  },
  {
    id: "comparatives",
    title: "Comparatives",
    glyph: "-er",
    chapter: "precision",
    level: "beginner",
    rule: "more better taqiqlanadi. Task 1 taqqoslash shu shakllarda — than'siz comparativ ball olmaydi.",
  },
  {
    id: "articles",
    title: "Articles: a, an, the",
    glyph: "the",
    chapter: "precision",
    level: "intermediate",
    rule: "To'rttala bo'limda ham ball turadi va to'rttalasida ham eng ko'p takrorlanadi.",
  },
  {
    id: "reference",
    title: "Reference: it, this, they",
    glyph: "it",
    chapter: "precision",
    level: "intermediate",
    rule: "they, it, this egalari noaniq qolsa, butun xatboshi kim haqida ekani yo'qoladi. Coherence ball shu yerda ketadi.",
  },
  {
    id: "countability",
    title: "Countable and uncountable",
    glyph: "much",
    chapter: "precision",
    level: "intermediate",
    rule: "information, advice, research — sanoqsiz. much va many tanlovi shundan kelib chiqadi.",
  },
  {
    id: "quantifiers",
    title: "Quantifiers",
    glyph: "few",
    chapter: "precision",
    level: "intermediate",
    rule: "most of people, a large amount of people. Task 1 miqdor tili va Task 2 umumlashmalari shu xatolarda qoqiladi.",
  },
  {
    id: "plural-forms",
    title: "Plural forms in answers",
    glyph: "-es",
    chapter: "precision",
    level: "intermediate",
    rule: "Listening va Reading javobida tushib qolgan -s = yo'qolgan ball. Mezon emas, lekin xato.",
  },
  {
    id: "prepositions",
    title: "Dependent prepositions",
    glyph: "in",
    chapter: "precision",
    level: "intermediate",
    rule: "increase in, interested in, result of. Qoidadan chiqarilmaydi — juftlik sifatida yodlanadi.",
  },

  /* Akademik ohang — diapazonni kengaytiradi. */
  {
    id: "passive",
    title: "The passive",
    glyph: "was",
    chapter: "register",
    level: "advanced",
    rule: "Task 1 jarayon diagrammalari va shaxssiz akademik ohang uchun.",
  },
  {
    id: "reported-speech",
    title: "Reported speech",
    glyph: "said",
    chapter: "register",
    level: "advanced",
    rule: "Backshift and reporting verbs. Retelling what people said in Part 2 without dragging every verb into the past.",
  },
  {
    id: "nominalisation",
    title: "Nominalisation",
    glyph: "-ion",
    chapter: "register",
    level: "advanced",
    rule: "Fe'lni otga aylantirish — akademik zichlikni oshiradigan asosiy vosita.",
  },
  {
    id: "gerund-infinitive",
    title: "Gerund vs infinitive",
    glyph: "stop",
    chapter: "register",
    level: "advanced",
    rule: "Stop doing is not stop to do. Examiners read verb-pattern errors as basic — one per essay caps your range score.",
  },
  {
    id: "hedging",
    title: "Hedging and certainty",
    glyph: "may",
    chapter: "register",
    level: "advanced",
    rule: "may, tend to, is likely to. Reading'dagi Not Given ham shu tildan o'qiladi.",
  },
  {
    id: "modal-perfect",
    title: "Modal perfects",
    glyph: "done",
    chapter: "register",
    level: "advanced",
    rule: "Should have done, must have been. Criticism and past speculation in Task 2 conclusions and Speaking Part 3.",
  },
  {
    id: "comparison",
    title: "Comparison language",
    glyph: "than",
    chapter: "register",
    level: "advanced",
    rule: "Task 1'da ma'lumotni taqqoslash tili — twice as many, a slight rise in.",
  },
  {
    id: "inversion",
    title: "Inversion",
    glyph: "rare",
    chapter: "register",
    level: "advanced",
    rule: "Rarely, not only, had I known. One inverted sentence in a Task 2 conclusion signals Band 8 control.",
  },
  {
    id: "cleft",
    title: "Cleft sentences",
    glyph: "what",
    chapter: "register",
    level: "advanced",
    rule: "It is X that, what matters is. Emphasis without new vocabulary — the difference between a flat and a native-sounding Part 3 answer.",
  },
  {
    id: "unreal-past",
    title: "Wish and unreal past",
    glyph: "wish",
    chapter: "register",
    level: "advanced",
    rule: "Wish, if only, it's time. Past forms for present wishes — Part 2 regrets and Task 2 alternatives.",
  },
  {
    id: "ellipsis",
    title: "Ellipsis and substitution",
    glyph: "ones",
    chapter: "register",
    level: "advanced",
    rule: "Do so, one/ones, so/not. Deleting the repeated half of a sentence — cohesion without repetition.",
  },
];
