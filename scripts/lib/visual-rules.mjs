/**
 * The published rules for the two visual task types, as pure functions.
 *
 * Extracted from scripts/drills/validate-visual.mjs so the CLI and the
 * get9admin **Visuals** console run the same checks. Duplicating them would
 * guarantee drift, and the console is where someone actually looks at a plan
 * and decides it is wrong — the two must agree.
 *
 * No I/O, no imports: the caller supplies the drill and whether its image
 * resolves. Every rule cites the source it comes from:
 *
 *  [1] ielts.org, Listening test format — "you have to complete labels on a
 *      visual … assesses the ability to understand a description of a place,
 *      and to relate this to a visual representation … language expressing
 *      spatial relationships and directions".
 *  [2] UCLES 2009, IELTS Listening Task Type 3 teacher's pack (town-library
 *      plan): nine lettered rooms A–I for five questions, key H G D B F, and a
 *      tapescript that names no letter — "opposite this the first room on your
 *      left", "just beyond the librarian's desk on the right".
 *  [3] ielts.org, "10 tips for answering map or plan questions": "Listen for
 *      words/phrases that tell you the direction to move in or where something
 *      is"; answer letters "don't necessarily indicate the order they appear in
 *      the recording".
 *  [4] UCLES 2009, Academic Reading Task Type 10 (diagram label completion):
 *      the visual is a real drawing, the word box holds more options than
 *      gaps, and answers "do not necessarily occur in the order of the
 *      passage".
 */

export const SPATIAL_CUES = [
  "left", "right", "opposite", "past", "beyond", "behind", "in front", "next to",
  "straight ahead", "straight on", "corner", "far end", "north", "south", "east",
  "west", "between", "across", "adjacent", "alongside", "top of", "bottom of",
  "middle", "centre", "center", "entrance", "first", "second", "third", "turn",
];

const finding = (level, code, message) => ({ level, code, message });

/** Any bare capital A–J read aloud is the key being dictated, however phrased. */
export function spokenLetters(text) {
  const out = [];
  for (const m of String(text ?? "").matchAll(/\b([A-J])\b(?![a-z'’])/g)) {
    if (m[1] === "I") continue; // the pronoun
    if (m[1] === "A" && /^A\s+[a-z]/.test(String(text).slice(m.index))) continue; // the article
    out.push(String(text).slice(Math.max(0, m.index - 34), m.index + 14).trim());
  }
  return out;
}

function keyOf(items, answers) {
  return items.map((it) => {
    const a = answers?.[String(it.number)];
    return String(Array.isArray(a) ? a[0] : a ?? "").trim().toUpperCase();
  });
}

/**
 * All rules for one visual drill.
 *
 * Composed by what the drill *has*, not by what it is called. A listening
 * diagram-labelling task ("label the flask", letters A–F, spoken audio) has
 * exactly the same failure modes as a map: the audio can read the key aloud and
 * the key can run alphabetically. Routing on map-vs-diagram missed both on the
 * two listening diagram drills, so the split is now:
 *
 *   image           every visual drill
 *   letter pool     any drill whose answers are letters
 *   narration       any drill with a transcript
 *   diagram extras  the drawing-specific traps
 *
 * @param {"map_labeling"|"diagram_labeling"} kind
 * @param {{ group: any, answers: any, transcript?: string }} drill
 * @param {{ imageResolves: boolean }} ctx
 */
export function checkVisualDrill(kind, drill, ctx) {
  const out = [];
  const group = drill.group ?? {};
  const items = group.items ?? [];
  const choices = group.choices ?? [];
  const key = keyOf(items, drill.answers);
  const label = kind === "map_labeling" ? "map/plan" : "diagram";

  if (!ctx.imageResolves) {
    out.push(
      finding("error", "no-image",
        `no ${label} image — the task is "relate a description to a visual representation" [1]; without one it is unanswerable`),
    );
  }

  const lettered = key.length > 0 && key.every((v) => /^[A-J]$/.test(v));
  if (lettered) {
    const letters = choices.length
      ? choices.map((c) => String(c.label).trim().toUpperCase())
      : [...new Set(key)].sort();
    if (letters.length && letters.length < items.length + 2) {
      out.push(
        finding("warn", "few-distractors",
          `${letters.length} lettered positions for ${items.length} questions — the UCLES sample offers 9 for 5 [2]; add unused positions as distractors`),
      );
    }

    const prompts = items.map((it) => String(it.prompt ?? "").trim().toLowerCase());
    const mirrored = choices.filter((c) => {
      const t = String(c.text ?? "").trim().toLowerCase();
      if (!t || t === String(c.label).trim().toLowerCase()) return false;
      if (/^(location|position|place|point)\s+[a-j]$/i.test(t)) return false;
      return prompts.includes(t);
    });
    if (mirrored.length) {
      out.push(
        finding("error", "options-mirror-prompts",
          `${mirrored.length} option(s) repeat a question's place name (e.g. "${mirrored[0].label}: ${mirrored[0].text}") — options must be bare positions on the drawing [2], or the answer key is sitting in the payload`),
      );
    }

    if (key.length >= 4 && key.every((k, i) => i === 0 || k > key[i - 1])) {
      const alphabetical = key.every((k, i) => k === String.fromCharCode(65 + i));
      out.push(
        finding(alphabetical ? "error" : "warn", "key-in-order",
          alphabetical
            ? `key is ${key.join(" ")} — answerable without listening. Letters must not run in order [3] (UCLES key: H G D B F [2])`
            : `key ${key.join(" ")} runs strictly A→Z — letters "don't necessarily indicate the order they appear in the recording" [3]`),
      );
    }
  }

  const transcript = String(drill.transcript ?? "");
  if (transcript) {
    const spoken = spokenLetters(transcript);
    if (spoken.length) {
      out.push(
        finding("error", "audio-names-letter",
          `audio reads a letter aloud ${spoken.length}x (e.g. "…${spoken[0]}…") — the UCLES tapescript names none [2]; the candidate should locate it from the description`),
      );
    }
    const lower = transcript.toLowerCase();
    const hits = SPATIAL_CUES.filter((w) => lower.includes(w));
    if (hits.length < 6) {
      out.push(
        finding("warn", "thin-spatial-language",
          `only ${hits.length} spatial cue(s) in the transcript — this type tests "language expressing spatial relationships and directions" [1]`),
      );
    }
  }

  if (kind === "diagram_labeling") {
    if (group.context && String(group.context).trim()) {
      const artish = /[|+\-]{4,}|[↓→←↑]|\s{4,}\S/.test(group.context);
      out.push(
        finding(artish ? "error" : "warn", "dead-context",
          artish
            ? "group.context holds ASCII art — MapDiagramView never renders context for diagram_labeling, so this is invisible. The drawing belongs in imageUrl [4]"
            : "group.context is set but diagram_labeling does not render it"),
      );
    }
    const defining = items.filter((it) => {
      const p = String(it.prompt ?? "").trim();
      return p.length > 34 && !/_{3,}/.test(p) &&
        /\b(that|which|containing|contains|used to|where|the part)\b/i.test(p);
    });
    if (defining.length) {
      out.push(
        finding("warn", "defining-prompts",
          `${defining.length} prompt(s) read as definitions, e.g. "${defining[0].prompt.slice(0, 52)}…" — a label on a diagram names a position, it does not define the word [4]`),
      );
    }
  }

  return out;
}
