// Canonical IELTS facts + accuracy rules — the single ground-truth block injected
// into every course/lesson generation AND verification prompt. Pinning these
// stops Gemini from *recalling* (and mis-stating) the test format: it must USE
// these facts and never contradict them. Keep this accurate and conservative;
// an error here propagates into every lesson.
//
// Scope: IELTS Academic. (Listening & Speaking are identical for Academic and
// General Training; Reading & Writing differ — these are the Academic versions.)

export const IELTS_FACTS = `AUTHORITATIVE IELTS ACADEMIC FACTS — treat as ground truth. Never contradict these; never invent numbers, rules, or specifics not derivable from them.

GENERAL
- Four skills: Listening, Reading, Writing, Speaking. Total test time about 2 hours 45 minutes.
- Listening, Reading and Writing are taken in one sitting with no breaks. Speaking may be on the same day or up to 7 days before or after.
- Scoring: each skill is reported as a band from 0 to 9 in half-band steps (e.g. 6.0, 6.5, 7.0). The Overall band is the average of the four skill bands, rounded to the nearest half band.
- Listening and Speaking are the same for Academic and General Training; Reading and Writing differ.

LISTENING (same for Academic and GT)
- 4 parts, 40 questions total (10 per part). About 30 minutes of audio, played ONCE.
- On paper there is an extra ~10 minutes to transfer answers; on computer there is about 2 minutes to check.
- Part 1: conversation between two people in an everyday social context. Part 2: a monologue in an everyday context. Part 3: a conversation among up to four people in an educational/training context. Part 4: a monologue on an academic subject.
- 1 mark per correct answer (raw score out of 40).

READING (Academic)
- 3 long passages, 40 questions total, 60 minutes. There is NO extra transfer time.
- Texts are taken from books, journals, magazines and newspapers — academic in register but written for a non-specialist audience.
- 1 mark per correct answer (raw score out of 40). The Academic raw-to-band scale is stricter than General Training.

WRITING (Academic)
- 2 tasks, 60 minutes total. Recommended split: about 20 minutes on Task 1, 40 minutes on Task 2.
- Task 1: describe/summarise visual information (graph, table, chart, diagram, map or process) in AT LEAST 150 words.
- Task 2: write an essay responding to a point of view, argument or problem in AT LEAST 250 words.
- Task 2 carries roughly twice the weight of Task 1 in the Writing band.
- Marked on four equally weighted criteria (25% each):
  - Task 1: Task Achievement, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy.
  - Task 2: Task Response, Coherence and Cohesion, Lexical Resource, Grammatical Range and Accuracy.
- Writing under the minimum word count is penalised under Task Achievement/Response.

SPEAKING (same for Academic and GT)
- A face-to-face (or live video) interview with a certified examiner, 11 to 14 minutes, in three parts.
- Part 1 (Introduction and interview, 4 to 5 minutes): questions on familiar topics (home, work, studies, interests).
- Part 2 (Long turn / cue card): 1 minute to prepare and make notes, then speak for 1 to 2 minutes, followed by one or two brief rounding-off questions.
- Part 3 (Two-way discussion, 4 to 5 minutes): more abstract questions linked to the Part 2 topic.
- Marked on four equally weighted criteria (25% each): Fluency and Coherence, Lexical Resource, Grammatical Range and Accuracy, Pronunciation.`;

export const ACCURACY_RULES = `ACCURACY AND ANTI-HALLUCINATION RULES — follow strictly:
1. Use the facts above as ground truth. Do not state any IELTS format, timing, question count, criterion, or word count that contradicts them.
2. Do NOT invent specifics. In particular:
   - Do NOT give exact raw-score-to-band conversions as fixed rules (e.g. "30/40 = Band 7"). The official raw-to-band boundaries vary by test version and are not public as a fixed table. If you must reference this, say it is approximate and varies.
   - Do NOT invent statistics, percentages, pass rates, or "X% of candidates" figures.
   - Do NOT fabricate quotes from examiners, IELTS, the British Council, IDP or Cambridge, and do NOT claim "examiners always/never…" as official rules. Frame examiner preferences as what the band descriptors reward.
   - Do NOT promise guaranteed bands ("do this to guarantee Band 8") or "secret"/"insider" tricks.
3. Separate FACT from ADVICE. State the format/criteria as fact; phrase techniques as advice ("a reliable approach is…", "this tends to help because…"), never as official rules.
4. Any sample question, answer, or band-7/8 example you write is YOUR illustrative example — present it as such, never as an official IELTS item.
5. If you are unsure of a specific number or claim and it is not in the facts above, OMIT it rather than guess.
6. Use British English spelling and IELTS terminology consistently (e.g. "Task Achievement", "Coherence and Cohesion", "long turn", "cue card").
7. Before finishing, re-read your draft and delete or correct any claim about IELTS format, timing, scoring, or criteria that is not supported by the facts above or that you cannot verify against an official source.`;
