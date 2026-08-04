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
