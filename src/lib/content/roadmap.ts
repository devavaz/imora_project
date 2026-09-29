import "server-only";

import road from "@content/roadmap/road.json";
import { validateExercise, validateSet } from "@/lib/exercises/check";
import type { Exercise } from "@/lib/exercises/types";
import type { RoadmapAudio, RoadmapRoad, RoadmapUnit } from "@/lib/roadmap/types";
import { arr, nonEmpty, num, obj, opt, str, ContentError, type Validator } from "./validate";

/**
 * The Roadmap corpus — `content/roadmap/`, and this module is the only thing
 * that opens it (content/README.md, rules 1–2).
 *
 *   road.json            the band road: its chapters and every unit on it, live or coming
 *   units/<id>.json      one unit's words, dictation talk, exercises and model answer
 *   audio/<id>.json      that unit's rendered audio, written by `npm run roadmap:audio`
 *
 * A unit on the road with no file is drawn as "coming soon" — which is what
 * lets the road show where it leads before every stop on it is written.
 */

const UNIT_FILES = {
  environment: () => import("@content/roadmap/units/environment.json"),
} satisfies Record<string, () => Promise<{ default: unknown }>>;

const AUDIO_FILES = {
  environment: () => import("@content/roadmap/audio/environment.json"),
} satisfies Record<string, () => Promise<{ default: unknown }>>;

export type RoadmapUnitId = keyof typeof UNIT_FILES;

export const ROADMAP_UNIT_IDS = Object.keys(UNIT_FILES) as RoadmapUnitId[];

function isUnitId(id: string): id is RoadmapUnitId {
  return Object.hasOwn(UNIT_FILES, id);
}

const validateWord = obj({
  word: nonEmpty,
  ipa: nonEmpty,
  pos: nonEmpty,
  stress: nonEmpty,
  definition: nonEmpty,
  example: nonEmpty,
  collocations: arr(nonEmpty),
  upgrade: opt(nonEmpty),
});

/** An exercise is checked by the exercise engine itself, not re-described here. */
const exercise: Validator<Exercise> = (v, p) => {
  if (typeof v !== "object" || v === null) throw new ContentError(p, "expected an exercise");
  const problem = validateExercise(v as Exercise);
  if (problem) throw new ContentError(p, problem);
  return v as Exercise;
};

const validateUnit = obj({
  id: nonEmpty,
  title: nonEmpty,
  glyph: nonEmpty,
  topic: nonEmpty,
  goal: nonEmpty,
  words: arr(validateWord),
  dictation: obj({ title: nonEmpty, text: nonEmpty }),
  think: obj({ exercises: arr(exercise) }),
  shadowing: obj({ id: nonEmpty, question: nonEmpty, script: nonEmpty }),
});

const validateRoad = obj({
  band: nonEmpty,
  target: nonEmpty,
  title: nonEmpty,
  chapters: (v, p) => {
    if (typeof v !== "object" || v === null) throw new ContentError(p, "expected an object");
    return Object.fromEntries(Object.entries(v).map(([k, label]) => [k, nonEmpty(label, `${p}.${k}`)]));
  },
  units: arr(obj({ id: nonEmpty, title: nonEmpty, glyph: nonEmpty, chapter: nonEmpty, goal: nonEmpty })),
});

export function parseUnit(id: string, raw: unknown): RoadmapUnit {
  const file = `content/roadmap/units/${id}.json`;
  const unit = validateUnit(raw, file);
  if (unit.id !== id) throw new ContentError(`${file}.id`, `expected "${id}", got "${unit.id}"`);
  if (unit.words.length < 4 || unit.words.length > 10) {
    throw new ContentError(`${file}.words`, "a unit teaches 4–10 words");
  }
  const seen = new Set<string>();
  unit.words.forEach((w, i) => {
    const key = w.word.toLowerCase();
    if (seen.has(key)) throw new ContentError(`${file}.words[${i}]`, `duplicate headword "${w.word}"`);
    seen.add(key);
  });
  const set = validateSet(unit.think.exercises);
  if (set) throw new ContentError(`${file}.think.exercises`, set);
  return unit;
}

export function parseRoad(raw: unknown): RoadmapRoad {
  const r = validateRoad(raw, "content/roadmap/road.json");
  const chapters = Object.fromEntries(Object.entries(r.chapters).map(([k, label]) => [k, { label }]));
  return {
    band: r.band,
    target: r.target,
    title: r.title,
    chapters,
    nodes: r.units.map((u, i) => {
      if (!(u.chapter in chapters)) {
        throw new ContentError(`content/roadmap/road.json.units[${i}].chapter`, `unknown chapter "${u.chapter}"`);
      }
      return { id: u.id, title: u.title, glyph: u.glyph, chapter: u.chapter, rule: u.goal, live: isUnitId(u.id) };
    }),
  };
}

const validateAudio = obj({
  words: (v, p) => {
    if (typeof v !== "object" || v === null) throw new ContentError(p, "expected an object");
    return Object.fromEntries(
      Object.entries(v).map(([k, e]) => [k, obj({ word: nonEmpty, example: nonEmpty })(e, `${p}.${k}`)]),
    );
  },
  dictation: obj({
    url: nonEmpty,
    seconds: num,
    segments: arr(
      obj({
        speaker: (v) => (typeof v === "string" ? v : null),
        start: num,
        end: num,
        text: str,
        words: arr(obj({ word: nonEmpty, start: num, end: num })),
      }),
    ),
  }),
  shadowing: obj({ url: nonEmpty, seconds: num, words: arr(num), voice: str, match: num }),
});

let roadMemo: RoadmapRoad | null = null;

/** The band road — every unit on it, live or coming. */
export function getRoadmapRoad(): RoadmapRoad {
  roadMemo ??= parseRoad(road);
  return roadMemo;
}

const units = new Map<string, Promise<RoadmapUnit | null>>();

/** One unit by id, or null when the road has no written unit by that name. */
export function getRoadmapUnit(id: string): Promise<RoadmapUnit | null> {
  if (!isUnitId(id)) return Promise.resolve(null);
  let pending = units.get(id);
  if (!pending) {
    pending = UNIT_FILES[id]().then((mod) => parseUnit(id, mod.default));
    units.set(id, pending);
  }
  return pending;
}

const audios = new Map<string, Promise<RoadmapAudio | null>>();

/**
 * A unit's rendered audio, or null before `roadmap:audio` has run for it.
 *
 * Checked against the unit, not just parsed: audio rendered from an older
 * script times words that are no longer there, and a player driven by those
 * times highlights and grades the wrong words without looking broken.
 */
export function getRoadmapAudio(unit: RoadmapUnit): Promise<RoadmapAudio | null> {
  const id = unit.id;
  if (!isUnitId(id)) return Promise.resolve(null);
  let pending = audios.get(id);
  if (!pending) {
    pending = AUDIO_FILES[id]()
      .then((mod) => {
        const audio: RoadmapAudio = validateAudio(mod.default, `content/roadmap/audio/${id}.json`);
        return audioMatches(unit, audio) ? audio : null;
      })
      .catch(() => null);
    audios.set(id, pending);
  }
  return pending;
}

/** Every word has its clips, and the shadowing times address the script's tokens. */
export function audioMatches(unit: RoadmapUnit, audio: RoadmapAudio): boolean {
  if (unit.words.some((w) => !audio.words[w.word])) return false;
  const tokens = unit.shadowing.script.split(/\s+/).filter(Boolean).length;
  if (audio.shadowing.words.length !== tokens) return false;
  const dictated = audio.dictation.segments.flatMap((s) => s.words.map((w) => w.word)).join(" ");
  return dictated === unit.dictation.text.split(/\s+/).filter(Boolean).join(" ");
}
