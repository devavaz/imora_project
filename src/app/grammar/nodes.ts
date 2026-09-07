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
 * The path is 62 nodes long, and 62 nodes is a wall to anyone who does not yet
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

/**
 * A lesson, or the checkpoint that closes a chapter.
 *
 * A checkpoint has no body and no exercises file of its own: it deals mixed
 * practice drawn from the lessons above it (`buildCheckpointQueue`). It exists
 * because finishing nine foundation lessons one at a time is nine blocked
 * practice sets, and blocked practice is what makes a rule feel learned without
 * being retrievable — the reader never once has to work out *which* rule the
 * sentence in front of them wants, which is the only question the exam asks.
 */
export type CurriculumNodeKind = "lesson" | "checkpoint";

export type CurriculumNode = {
  id: string;
  title: string;
  glyph: string;
  chapter: CurriculumChapter;
  /** Absent means `"lesson"` — most nodes are one. */
  kind?: CurriculumNodeKind;
  /**
   * Nodes this one stands on. Ids, and every one of them earlier on the road.
   *
   * Declared rather than inferred from chapter order because the dependency is
   * about the *structure*, not the position: `mixed-conditionals` needs
   * `conditionals` and nothing else in between, and `reduced-relative-clauses`
   * is unreadable without `relative-clauses` however many precision lessons sit
   * between them. Once every node is reachable, "earlier on the road" stops
   * being a guarantee that the reader has met the thing this one assumes.
   *
   * Rendered as a chip on the lesson, never a lock: a reader who wants to read
   * ahead is allowed to, and being told what they are missing is more useful
   * than being stopped.
   */
  prereq?: string[];
  /**
   * The level whose roadmap carries this node — or `"all"` for the preface,
   * which explains the course and therefore belongs to whoever opens it.
   */
  level: CurriculumLevel | "all";
  rule: string;
};

/**
 * The road one reader walks: every lesson and checkpoint, plus their preface.
 *
 * **Level is a starting point, not a filter.** It used to be a filter, and the
 * three roads were disjoint sets — which meant an Intermediate reader had no
 * tenses, no articles-before-articles, no punctuation, while an Advanced reader
 * got `mixed-conditionals` on a road that did not contain `conditionals` and
 * `reduced-relative-clauses` on one without `relative-clauses`. Every
 * prerequisite chain crossed a boundary and every boundary was a wall. The
 * problem that split was solving is real — 80 nodes is a wall of a different
 * kind — but it was solved by deleting content from the reader's view rather
 * than by telling them where to start.
 *
 * So the road is now whole, and `startIndexFor` says where the reader's own
 * work begins. Everything before that is theirs to skip or check; everything
 * after is the road ahead.
 *
 * The one thing still filtered is the preface. There are three, one per level,
 * and each argues for *that* reader's road — showing all three would open the
 * course by making the same case three times in two languages.
 *
 * Completion keys are `curriculum/<node id>` and owe nothing to level, so
 * changing level never orphans progress.
 */
export function roadFor(level: CurriculumLevel): CurriculumNode[] {
  return NODES.filter(
    (node) => node.chapter !== "start" || node.level === level || node.level === "all",
  );
}

/**
 * Where this reader's own work starts on the road returned by `roadFor`.
 *
 * The first node carrying their level. Everything before it is foundation —
 * reachable, tickable, and not what they are here for; everything from it on is
 * the path the level was chosen to describe.
 *
 * Falls back to just past the preface, so a level whose nodes all moved
 * elsewhere still opens somewhere sensible rather than at −1.
 */
export function startIndexFor(level: CurriculumLevel): number {
  const road = roadFor(level);
  const at = road.findIndex((node) => node.level === level && node.chapter !== "start");
  return at === -1 ? Math.min(1, road.length - 1) : at;
}

/**
 * The lessons a checkpoint tests: the unbroken run behind it.
 *
 * Chapter-scoped until the road became one road, at which point `complex` held
 * two checkpoints and "every lesson in this chapter" made the intermediate one
 * demand the nine advanced lessons after it. The run is what a checkpoint has
 * always meant — everything since the last time the reader was tested — and it
 * needs no data of its own to say so.
 */
export function checkpointCovers(
  road: readonly CurriculumNode[],
  checkpointId: string,
): CurriculumNode[] {
  const at = road.findIndex((n) => n.id === checkpointId);
  if (at === -1) return [];
  const covered: CurriculumNode[] = [];
  for (let i = at - 1; i >= 0; i--) {
    const node = road[i];
    if (node.kind === "checkpoint") break;
    if (node.chapter === "start") break;
    covered.push(node);
  }
  return covered.reverse();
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
    level: "beginner",
    rule: "Grammatika qaysi bo'limlarda ball keltiradi va bu yo'l qanday tuzilgan.",
  },
  {
    id: "what-this-is-intermediate",
    title: "Bu bo'lim nima",
    glyph: "?",
    chapter: "start",
    level: "intermediate",
    rule: "6.5 dan 7 ga o'tish qaysi tuzilmalarda hal bo'ladi va bu yo'l shuni qanday beradi.",
  },
  {
    id: "what-this-is-advanced",
    title: "What this section is",
    glyph: "?",
    chapter: "start",
    level: "advanced",
    rule: "What separates a Band 7 script from a Band 8 one, and how this road is built to close that gap.",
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
    id: "question-forms",
    title: "Question forms",
    glyph: "do?",
    chapter: "foundation",
    level: "beginner",
    rule: "Savolda ega bilan fe'l o'rin almashadi va do/does qo'shiladi. Part 1 butunlay savoldan iborat — bu yerdagi xato birinchi daqiqadayoq eshitiladi.",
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
  {
    id: "checkpoint-beginner-foundation",
    title: "Nazorat: Asos",
    glyph: "\u2713",
    chapter: "foundation",
    kind: "checkpoint",
    level: "beginner",
    rule: "To'qqiz asos darsidan aralash mashqlar. Yangi qoida yo'q — qaysi biri haqiqatan esda qolganini tekshirasiz, va qaysi darsdan ekani aytilmaydi.",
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
  {
    id: "checkpoint-beginner-time",
    title: "Nazorat: Zamonlar",
    glyph: "\u2713",
    chapter: "time",
    kind: "checkpoint",
    level: "beginner",
    rule: "Yettita zamon darsidan aralash mashqlar. Zamonlarni birin-ketin emas, aralashtirilgan holda tanlash — Speaking'da aynan shu talab qilinadi.",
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
    level: "beginner",
    rule: "which, who, that — va ularning tushirib qoldirilishi. Band 7 murakkabligiga eng arzon va eng ishonchli yo'l.",
  },

  {
    id: "time-clauses",
    title: "Time clauses",
    glyph: "when",
    chapter: "complex",
    level: "beginner",
    rule: "when, while, until, by the time. Hikoyada tartibni bog'lovchi ko'rsatadi — va ulardan keyin kelasi zamon ishlatilmaydi.",
  },
  {
    id: "conditionals",
    title: "Conditionals",
    glyph: "if",
    chapter: "complex",
    level: "beginner",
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
  {
    id: "purpose-result",
    title: "Purpose and result",
    glyph: "to",
    chapter: "complex",
    level: "intermediate",
    rule: "to, in order to, so that. \"For to improve\" — Task 2'da maqsad bandining eng ko'p uchraydigan xatosi.",
  },
  {
    id: "modals-deduction",
    prereq: ["modals"],
    title: "Modals of deduction",
    glyph: "must",
    chapter: "complex",
    level: "intermediate",
    rule: "must be, might be, can't be. Faktga emas, ishonch darajasiga oid — Part 3 va Reading'dagi ehtimollik tili.",
  },
  {
    id: "embedded-questions",
    title: "Embedded questions",
    glyph: "ask",
    chapter: "complex",
    level: "intermediate",
    rule: "Savol boshqa gap ichiga kirganda tartib qaytadi: I don't know where it is. Eng ko'p e'tibordan chetda qoladigan qoida.",
  },
  {
    id: "checkpoint-intermediate-complex",
    title: "Nazorat: Murakkab gap",
    glyph: "\u2713",
    chapter: "complex",
    kind: "checkpoint",
    level: "intermediate",
    rule: "O'nta murakkab gap darsidan aralash mashqlar. Qaysi tuzilma kerakligini gapning o'zidan topasiz.",
  },

  /* Complex, continued for Band 7+ — combining and varying sentences on purpose. */
  {
    id: "correlative-conjunctions",
    prereq: ["parallelism"],
    title: "Correlative conjunctions",
    glyph: "both",
    chapter: "complex",
    level: "advanced",
    rule: "Not only… but also, either… or, neither… nor — paired connectors that need matching grammar on both sides. A broken pair reads as a broken sentence, in Writing and in Speaking Part 3 argument.",
  },
  {
    id: "appositives",
    prereq: ["relative-clauses"],
    title: "Appositives",
    glyph: "app",
    chapter: "complex",
    level: "advanced",
    rule: "A noun renamed by a comma-set phrase — Tashkent, the capital, was founded… — combines two facts into one sentence with no connector at all, a fast route to complex-sentence range in Task 1 and Task 2.",
  },
  {
    id: "reduced-relative-clauses",
    prereq: ["relative-clauses"],
    title: "Reduced relative clauses",
    glyph: "cut",
    chapter: "complex",
    level: "advanced",
    rule: "who is / that was drops out, leaving just the participle: the report published in 2020. A relative clause with no who or that is the difference between a Band 6 sentence and a Band 7 one.",
  },
  {
    id: "complex-noun-phrases",
    prereq: ["reduced-relative-clauses"],
    title: "Complex noun phrases",
    glyph: "NP",
    chapter: "complex",
    level: "advanced",
    rule: "Packing detail before and after a noun — the rapidly growing demand for renewable energy sources — is how academic writing says more in one sentence, and how Reading passages say it back to you.",
  },
  {
    id: "dangling-modifiers",
    prereq: ["participle-clauses"],
    title: "Dangling modifiers",
    glyph: "hang",
    chapter: "complex",
    level: "advanced",
    rule: "A participle clause with no subject of its own borrows the main clause's subject. Get it wrong and the sentence describes the wrong thing doing the action — a control error examiners read as basic.",
  },
  {
    id: "mixed-conditionals",
    prereq: ["conditionals"],
    title: "Mixed conditionals",
    glyph: "mix",
    chapter: "complex",
    level: "advanced",
    rule: "A past condition with a present result, or a present habit with a past result — mixed conditionals are the range marker almost nobody reaches without practice. Task 2 speculation and Part 3 hypotheticals both need them.",
  },
  {
    id: "conditional-connectors",
    prereq: ["conditionals"],
    title: "Unless, provided, in case",
    glyph: "unls",
    chapter: "complex",
    level: "advanced",
    rule: "unless, provided that, as long as, in case — condition without if. Swapping one for another changes the meaning of a Task 2 argument, not just its wording.",
  },
  {
    id: "purpose-clauses",
    prereq: ["purpose-result"],
    title: "Purpose clauses",
    glyph: "aim",
    chapter: "complex",
    level: "advanced",
    rule: "so that, in order to, so as to, lest — four ways to say why, each with its own grammar after it. Task 2 recommendations run almost entirely on this language.",
  },
  {
    id: "sentence-variety",
    title: "Sentence variety",
    glyph: "flow",
    chapter: "complex",
    level: "advanced",
    rule: "Not every sentence should be complex. Examiners read for a mix of simple, compound and complex, and a page of identical shapes caps Grammatical Range no matter how accurate each one is.",
  },
  {
    id: "checkpoint-advanced-complex",
    title: "Checkpoint: Complex sentences",
    glyph: "\u2713",
    chapter: "complex",
    kind: "checkpoint",
    level: "advanced",
    rule: "Mixed practice across the nine complex-sentence lessons, dealt without their labels — the sentence has to tell you which structure it wants.",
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

  {
    id: "verb-patterns",
    title: "Verb patterns",
    glyph: "+ing",
    chapter: "precision",
    level: "intermediate",
    rule: "enjoy doing, decide to do, suggest that. Fe'ldan keyin qaysi shakl kelishi qoidadan chiqmaydi — juftlik bo'lib yodlanadi.",
  },
  {
    id: "adjectives-adverbs",
    title: "Adjectives and adverbs",
    glyph: "-ly",
    chapter: "precision",
    level: "intermediate",
    rule: "Sifat otni, ravish fe'lni aniqlaydi. \"speaks fluent\" va sifatlar tartibi — ikkalasi ham tez tuzatiladigan xato.",
  },
  {
    id: "degree-result",
    title: "So, such, too, enough",
    glyph: "too",
    chapter: "precision",
    level: "intermediate",
    rule: "too expensive va not cheap enough bir xil emas. Daraja tili Task 2 bahosini aniq qiladi.",
  },
  {
    id: "negation",
    title: "Negation",
    glyph: "not",
    chapter: "precision",
    level: "intermediate",
    rule: "no va not, hardly, hech qachon ikki marta inkor. Inkor qayerga tushishi ma'noni butunlay o'zgartiradi.",
  },
  {
    id: "checkpoint-intermediate-precision",
    title: "Nazorat: Aniqlik",
    glyph: "\u2713",
    chapter: "precision",
    kind: "checkpoint",
    level: "intermediate",
    rule: "O'nta aniqlik darsidan aralash mashqlar. Xato qaysi darsga tegishli ekani aytilmaydi — imtihonda ham aytilmaydi.",
  },

  /* Precision, continued for Band 7+ — accuracy the mark scheme actually reads for. */
  {
    id: "quantifying-precision",
    prereq: ["agreement", "quantifiers"],
    title: "Quantifying precision",
    glyph: "#",
    chapter: "precision",
    level: "advanced",
    rule: "a number of takes a plural verb, the number of a singular one — and a majority has to agree with what it counts. Task 1 overviews and Task 2 generalisations are built almost entirely from this language.",
  },
  {
    id: "semicolons-colons",
    prereq: ["punctuation"],
    title: "Semicolons and colons",
    glyph: ";",
    chapter: "precision",
    level: "advanced",
    rule: "A semicolon joins two complete sentences with no conjunction; a colon opens a list or an explanation. Both replace a comma splice with something an examiner reads as control, not luck.",
  },
  {
    id: "shell-nouns",
    prereq: ["reference"],
    title: "Shell nouns",
    glyph: "this",
    chapter: "precision",
    level: "advanced",
    rule: "this issue, such an approach, this trend — a noun that gathers up the whole previous sentence and carries it into the next one. The cheapest cohesion device in the language, and the one Task 2 essays use least.",
  },
  {
    id: "formal-register",
    title: "Formal register",
    glyph: "fml",
    chapter: "precision",
    level: "advanced",
    rule: "No contractions, no phrasal verbs, no direct you — Task 2 is graded as formal writing, and a register slip is read as a control problem even when the grammar underneath it is correct.",
  },
  {
    id: "grammatical-paraphrase",
    title: "Grammatical paraphrase",
    glyph: "≈",
    chapter: "precision",
    level: "advanced",
    rule: "The same fact, rebuilt with a different structure — active to passive, verb to noun, one clause split into two. This is a Reading skill before it is a Writing one: it is how the passage disguises the answer you are matching.",
  },
  {
    id: "checkpoint-advanced-precision",
    title: "Checkpoint: Precision",
    glyph: "\u2713",
    chapter: "precision",
    kind: "checkpoint",
    level: "advanced",
    rule: "Mixed practice across the five precision lessons. These are the errors a Band 7 script still makes, asked out of order.",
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
    prereq: ["modals"],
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
    prereq: ["noun-clauses"],
    title: "Cleft sentences",
    glyph: "what",
    chapter: "register",
    level: "advanced",
    rule: "It is X that, what matters is. Emphasis without new vocabulary — the difference between a flat and a native-sounding Part 3 answer.",
  },
  {
    id: "unreal-past",
    prereq: ["conditionals"],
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
  {
    id: "subjunctive",
    prereq: ["noun-clauses"],
    title: "The subjunctive mood",
    glyph: "be",
    chapter: "register",
    level: "advanced",
    rule: "It is essential that he arrive on time — no -s, no did, just the bare verb, however many people the sentence talks about. One formal structure that reads instantly as academic control.",
  },
  {
    id: "extraposition",
    prereq: ["noun-clauses"],
    title: "Anticipatory it",
    glyph: "it+",
    chapter: "register",
    level: "advanced",
    rule: "It is widely believed that… moves the real subject to the end and opens the sentence with a judgement instead of a fact. The default sentence shape of academic English, and the fastest way out of I think.",
  },
  {
    id: "impersonal-style",
    title: "Impersonal style",
    glyph: "obj",
    chapter: "register",
    level: "advanced",
    rule: "Removing the writer from the sentence — some would argue, it can be argued — is what makes an opinion read as an argument instead of a feeling. Task 2 rewards the distance.",
  },
  {
    id: "linking-adverbials",
    prereq: ["punctuation", "contrast"],
    title: "Linking adverbials",
    glyph: "link",
    chapter: "register",
    level: "advanced",
    rule: "however, moreover, nevertheless connect two sentences, not two clauses — a comma in front of one is a comma splice waiting to happen. The most common punctuation error above Band 6.",
  },
  {
    id: "discourse-markers-speaking",
    title: "Discourse markers in speaking",
    glyph: "well",
    chapter: "register",
    level: "advanced",
    rule: "well, I suppose, that said — the words that buy a Speaking candidate a second to think without losing fluency. Silence costs more than a filler ever does.",
  },
  {
    id: "checkpoint-advanced-register",
    title: "Checkpoint: Academic register",
    glyph: "\u2713",
    chapter: "register",
    kind: "checkpoint",
    level: "advanced",
    rule: "Mixed practice across the sixteen register lessons — the widest set on the road, and the last thing between a Band 7 script and a Band 8 one.",
  },
];
