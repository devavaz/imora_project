/**
 * The podcast catalogue on disk: `content/podcast/episodes/<id>.json`, one
 * file per episode. Every script that writes an episode goes through here.
 *
 * It was one `episodes.json` of 378 episodes and 2.6MB, which meant every
 * sync rewrote a 2.6MB file (one more 2.6MB blob in a 370MB git pack), the app
 * parsed all 378 transcripts to serve one, and a diff of "what changed in this
 * episode" was unreadable. One file per episode is one row per change.
 *
 * Ordering is the index's business (`gen-episodes-index.mjs` sorts newest
 * first); files carry no order.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const EPISODES_DIR = join(ROOT, "content/podcast/episodes");

const SAFE_ID = /^[A-Za-z0-9_-]+$/;

export function episodePath(id) {
  if (!SAFE_ID.test(id)) throw new Error(`Unsafe episode id: ${id}`);
  return join(EPISODES_DIR, `${id}.json`);
}

/** Every episode on disk, in no particular order. */
export function loadEpisodes() {
  if (!existsSync(EPISODES_DIR)) return [];
  return readdirSync(EPISODES_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(EPISODES_DIR, f), "utf8")));
}

export function loadEpisode(id) {
  const path = episodePath(id);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

/**
 * Page furniture a scrape can leave after the last spoken line: the "Next"
 * link, bracketed link placeholders, a stray `&emsp;`, "Click here to listen…".
 * 22 transcripts ended in it, which reads as a cut-off transcript to anything
 * checking the last line. Only trailing lines are dropped — never dialogue.
 */
const TRAILING_JUNK = [
  /^Next$/i,
  /^\[[^\]]*\]$/,
  /^(&[a-z]+;|\s)+$/i,
  /^Click here to listen\b/i,
];

/**
 * Lines that start the page's footer, not speech: every spoken line carries a
 * speaker ("Neil: …"), so a bare "Next" / "Next…" / "Latest 6 Minute English"
 * line is where the scrape ran into the episode list. 20 transcripts carried
 * that list — up to 6,000 characters of other episodes' titles and dates.
 */
const FOOTER_START = [
  /^Next\s*(\.\.\.|…|$)/i,
  /^Latest (6 Minute English|The English We Speak|Real Easy English|Office English)$/i,
  /^Now try this\b/i,
];

export function cleanTranscript(text) {
  if (typeof text !== "string") return text;
  const all = text.split("\n");
  const footer = all.findIndex((l) => FOOTER_START.some((re) => re.test(l.trim())));
  const lines = footer > 0 ? all.slice(0, footer) : all;
  while (lines.length && (!lines.at(-1).trim() || TRAILING_JUNK.some((re) => re.test(lines.at(-1).trim())))) lines.pop();
  return lines.join("\n");
}

/** One presenter, several spellings — Gemini writes what it hears. */
const NAME_ALIASES = [
  [/^(?:fay|fe|fei)(?:\s*(?:fay|fe|fei))?$/i, "Feifei"],
  [/^pipp?er$/i, "Pippa"],
];

/**
 * The presenters and regular guests a placeholder may be renamed to. A list,
 * not a pattern: "I'm Scared I Can't Be Myself" is an episode title, and a
 * wrong name on every line is worse than "Speaker 2".
 */
const PRESENTERS = new Set([
  "Neil", "Georgie", "Georgina", "Beth", "Phil", "Pippa", "Becca", "Sam", "Rob",
  "Feifei", "Roy", "Catherine", "Dan", "Sophie", "Sian", "Will", "William",
  "Hanan", "Harry", "James", "Mike", "Ellie", "Brad", "Terry", "Tracy",
  "Jiaying", "Jiying", "Kelsey", "Callum", "Yvonne", "Alice", "Tom", "Finn",
]);

// How a presenter says who they are: "I'm Rob.", "And I'm Sam.",
// "with me, Fay Fay", "And me, Roy", "My name's Beth".
const SELF_INTRO = /(?:\bI'm|\bI am|\b[Mm]y name(?:'s| is)|\b[Ww]ith me,?|\b[Aa]nd me,?)\s+([A-Z][a-z]+(?:\s?[A-Z][a-z]+)?)\b/;

function presenterName(raw) {
  const words = raw.trim();
  for (const candidate of [words, words.split(/\s/)[0]]) {
    for (const [re, canon] of NAME_ALIASES) if (re.test(candidate)) return canon;
    if (PRESENTERS.has(candidate)) return candidate;
  }
  return null;
}

/**
 * Put the right presenter names on a transcript. Gemini labels voices it
 * cannot name "Speaker 1:", "Speaker 2:" (114 transcripts), and when told to
 * name every line it sometimes guesses: "Rob: … This is News Review. I'm
 * Neil." A label takes a new name only from its own introduction in the
 * opening lines ("Speaker 3: And me, Roy."), only when that name is a known
 * presenter no label already uses, and only when every rename in the
 * transcript is that clean. A placeholder nobody names keeps its placeholder.
 */
export function nameSpeakers(text) {
  if (typeof text !== "string") return text;
  const lines = text.split("\n");
  const LABEL = /^(Speaker \d+|[A-Z][A-Za-z'-]+(?: [A-Z][A-Za-z'-]+)?):\s*(.*)$/;
  const labels = new Set(lines.map((l) => l.match(LABEL)?.[1]).filter(Boolean));
  // Every presenter name each label introduces itself as in the opening lines.
  const intros = new Map();
  for (const line of lines.slice(0, 15)) {
    const m = line.match(LABEL);
    if (!m) continue;
    // A guessed presenter name can be wrong; a guest's or narrator's is left alone.
    if (!/^Speaker \d+$/.test(m[1]) && !PRESENTERS.has(m[1])) continue;
    const intro = m[2].match(SELF_INTRO);
    const name = intro && presenterName(intro[1]);
    if (!name) continue;
    if (!intros.has(m[1])) intros.set(m[1], new Set());
    intros.get(m[1]).add(name);
  }
  // All or nothing. One label introducing two people ("…with me, Feifei" /
  // "I'm Neil"), two labels claiming one name, or a name another label already
  // uses all mean the voices are merged or the lines are shifted by one ("Phil:
  // I'm Neil." / "Neil: And I'm Phil.") — and a swap cannot be told from a
  // shift without the audio. Any of those leaves the transcript as it is.
  const found = new Map();
  for (const [label, names] of intros) {
    if (names.size !== 1) return text;
    const [name] = names;
    if (name !== label) found.set(label, name);
  }
  const targets = [...found.values()];
  if (new Set(targets).size !== targets.length || targets.some((n) => labels.has(n))) return text;
  if (!found.size) return text;
  return lines
    .map((line) => {
      const label = line.match(LABEL)?.[1];
      return label && found.has(label) ? found.get(label) + line.slice(label.length) : line;
    })
    .join("\n");
}

/** Write one episode. The file is the episode; nothing else needs updating
 *  except the index, which `bbc:gen-index` / prebuild rebuilds. */
export function saveEpisode(episode) {
  if (!episode?.id) throw new Error("Episode has no id");
  mkdirSync(EPISODES_DIR, { recursive: true });
  const clean = { ...episode, transcript: nameSpeakers(cleanTranscript(episode.transcript)) };
  writeFileSync(episodePath(episode.id), JSON.stringify(clean, null, 2) + "\n");
}

export function saveEpisodes(episodes) {
  for (const e of episodes) saveEpisode(e);
}

export function deleteEpisode(id) {
  const path = episodePath(id);
  if (existsSync(path)) unlinkSync(path);
}
