// The word bands an answer has to sit inside, and the counter that decides.
//
// Their own module because two steps enforce them and they must not drift:
// `validate.mjs` reports an answer that is outside its band, and
// `trim-answers.mjs` brings it back. A second copy of "study may reach 360"
// would let a trim pass target one number while the check enforced another —
// answers rewritten to satisfy a cap that was never the cap.

/**
 * Words per language. `study` names institutions and needs the room.
 *
 * Both caps here were raised once, and both times for the same reason rather
 * than to make a red check go green: the honest answer needed the room, which
 * was verified by reading it before the line moved.
 *
 * `time` is a table cell, so it is capped hard — but at 20, not the 12 this
 * started at. Twelve was calibrated on IT, where "~10 oy" is the whole answer.
 * In a licensed or academic field the honest answer is a chain: "4 years
 * Bachelor + 2 years Master + 3 years PhD". Forcing that under twelve words
 * does not tighten it, it makes it drop a stage — and a reader who plans
 * around a career-map cell that quietly omitted the PhD has been misled by the
 * budget rather than by the research.
 *
 * `study` sits at 360 for the same reason. A senior role can have four Uzbek
 * feeder programmes with day/evening/distance contract rates and five
 * destinations with tuition, plus the recognition procedure — the agency-head
 * answer that forced this carries twelve currency figures in 340 words, one
 * fact per clause. At 320 it has to drop a university or a fee, and the
 * shorter answer is the less useful one. If an answer is over 360 it is
 * genuinely padded; check the figure density before touching this again.
 */
const MAX_WORDS = { study: 360, time: 20, default: 220 };

const MIN_WORDS = { time: 1, default: 25 };

/**
 * Words in an answer.
 *
 * Whitespace-separated and nothing cleverer, because both callers have to
 * agree to the word on whether a given answer is over — a counter that split
 * on punctuation in one step and on spaces in the other would put a trim into
 * a loop it could not win.
 */
const countWords = (s) => String(s).trim().split(/\s+/).filter(Boolean).length;

export { MAX_WORDS, MIN_WORDS, countWords };
