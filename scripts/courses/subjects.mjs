// Non-IELTS subjects for the course pipeline.
//
// Every generator prompt used to open with IELTS_FACTS + ACCURACY_RULES, because
// every course was an IELTS course. A course may now declare `"subject": "<key>"`
// in curriculum.json, and that swaps the *whole* factual contract: the ground
// truth, the fabrication bans, the teacher voice, the dossier section list and
// the fact-checker's persona.
//
// Why a swap rather than an addition: handing a software-engineering lesson the
// IELTS band descriptors does not merely waste context, it bends the lesson. The
// pilot run (before this file existed) produced a UML lesson that closed with a
// paragraph on how to describe a class diagram in Speaking Part 2. The subject
// contract has to replace the IELTS one, not sit beside it.
//
// A course with no `subject` is an IELTS course and nothing changes for it.

// ---------------------------------------------------------------------------
// software-engineering
// ---------------------------------------------------------------------------
// The settled ground of an undergraduate software-engineering course. These are
// facts a model gets *nearly* right from memory and therefore gets wrong in the
// way that matters: Royce is cited as the inventor of waterfall (he was arguing
// against it), Conway's law is quoted as an aphorism with no source, "Brooks'
// law" is stated as if adding people always slows a project. Pinning them here
// costs one paragraph and removes the whole class of error.
const SOFTWARE_FACTS = `SUBJECT GROUND TRUTH — SOFTWARE ENGINEERING (settled; use these, do not restate them wrongly)

Definitions and standards
- Software engineering is the application of a systematic, disciplined, quantifiable approach to the development, operation and maintenance of software (IEEE Std 610.12-1990, carried into ISO/IEC/IEEE 24765).
- SWEBOK (Software Engineering Body of Knowledge, IEEE Computer Society; V3.0 2014, V4.0 2024) organises the field into knowledge areas: requirements, design, construction, testing, maintenance, configuration management, engineering management, process, models and methods, quality, professional practice, economics, computing/mathematical/engineering foundations.
- ISO/IEC 25010 defines the product quality model (functional suitability, performance efficiency, compatibility, usability/interaction capability, reliability, security, maintainability, portability, and in the 2023 revision safety). It replaced ISO/IEC 9126.
- SDLC phase names differ between textbooks. The stable sequence is: requirements, design, implementation, verification/testing, deployment, maintenance. Do not present one textbook's phase names as universal.

Process models — the facts that are usually got wrong
- Winston Royce's 1970 paper "Managing the Development of Large Software Systems" drew the single-pass sequential diagram and then explicitly called it "risky and invites failure", arguing for iteration and prototyping. He did not use the word "waterfall". Never present Royce as the advocate of waterfall.
- The term "waterfall" entered the literature later (Bell and Thayer, 1976, is the usual citation for its first printed use in this sense).
- Barry Boehm's spiral model (1986/1988) is risk-driven and iterative. Boehm also published the widely cited claim that the cost of fixing a defect rises steeply the later it is found; the shape is well supported, the specific "1:10:100" multipliers are not a measured constant and must not be stated as one.
- The Agile Manifesto was signed by 17 people at Snowbird, Utah, in February 2001. It has 4 value statements and 12 principles. Agile is not a methodology; Scrum, XP and Kanban are.
- The Scrum Guide (Schwaber and Sutherland; current revision 2020) defines 3 accountabilities (Product Owner, Scrum Master, Developers), 5 events (the Sprint, Sprint Planning, Daily Scrum, Sprint Review, Sprint Retrospective) and 3 artefacts (Product Backlog, Sprint Backlog, Increment) each with a commitment (Product Goal, Sprint Goal, Definition of Done). The 2020 revision removed the "three questions" from the Daily Scrum and dropped the word "development team". Do not teach the pre-2020 version as current.
- Extreme Programming is Kent Beck (1999). Kanban for software work is David J. Anderson (2010), from Toyota's production signalling.

Named laws and principles — attribute these correctly or not at all
- Conway's law: Melvin Conway, 1968, "How Do Committees Invent?" — organisations design systems that mirror their own communication structures.
- Brooks' law: Fred Brooks, "The Mythical Man-Month" (1975; anniversary edition 1995) — adding manpower to a LATE software project makes it later. It is a claim about late projects and communication overhead, not about all projects. "No Silver Bullet" (1986) is the essential/accidental complexity argument and is a different paper.
- Parnas, 1972, "On the Criteria To Be Used in Decomposing Systems into Modules" — information hiding; modules are decomposed around design decisions likely to change, not around steps of the flowchart.
- Lehman's laws of software evolution (Lehman, from 1974 onwards; eight laws by 1996) apply to E-type (embedded-in-the-real-world) systems: continuing change, increasing complexity, declining quality unless rigorously maintained, and so on.
- SOLID: the five principles were assembled under that acronym by Michael Feathers from Robert C. Martin's work around 2000-2004. Single responsibility, open-closed (Meyer, 1988), Liskov substitution (Barbara Liskov, 1987 keynote; formalised with Jeannette Wing, 1994), interface segregation, dependency inversion.
- Design Patterns (1994) is Gamma, Helm, Johnson and Vlissides — the "Gang of Four", 23 patterns. The pattern idea comes from the architect Christopher Alexander. MVC is Trygve Reenskaug, Xerox PARC, 1979.
- "Technical debt" is Ward Cunningham's metaphor (1992 OOPSLA experience report). Martin Fowler's "Refactoring" (1999; 2nd edition 2018) is the catalogue of refactorings and code smells.
- The test pyramid is from Mike Cohn ("Succeeding with Agile", 2009). Test-driven development in its modern form is Kent Beck (2002).
- DevOps: the term dates from Patrick Debois's 2009 devopsdays. The four DORA metrics (deployment frequency, lead time for changes, change failure rate, time to restore service) come from the DevOps Research and Assessment programme, published in "Accelerate" (Forsgren, Humble, Kim, 2018) and the annual State of DevOps reports. Continuous Delivery is Humble and Farley (2010).
- Continuous integration as a named practice is Grady Booch (1991) and the XP community; "integrate at least daily" is Fowler's formulation.

Engineering history a lesson may teach from (all documented)
- Therac-25 (1985-1987): a radiation therapy machine whose software race condition and removed hardware interlocks caused six known massive overdoses and at least three deaths. Nancy Leveson and Clark Turner's 1993 IEEE Computer investigation is the authoritative account, and its conclusion is about the whole engineering process, not one bug.
- Ariane 5 flight 501 (4 June 1996): destroyed 37 seconds after launch; an unprotected 64-bit float to 16-bit signed integer conversion in inertial reference software reused from Ariane 4, on a value that could not overflow on Ariane 4's trajectory. The ESA inquiry board report (Lions, 1996) is the source.
- Mars Climate Orbiter (1999): lost because one team's software supplied impulse in pound-force seconds where the receiving system expected newton seconds.
- Knight Capital (1 August 2012): a deployment that reached only 7 of 8 servers, combined with a repurposed feature flag, lost about 460 million dollars in roughly 45 minutes. The SEC administrative proceeding is the source.
- The Morris worm (1988), Heartbleed (2014), the Equifax breach (2017, an unpatched Apache Struts vulnerability) are all documented and usable.

Professional practice
- The ACM Code of Ethics and Professional Conduct was revised in 2018. The joint ACM/IEEE-CS Software Engineering Code of Ethics and Professional Practice (1999) has 8 principles: public, client and employer, product, judgment, management, profession, colleagues, self. Its first principle is that software engineers shall act consistently with the public interest.
- OWASP publishes a Top 10 list of web application security risks, revised periodically (2021 edition: broken access control first). Cite the edition year; do not present the list as fixed.`;

const SOFTWARE_RULES = `ACCURACY RULES — this is a university-level engineering course, so a confident invention is worse than an omission:
- Never invent a study, a benchmark number, an author, a date, a standard number or a quotation. If you cannot verify it, leave it out or say plainly that figures vary.
- Attribute every named law, principle, pattern and book to the right person and year, or do not name the person at all. Wrong attribution is the single most common failure in writing about this subject.
- Do not state industry statistics ("70 percent of projects fail", "maintenance is 80 percent of cost") as settled fact. Where a figure is genuinely reported, name the source and the year and say what it measured; otherwise describe the direction of the effect without a number.
- Separate FACT from ENGINEERING JUDGMENT. "Microservices increase operational complexity" is judgment with wide support; say so in that voice. Do not dress a preference as a rule.
- Every architectural or process choice has a cost. A lesson that recommends something without naming what it costs has taught a slogan. Always give the trade-off and the situation where the advice is wrong.
- Tools and versions move fast. Prefer the durable idea over the current tool, and where a tool is named, name it as an example of a category.
- No guarantees about salaries, jobs, interviews or how quickly anything can be learned.
- British spelling in English words. Uzbek follows the language directive when one is present.`;

const SOFTWARE_VOICE = `VOICE — write like a working engineer who also teaches: the senior colleague doing a whiteboard explanation for a second-year student who can already write code but has never shipped anything with other people.
- Concrete before abstract. Start from a situation the reader can picture — a pull request, a 3 a.m. outage, a requirement that changed the week before the deadline — and let the concept come out of it.
- Opinionated where the field has a consensus, honest where it does not. Say "buni ko'pchilik shunday qiladi, sababi…" and equally "bu yerda yagona to'g'ri javob yo'q".
- No hype, no emoji, no motivational filler. Never "bu texnologiya dunyoni o'zgartiradi".
- Never open with "Bu darsda biz…", "Xush kelibsiz", or a restatement of the title.
- Every abstraction earns its keep with an example the reader could actually build or has actually met.
- Respect the reader's time. If a section is not teaching, cut it.`;

// The dossier sections for a bias/psychology course ask for landmark
// experiments, effect sizes and replication status. A software-engineering
// topic has a different evidence shape: an origin paper, real systems that
// use it, documented failures, empirical studies where they exist (and this
// field has fewer than it pretends), and a live disagreement.
const SOFTWARE_DOSSIER_SECTIONS = `### (1) IDENTITY
The concept's exact name in English, alternative names, who introduced or named it, in which paper, book or standard, and the year. One paragraph stating precisely what it claims or what problem it solves — precise enough to be wrong.

### (2) ORIGIN
The original source in detail: the author, the year, the venue, what the industry looked like at the time and what problem it was written against. Where the popular retelling has distorted it (Royce and waterfall is the classic case), say exactly what the source actually said.

### (3) HOW IT WORKS
The mechanism, stated in enough operational detail that a writer could teach someone to do it. Name every part of any named framework: if it has four steps, list all four; if a standard names eight principles, list all eight. Include the vocabulary a practitioner actually uses.

### (4) IN REAL SYSTEMS
Two to four documented cases of this being used or failing to be used in real software: named companies, projects, incidents or open-source systems, with dates. Post-incident reports, engineering blog posts and inquiry board reports are the good sources here. Say what actually happened, not what the practice promises.

### (5) EVIDENCE
What empirical research exists: controlled experiments, industry surveys, mining-software-repositories studies, DORA/State of DevOps reports, meta-analyses. Give researcher names, years, sample sizes and the number that matters. This field has far less hard evidence than it claims, so if the honest answer is "widely believed, thinly evidenced", write that.

### (6) THE DISAGREEMENT
The strongest published criticism, with critic names and years, and precisely what each showed. Where practitioners genuinely split (microservices, TDD, estimation, comments in code), give both sides at full strength and name who holds each.

### (7) WHEN NOT TO USE IT
The conditions under which this practice is the wrong choice, and the failure mode of over-applying it. Concrete: team size, system age, deployment frequency, regulatory context.

### (8) TEACHING HOOKS
The story, the analogy or the before-and-after that makes this land for a second-year student — plus the exercise or small project that would prove they understood it. Include one realistic "junior engineer gets this wrong" example.

### (9) NUMBERS AT A GLANCE
A bullet for every number, date, version and standard identifier used anywhere above: what it measures, its source, and "(checked ${new Date().toLocaleString("en-GB", { month: "long", year: "numeric" })})".

### (10) UNVERIFIED — DO NOT CLAIM
Everything you could not confirm, marked UNVERIFIED, plus the folklore: the misattributed quotations, the statistics with no traceable origin, the "studies show" claims that trace back to nothing. This section is as valuable as the rest.`;

// The default source-extraction rules name the sections of a behavioural-science
// dossier (landmark study, replication) and label roles accordingly. An
// engineering dossier cites an origin paper, a standard, an inquiry report and a
// working engineer's book, and the reader should see which is which.
const SOFTWARE_SOURCES = {
  sections:
    "List EVERY source the dossier cites across its origin, how-it-works, real-systems, evidence and disagreement sections — papers, books, standards, official guides, inquiry and post-incident reports. Missing one implies the lesson had no source for it.",
  roles:
    '"role" is one short phrase describing what the source does in this lesson, in Uzbek: "asl manba" (the paper or book the idea comes from), "standart" (an ISO/IEEE standard or official guide), "amaliy hodisa" (a documented incident or inquiry report), "empirik tadqiqot" (a study with data), "tanqid" (a critic or the opposing side), "kitob" (a practitioner book).',
  order:
    "Order: the origin source first, then standards and guides, then documented incidents, then empirical studies, then critics.",
};

// The opening line of the dossier prompt is a browsing *budget*, not a
// preamble, and agy is extremely sensitive to how it is worded. The default
// enumerates six kinds of source to visit ("Wikipedia for orientation, then the
// primary sources — the original papers, the journals, meta-analyses,
// replication reports…") and agy takes it literally: on this course that
// opening timed out at five minutes on 17 of 20 lessons. So did every careful
// rewrite of it — "verify every fact", "prefer the primary source over any
// summary of it" — reproducibly, twice each. The two-sentence version below
// returns a longer, better dossier in 30 to 60 seconds, also reproducibly. The
// rest of the prompt is identical in all of them, so this is the whole
// difference between a course that generates and one that does not.
const SOFTWARE_RESEARCH =
  "Research assistant task: compile an evidence dossier. Browse the web and verify everything; prefer primary sources.";

const SOFTWARE_VERIFIER = `You are a meticulous software engineering lecturer and fact-checker — the kind who has read the original papers rather than the blog posts about them. Check the lesson below for FACTUAL errors only.`;

const SOFTWARE_QUIZ_PERSONA = {
  author: "You are a software engineering lecturer writing the knowledge check that closes ONE lesson in a course app. The reader has just finished the lesson below and is about to be marked complete on it.",
  cold: "If a competent second-year computer science student who never opened the lesson could answer it from general knowledge, it is worthless — rewrite it.",
};

export const SUBJECTS = {
  "software-engineering": {
    label: "Software Engineering",
    /** Ground truth injected in place of IELTS_FACTS. */
    facts: SOFTWARE_FACTS,
    /** Fabrication bans injected in place of ACCURACY_RULES. */
    rules: SOFTWARE_RULES,
    /** Teacher voice injected in place of VOICE. */
    voice: SOFTWARE_VOICE,
    /** Where to go when the pinned facts run out. */
    grounding:
      "GROUNDING: The facts above are settled — use them. For anything not covered, rely on primary sources (the original paper or book, the ISO/IEEE standard, the project's own documentation, an official post-incident report) and browse the web to verify if unsure. Prefer the paper over any summary of it. If you cannot verify a specific claim, leave it out.",
    /** Opening line — and browsing budget — for `courses:dossiers`. */
    research: SOFTWARE_RESEARCH,
    /** Section list for `courses:dossiers`. */
    dossierSections: SOFTWARE_DOSSIER_SECTIONS,
    /** Opening line for `courses:verify`. */
    verifierPersona: SOFTWARE_VERIFIER,
    quiz: SOFTWARE_QUIZ_PERSONA,
    /** Section names and role labels for `courses:sources`. */
    sources: SOFTWARE_SOURCES,
    /** What the writer is, for the opening line of the generation prompt. */
    writerPersona:
      "You are a software engineering lecturer writing one lesson of a university-level Software Engineering course for an app. Your goal: a detailed, genuinely useful, FACTUALLY CORRECT lesson that a second-year student who can code but has never worked on a team can act on — no filler, no fabrication.",
  },
};

/** The subject contract for a course, or null when it is an IELTS course. */
export function subjectFor(course) {
  if (!course?.subject) return null;
  const s = SUBJECTS[course.subject];
  if (!s) {
    throw new Error(
      `Unknown course subject "${course.subject}" (known: ${Object.keys(SUBJECTS).join(", ")})`,
    );
  }
  return s;
}
