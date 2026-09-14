// Lesson VARIETY toolkit — keeps generated lessons from feeling identical/boring.
// Each "shape" dictates a genuinely different STRUCTURE (not just a different
// opening line). gen-lessons.mjs rotates shape + example-domain per lesson, and
// injects VOICE + VARIETY_RULES so the CLI varies headings, openings, examples and length.

/** Warm-coach teacher voice — injected into every lesson generation prompt. */
export const VOICE = `VOICE — write like a sharp, warm IELTS tutor sitting next to the student:
- Direct and slightly opinionated. Say what works and what wastes marks.
- Encouraging without cheerleading. No emoji. No hype ("crush the exam!", "game-changer").
- Trap nicknames are fine when they help memory (e.g. "the self-correction trap") — keep them short and reusable.
- Talk to "you". Prefer concrete moves over abstract theory.
- Never open with "In this lesson we will…", "Welcome to…", or a restatement of the title.
- British spelling. Exam-serious: personality serves clarity, not entertainment.`;

// 14 distinct structural blueprints. The point is that two consecutive lessons
// should read as if written by a thoughtful teacher who chose a different way in,
// not stamped from one template.
export const LESSON_SHAPES = [
  "EXAM-MOMENT: open inside a real exam moment — a question the candidate just misread, a clock ticking — and teach the technique by working out of that moment.",
  "MYTH-BUSTER: take 2-3 widespread misconceptions about this topic, knock each down, and replace it with what actually works and why.",
  "ONE-EXAMPLE SPINE: build the ENTIRE lesson around a single worked example, carried from start to finish, drawing out each principle as it arises.",
  "FAQ: answer the real questions a learner has about this topic; each genuine question becomes a section with a direct, specific answer.",
  "WEAK-VS-STRONG: put a weak attempt and a strong attempt side by side, dissect the difference move by move, then generalise the takeaways.",
  "DESCRIPTOR-BACKWARDS: start from what the band descriptors actually reward for this skill and reason backwards to concrete tactics.",
  "FIELD GUIDE: a punchy, immediately-usable checklist or playbook where each item is explained with a short rationale and a mini example.",
  "BEFORE-AND-AFTER: tell a short improvement story of a candidate raising their band on this exact skill, mining each step for the lesson.",
  "DECISION POINTS: frame the lesson as the choices a candidate makes under exam pressure — if you see X do Y, if Z then W — and justify each fork.",
  "ANNOTATED MODEL: present a short model answer/response and annotate WHY each move earns marks, mapping choices to the criteria.",
  "ERROR AUTOPSY: dissect three realistic mistakes, diagnose the underlying cause of each, and prescribe the targeted fix.",
  "REAL-TIME WALKTHROUGH: narrate the task as a clock — what to do in the first two minutes, the middle, the final check — teaching the method in sequence.",
  "TWO TOOLS: introduce two competing techniques for the same problem and teach when each one is the right choice.",
  "EXAMINER'S EYE: reframe the whole skill from the assessor's side — what they are listening/looking for line by line — and convert that into candidate moves.",
];

// Rotating subject matter for examples, so every lesson's worked example isn't
// about the same tired topic (technology / the environment, over and over).
export const EXAMPLE_DOMAINS = [
  "the environment and climate",
  "technology and daily life",
  "education and learning",
  "health and well-being",
  "cities and urban life",
  "work and careers",
  "culture, art and media",
  "science and discovery",
  "travel and globalisation",
  "food and agriculture",
  "history and society",
  "money and the economy",
];

export const VARIETY_RULES = `VARIETY RULES — these lessons sit in a long course, so they must NOT feel formulaic or interchangeable:
- Do NOT use a fixed template. Vary the opening, the number and ORDER of sections, and the section headings between lessons.
- Headings must be SPECIFIC to this lesson's content (e.g. "Why your first sentence wastes 10 marks"), never generic labels like "Introduction", "Overview", "Key Concept", "Steps", "Common Mistakes", "Conclusion" or "Recap".
- Never open with a stock phrase like "In this lesson we will…", "Welcome to…", or a restatement of the title. Hook the reader from the first line.
- Vary your worked example's subject matter (use the suggested domain) so examples don't all cover the same topic.
- Vary length and rhythm: some sections short and punchy, some a fuller paragraph. Don't make every lesson the same shape on the page. Overview / 101 lessons may run a bit shorter when punchier teaching wins.
- Use the visual components where they genuinely help (aim for 2-4 across the lesson) but don't use the SAME set in the same order every time.
- It must still teach ONE core idea clearly, contain at least one concrete worked example, and give actionable tactics — but woven into the chosen approach, not a rigid intro/concept/steps/mistakes/recap skeleton.`;

// ---------------------------------------------------------------------------
// Per-course shape banks
// ---------------------------------------------------------------------------
// LESSON_SHAPES above is written for exam-technique courses ("descriptor-
// backwards", "examiner's eye"). A course with a different subject has to bend
// every one of those out of shape, and bent shapes converge — which is exactly
// how twenty lessons end up reading like one lesson twenty times. So a course
// may bring its own bank. A bank with at least as many entries as the course has
// lessons means every lesson gets a structure no other lesson in that course uses.
export const COURSE_SHAPES = {
  // Engineering course: each lesson is ONE practice, principle or failure mode
  // of building software with other people. The IELTS shapes ("descriptor-
  // backwards", "examiner's eye") have no question types to bite on here, and
  // the two Uzbek banks are built around a study or a book, which an
  // architecture lesson is not. So this course carries its own bank of twenty.
  "software-engineering": [
    "INSIDENT: open inside a documented failure — a launch, an outage, a deployment that reached seven servers of eight — and let the principle emerge from the post-mortem.",
    "IKKI KOD: put two versions of the same small system side by side, one that ignores this idea and one that applies it, and walk the difference line by line.",
    "ASL MAQOLA: go back to the paper or book the idea comes from, show what it ACTUALLY said, and teach the concept by repairing the popular retelling of it.",
    "BIRINCHI ISH KUNI: follow a junior engineer's first week on an existing codebase and teach the concept through what they hit, in the order they hit it.",
    "NARXI QANCHA: state the practice, then spend the lesson on what it COSTS — time, complexity, operational load — and arrive at the conditions where it is worth paying.",
    "TALABDAN KODGACHA: take one small requirement and carry it the whole way — requirement, model, design, code, test, deploy — teaching this lesson's stage in place.",
    "SAVOLLAR: the questions a working engineer would actually ask about this in a design review, each answered specifically, including the ones with no settled answer.",
    "IKKI MUHANDIS BAHSLASHADI: two competent engineers who disagree about this (monolith or microservices, TDD or not, comments or none); run both sides at full strength, then say what decides it.",
    "TIZIM O'SMOQDA: follow one system from ten users to ten million, and teach the concept at the exact scale where it starts to matter.",
    "PULL REQUEST: build the lesson around a single realistic code review — what the reviewer flags, why, and what the author should have done — teaching the principle through each comment.",
    "NIMA UCHUN BUZILDI: start from a symptom (deploy qo'rquvi, sekin release, hech kim tegishni istamaydigan fayl), diagnose the cause, and teach the practice as the cure.",
    "STANDART: teach from the standard or the official guide — SWEBOK, ISO 25010, the Scrum Guide, the ACM code — showing what it requires and what teams actually do instead.",
    "TISHLI CHEKLIST: a checklist where every item carries its own failure condition — how the reader knows they are doing it wrong rather than doing it slowly.",
    "SODDADAN MURAKKABGACHA: build the idea in four passes over one example, each pass adding the constraint that forces the next piece of the design.",
    "XARITA: place this practice among its neighbours — what it solves that the adjacent ones do not — and teach it through those contrasts.",
    "O'LCHOV: teach the concept through the numbers a team would watch (lead time, change failure rate, coverage, defect escape) — what each measures, and how each is gamed.",
    "LEGACY: start from a ten-year-old system nobody wants to touch, and teach the concept as the way in.",
    "QAROR YOZUVI: write the lesson as an architecture decision record — context, options, the choice, the consequences — teaching the concept by making the decision honestly.",
    "TALABA XATOSI: begin with the version a second-year student writes, name precisely why it fails at team scale, and rebuild it step by step.",
    "BIR HAFTALIK SPRINT: one team's week, day by day, with this lesson's practice appearing at the moment it is actually used.",
  ],
  // Book-per-lesson course: each lesson is built around ONE famous book.
  "eng-yaxshi-kitoblar": [
    "MUALLIF MUAMMOSI: open with the problem in the author's own life that forced them to write this book, then let the book's answer unfold out of that problem.",
    "SUDDA: put the book's central claim on trial — first argue it at its strongest, then cross-examine it with the evidence, then deliver a working verdict the reader can act on.",
    "RAMKANI SO'KISH: take the book's named framework apart component by component, showing what each part does, and rebuild it as something the reader can run this week.",
    "TAJRIBA: build the whole lesson around the single landmark study or experiment the book is famous for — retell it as a story, then extract the method from it.",
    "IKKI KITOB BAHSLASHADI: set this book against the rival book that disagrees with it, run the disagreement honestly, and show which one to follow in which situation.",
    "KITOB AYTMAGAN NARSA: start from the gap — what this book leaves out for someone learning English in Uzbekistan — and teach the book by filling that gap.",
    "O'QUVCHI KUNDALIGI: follow one learner's log across three or four weeks of applying this book, and mine each entry for what the book actually teaches.",
    "TARJIMA JADVALI: convert the book's rules one by one into concrete English-study actions, explaining what each rule assumes and what it changes.",
    "BIRINCHI 25 DAQIQA: reconstruct a single study session designed entirely by this book, minute by minute, teaching each principle at the moment it is used.",
    "BESH JUMLA: take five short ideas or lines the book is known for and unpack each one into a usable technique.",
    "DAFTAR OLDI-KEYIN: show a learner's real material — a vocabulary page, an essay paragraph, a listening note — before and after this book's rules are applied.",
    "TESKARI MISOL: begin with a learner for whom this book fails, diagnose exactly why, and rebuild the method so it works for them.",
    "TISHLI CHEKLIST: a checklist where every item carries its own failure condition — how you know you are doing it wrong.",
    "RAQAMLAR: take the book's key numbers, explain where each came from, what it does not mean, and how to use it without turning it into superstition.",
    "USTOZ IZOHLARI: teach the book through how an experienced tutor uses it with a real student — what they assign, what they ignore, what they watch for.",
    "BIR HAFTALIK REJA: seven days built from this one book, each day teaching a different part of its argument.",
    "NAZARIYADAN MASHQQA: start from the book's abstract idea and build one drill out of it in stages, tightening it until it is exam-ready.",
    "DALILLAR MAHKAMASI: sort the book's claims into what is well supported, what is partly supported and what is contested, and teach the reader to act accordingly.",
    "MUALLIF BILAN SUHBAT: the questions a sceptical adult learner would put to this author, each answered from what the book and the research actually say.",
    "KUTUBXONA XARITASI: place this book among its neighbours — what it answers that the others do not — and teach its distinctive contribution through those contrasts.",
  ],
  // Mechanism-of-change course: each lesson is ONE lever of the self — a belief,
  // a motivation, a habit, a way of meeting failure — plus the evidence for and
  // against moving it. The exam-technique shapes have nothing to bite on here,
  // and the aniq-fikrlash bank is built around a bias rather than a change, so
  // this course carries its own bank of twenty.
  "tafakkur-tarzi": [
    "TAJRIBA XONASI: put the reader inside the landmark study as a participant — give them the task, let them predict their own result — before anything is named or explained.",
    "MASHHUR MASLAHAT: open with the advice everyone repeats about this topic, show precisely where it came from, and follow the evidence until the reader can see what survives of it.",
    "TAKRORLANISH HISOBOTI: the construct's replication history is the spine — the original result, the doubts, the large preregistered re-test, and its standing today.",
    "IKKI TADQIQOTCHI: two competent researchers who disagree about this mechanism; run the disagreement at full strength on both sides, then say what a reader should do given the disagreement.",
    "OLTI HAFTA: follow one adult across six weeks of trying to change this one thing — what they tried, what failed, what the research predicted — and teach the mechanism through the log.",
    "RAQAM TARIXI: build the lesson around a single number the reader has heard (66 kun, 10,000 soat, 21 kun) — where it came from, what it does not mean, and how to use it without superstition.",
    "IKKI ODAM: two learners with the same ability and the same plan; one changes and one does not; find the mechanism in the difference rather than in their characters.",
    "EFFEKT KATTALIGI: teach the mechanism through the honest size of its effect — who it moved, by how much, and what a small-but-real effect is actually worth to one person.",
    "TESKARI MISOL: open with a situation where this celebrated quality makes things WORSE, then find the conditions under which it genuinely helps.",
    "MEXANIZM: show how the change actually happens step by step inside a person, then teach the reader exactly where the chain can be strengthened or broken.",
    "HAFTALIK REJA USTIDA: take one real study week — a bad one — and rebuild it in stages using this mechanism, explaining each repair as it is made.",
    "SAVOL-JAVOB: the questions a sceptical adult would put to this research, each answered from what the studies actually found, including the questions with no good answer yet.",
    "TISHLI CHEKLIST: a checklist where every item carries its own failure condition — how the reader knows they are doing it wrong rather than doing it slowly.",
    "UCH SINOV: three short self-tests the reader takes as they read, each revealing a different face of the same mechanism.",
    "NIMA ISHLAMAYDI: begin with the versions of this fix that FAILED under testing — warnings, willpower, motivation videos — and arrive at the few that hold up.",
    "TARIXIY VOQEA: one documented episode where this mechanism decided an outcome — a career, a study, a public failure — the story first, the principle extracted from it.",
    "KITOB VA MAQOLA: set the bestseller's version against the paper it came from, line by line, and teach the mechanism through what was lost in translation.",
    "OZ USTIDA TAJRIBA: design a two-week n-of-1 experiment on the reader themselves — the measure, the baseline, the change, the stopping rule — and teach the mechanism while designing it.",
    "MADANIYAT SINOVI: start from the fact that this research was run on Western students, ask honestly what transfers to a reader in Uzbekistan, and teach the mechanism through that test.",
    "XARITA: place this mechanism among its neighbours — what it explains that the nearby ones do not — and teach it through those contrasts.",
  ],
  // Mechanism-per-lesson course: each lesson is ONE way reasoning fails, plus
  // the evidence for the fix. The default exam-technique shapes do not fit a
  // subject with no question types, so this bank replaces them outright.
  "aniq-fikrlash": [
    "TAJRIBA XONASI: put the reader inside the landmark experiment as a participant — give them the task and let them answer — before anything is named or explained.",
    "IKKI EKSPERT: two competent researchers who disagree about this effect; run the disagreement honestly at full strength on both sides, then say what survives it.",
    "RAQAM TARIXI: build the lesson around a single number — where it came from, what it does not mean, and how to use it without turning it into superstition.",
    "QAROR KUNDALIGI: follow one adult's decision log across three or four weeks, and mine each entry for the mechanism at work in it.",
    "TAKRORLANISH HISOBOTI: the effect's replication history is the spine — the original result, the doubts, the re-analysis, and its standing today.",
    "TESKARI MISOL: open with a case where this so-called bias gives the RIGHT answer, then find the conditions under which it genuinely fails.",
    "SUD: put the claim on trial — argue it at its strongest, cross-examine it with the evidence, then deliver a working verdict the reader can act on.",
    "INSHO USTIDA: take one Task 2 paragraph quietly corrupted by this mechanism and repair it in stages, teaching the mechanism through each repair.",
    "YANGILIK LENTASI: start from a statistic as it is met in the wild — a headline, a graph, an advert — and take it apart piece by piece.",
    "SAVOL-JAVOB: the questions a sceptical adult would put to this research, each answered from what the studies actually found.",
    "MEXANIZM: show how the effect works step by step, then teach the reader exactly where the chain can be broken.",
    "TARIXIY VOQEA: one documented episode where this mechanism cost real money, time or lives — the story first, the principle extracted from it.",
    "TISHLI CHEKLIST: a checklist where every item carries its own failure condition — how the reader knows they are doing it wrong.",
    "UCH SINOV: three short self-tests the reader takes as they read, each one revealing a different face of the mechanism.",
    "PUL: teach the mechanism first in money decisions, where it is easiest to feel, then transfer it to studying and to the exam.",
    "XARITA: place this effect among its neighbours — what it explains that the nearby ones do not — and teach it through those contrasts.",
    "USTOZ IZOHLARI: how an experienced tutor spots this mechanism in a student's essay or speaking answer, and what they do about it.",
    "BIR HAFTALIK KUZATUV: seven days of noticing, each day pointed at a different facet of the same mechanism.",
    "NAZARIYADAN MASHQQA: start from the abstract finding and build one drill out of it in stages, tightening it until it is exam-ready.",
    "NIMA ISHLAMAYDI: begin with the debiasing fixes that FAILED under testing, and arrive at the few that actually hold up.",
  ],
  // Social-mechanism course: each lesson is ONE thing that passes between
  // people — or only appears to. Its unit is the pair, the group, the class,
  // the neighbourhood, never the individual, so the tafakkur-tarzi bank (built
  // around a lever inside one person) and the aniq-fikrlash bank (built around
  // one reasoning error) both bend out of shape here. Nearly every shape has to
  // carry the selection-versus-influence question, which is the course's spine.
  "atrofdagi-odamlar": [
    "SHIOR TEKSHIRUVI: open with the sentence everyone repeats about this topic, take it apart as a testable claim — what would have to be true, and measured how — then follow the evidence to what survives.",
    "TASODIFIY TAYINLASH: build the lesson around the study that got randomisation into a social question (roommates, squadrons, lotteries), and teach the mechanism through why that design was necessary.",
    "IKKI TUSHUNTIRISH: run one finding twice at full strength — once as influence, once as selection or shared environment — and let the reader see which evidence would separate them.",
    "MASHHUR ISH VA UNING TANQIDI: the celebrated paper first, told at its most convincing, then the reanalysis that dismantled it, then an honest statement of where the question now stands.",
    "TAJRIBA XONASI: put the reader inside the experiment as a participant — give them the room, the task, the other people present — before anything is named or explained.",
    "TESKARI NATIJA: open with an intervention built on this mechanism that produced the OPPOSITE of its prediction, and find the mechanism in the failure.",
    "IKKI GURUH: two comparable people or groups placed in different social environments; track them and locate the mechanism in the divergence rather than in their characters.",
    "EFFEKT KATTALIGI: teach the mechanism through the honest size of its effect — in whom, measured how, over what period — and what a small-but-real social effect is worth to one reader.",
    "YOSH BO'YICHA: build the lesson around how this effect changes with age, and let the developmental curve carry the teaching.",
    "MEXANIZM: show step by step how the thing actually passes from one person to another, then teach the reader precisely where the chain can be strengthened or broken.",
    "MA'LUMOT QAYERDAN: start from the data itself — one town since 1948, one academy's squadrons, 72 million accounts — and teach what that source can and cannot answer.",
    "SAVOL-JAVOB: the questions a sceptical adult would put to this research, each answered from what the studies actually found, including the ones with no good answer yet.",
    "TISHLI CHEKLIST: a checklist where every item carries its own failure condition — how the reader knows they are doing it wrong rather than doing it slowly.",
    "BIR GURUH USTIDA: take one real study group, class or workplace — a poor one — and rebuild it in stages using this mechanism, explaining each repair as it is made.",
    "NIMA ISHLAMAYDI: begin with the versions of this fix that FAILED under testing — telling people the norm, warning them, motivating them — and arrive at the few that hold up.",
    "MADANIYAT SINOVI: start from who this research was actually run on, ask honestly what transfers to a reader in Uzbekistan, and teach the mechanism through that test.",
    "TARIXIY VOQEA: one documented episode where the people around someone decided an outcome — a career, a cohort, a public failure — the story first, the principle extracted from it.",
    "KITOB VA MAQOLA: set the bestseller's version against the paper it came from, line by line, and teach the mechanism through what was lost in translation.",
    "OZ TARMOG'INGIZ: have the reader map their own week of contact — who, how long, about what — and teach the mechanism while the map is being drawn.",
    "XARITA: place this social mechanism among its neighbours — what it explains that the nearby ones do not — and teach it through those contrasts.",
  ],
};

/** The shape bank a course draws on: its own when it has one, else the default. */
export function shapesForCourse(courseSlug) {
  return COURSE_SHAPES[courseSlug] || LESSON_SHAPES;
}

// ---------------------------------------------------------------------------
// Component palettes
// ---------------------------------------------------------------------------
// Left to itself the model reaches for one of each component, every lesson:
// a Callout, a Compare, a Flow, a Steps. The prose can be completely different
// and the page still *looks* stamped, because the furniture never moves. So the
// palette is assigned per lesson and is a hard constraint, not a suggestion —
// the "do not use" half matters more than the "use" half.
export const COMPONENT_PALETTES = [
  "Use <Steps> once, ONE <Callout type=\"tip\">, and <KeyTerm> a few times. Do NOT use <Compare>, <Flow> or a markdown table in this lesson.",
  "Use <Compare> once and ONE markdown table that carries a real comparison. Do NOT use <Steps>, <Flow> or <Callout>.",
  "Use <Flow> once and TWO <Callout>s of different types (e.g. note and warning). Do NOT use <Steps> or <Compare>.",
  "Build the lesson's core contrast into ONE markdown table, and add a single <Callout type=\"warning\">. Use no other components.",
  "Use <Steps> once and <Compare> once. Do NOT use <Callout>, <Flow> or a table.",
  "Use THREE <Callout>s — one note, one example, one warning — spread across the lesson, plus <KeyTerm>. Do NOT use <Steps>, <Compare> or <Flow>.",
  "Use <Flow> once and <Steps> once. Do NOT use <Callout> or <Compare>.",
  "Use <Compare> once, ONE <Callout type=\"example\">, and <BandScale> where a band level is genuinely being illustrated. Do NOT use <Steps> or <Flow>.",
  "Use ONE markdown table, <Flow> once, and <KeyTerm>. Do NOT use <Steps>, <Compare> or <Callout>.",
  "Use TWO <Callout>s (tip and note) and <Compare> once. Do NOT use <Steps>, <Flow> or a table.",
  "Use <Steps> once and ONE markdown table. Do NOT use <Callout>, <Compare> or <Flow>.",
  "Use <Flow> once, <Compare> once and <KeyTerm>. Do NOT use <Steps> or <Callout>.",
];

/** The component palette for lesson `i` (0-based) of a course. */
export function paletteFor(i) {
  return COMPONENT_PALETTES[i % COMPONENT_PALETTES.length];
}
