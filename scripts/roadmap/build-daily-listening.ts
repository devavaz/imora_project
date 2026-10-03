#!/usr/bin/env tsx
/**
 * The daily Challenge's Listening plan — which BBC podcast episode each day
 * plays, its table's "Hear it again" clips, and the lines its dictation replays.
 *
 *   npm run roadmap:daily-listening                     # all 30 days
 *   npm run roadmap:daily-listening -- --days=3         # the first three, to try it
 *
 * Editing one day (the other days stay as they are):
 *   ... -- --day=6 --episode=p0ctbd7m                   # swap the day's episode
 *   ... -- --day=6 --lines=2,5,7                        # re-pick its dictation lines (candidate numbers)
 *   ... -- --candidates=p0ctbd7m                        # print an episode's candidate lines as JSON
 *
 * Choosing: one episode per day that carries a table
 * (`content/podcast/tables/<id>.json`) and local karaoke timings
 * (`src/data/bbc/timings/<id>.json`). The first ten days are beginner,
 * Section 1 tables (Conversations, Easy English, the one-minute Vocabulary
 * episodes); the rest are Section 3 discussions. Shows rotate within each
 * stretch, newest episodes first. A table qualifies only if it passes
 * `checkTable` with its timings — the same check the corpus test runs — so
 * every "Hear it again" clip can be found.
 *
 * Timing: none to do. The episode's Whisper timings already hold every word,
 * so lines and clips are cut from them directly — no audio download, no
 * Whisper run. The output is `TimedSegment`s, the shape `Dictation` grades.
 *
 * Output: `content/roadmap/daily-listening.json`.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import type { PodcastTableExercise } from "../../src/data/bbc/table-exercise";
import {
  findPromoSentences,
  inRanges,
  lessonStart,
  promoSkips,
  type TimedSegment,
  type TimedTranscript,
  type TimedWord,
} from "../../src/data/bbc/timings";
import { checkTable, locate, words as tokens } from "../../src/lib/podcast-table";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(ROOT, "content/roadmap/daily-listening.json");
const TABLES = join(ROOT, "content/podcast/tables");
const EPISODES = join(ROOT, "content/podcast/episodes");
const TIMINGS = join(ROOT, "src/data/bbc/timings");

const args = process.argv.slice(2);
const flag = (name: string) => (args.find((a) => a.startsWith(`--${name}=`)) ?? "").split("=")[1] ?? "";
const DAYS = Number(flag("days")) || 30;
/** Days 1..BEGINNER_DAYS play Section 1 tables; the rest Section 3. */
const BEGINNER_DAYS = 10;

/** Rotation order per stretch: the show a Band 5.5 reader copes with best first. */
const SHOWS: Record<1 | 3, string[]> = {
  1: ["conversations", "easy", "vocab", "work"],
  3: ["news", "6min", "work", "vocab"],
};

const MIN_SENTENCES = 3;
const MAX_SENTENCES = 5;
/** A sentence longer than this is a paragraph to type, not a dictation line. */
const MAX_WORDS = 24;
const MIN_WORDS = 5;
/** A clip longer than this is a lecture, not a replay. */
const MAX_CLIP = 12;

type Episode = { id: string; show: string; title: string; date: string; audioUrl: string; transcript: string };
type Candidate = { ep: Episode; table: PodcastTableExercise; timings: TimedTranscript };
type Clip = { from: number; to: number; text: string; term: string };

const read = <T>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;
const round = (n: number) => Number(n.toFixed(2));

function load(id: string): Candidate | null {
  const timingsPath = join(TIMINGS, `${id}.json`);
  const episodePath = join(EPISODES, `${id}.json`);
  if (!existsSync(timingsPath) || !existsSync(episodePath)) return null;
  return {
    ep: read<Episode>(episodePath),
    table: read<PodcastTableExercise>(join(TABLES, `${id}.json`)),
    timings: read<TimedTranscript>(timingsPath),
  };
}

/**
 * The lesson's spoken sentences, cut from the timed words at full stops.
 * The BBC's download line, hello-and-plug and promos are left out — they are
 * not the lesson, and the player starts past them.
 */
function sentencesOf(t: TimedTranscript): TimedSegment[] {
  const from = lessonStart(t);
  const promos = findPromoSentences(t);
  const out: TimedSegment[] = [];
  for (const seg of t.segments) {
    let run: TimedWord[] = [];
    const flush = () => {
      if (run.length && run[0].start >= from - 0.05 && !inRanges(run[0].start, promos)) {
        out.push({
          speaker: seg.speaker,
          start: round(run[0].start),
          end: round(run[run.length - 1].end),
          text: run.map((w) => w.word.trim()).join(" "),
          words: run.map((w) => ({ word: w.word.trim(), start: round(w.start), end: round(w.end) })),
        });
      }
      run = [];
    };
    for (const w of seg.words) {
      if (!w.word.trim()) continue;
      run.push(w);
      if (/[.?!]["”’']?$/.test(w.word.trim())) flush();
    }
    flush();
  }
  return out.filter((s) => s.end > s.start);
}

const isLine = (s: TimedSegment) => s.words.length >= MIN_WORDS && s.words.length <= MAX_WORDS;

/** Index of the sentence a moment falls in (or the next one to start). */
const sentenceAt = (sents: TimedSegment[], t: number) => {
  const i = sents.findIndex((s) => s.end >= t - 0.05);
  return i < 0 ? sents.length - 1 : i;
};

/** Question number → sentence index span [first, last] its evidence is spoken in. */
function evidenceSpans(c: Candidate, sents: TimedSegment[]) {
  const spans: Record<string, [number, number]> = {};
  for (const [n, phrase] of Object.entries(c.table.evidence)) {
    const t = locate(c.timings, phrase);
    if (t === null) continue;
    const first = sentenceAt(sents, t);
    // The evidence may run past a full stop; follow it word by word.
    const flat = sents.flatMap((s, si) => s.words.map((w) => ({ si, start: w.start })));
    const at = flat.findIndex((w) => w.start >= t - 0.05);
    const end = flat[Math.min(flat.length - 1, Math.max(0, at) + tokens(phrase).length - 1)];
    spans[n] = [first, Math.max(first, end?.si ?? first)];
  }
  return spans;
}

/** One replay per question: the sentence(s) that carried its answer. */
function clipsOf(c: Candidate, sents: TimedSegment[]): Record<string, Clip> {
  const clips: Record<string, Clip> = {};
  for (const [n, [a, b]] of Object.entries(evidenceSpans(c, sents))) {
    const span = sents.slice(a, b + 1);
    const from = Math.max(0, span[0].start - 0.4);
    const evidenceAt = locate(c.timings, c.table.evidence[n]) ?? span[0].start;
    // A long turn with no full stop: replay from the evidence, not the turn's start.
    const start = span[span.length - 1].end - from > MAX_CLIP ? Math.max(0, evidenceAt - 0.4) : from;
    const text = span[span.length - 1].end - from > MAX_CLIP ? c.table.evidence[n] : span.map((s) => s.text).join(" ");
    clips[n] = {
      from: round(start),
      to: round(Math.min(span[span.length - 1].end + 0.3, start + MAX_CLIP)),
      text,
      term: c.table.answers[n][0],
    };
  }
  return clips;
}

/** Every line a day could dictate, the ones carrying an answer flagged. */
function candidates(c: Candidate) {
  const sents = sentencesOf(c.timings);
  const answer = new Set(Object.values(evidenceSpans(c, sents)).flatMap(([a, b]) => range(a, b)));
  return sents
    .map((s, i) => ({ i, s, answer: answer.has(i) }))
    .filter((x) => isLine(x.s))
    .map((x, k) => ({ n: k + 1, ...x }));
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/**
 * The dictation: lines that carry an answer, in the order heard. Too few, and
 * the rest come spread through the lesson — still ear-and-spelling practice.
 */
function autoLines(c: Candidate) {
  const all = candidates(c);
  const aimed = all.filter((x) => x.answer).slice(0, MAX_SENTENCES);
  if (aimed.length >= MIN_SENTENCES) return { lines: aimed.map((x) => x.s), aimed: true };
  const rest = all.filter((x) => !x.answer);
  const need = MAX_SENTENCES - aimed.length;
  const step = rest.length / need;
  const spread = rest.length <= need ? rest : Array.from({ length: need }, (_, i) => rest[Math.floor(i * step + step / 2)]);
  const lines = [...aimed, ...spread].sort((x, y) => x.i - y.i).map((x) => x.s);
  return { lines, aimed: false };
}

function qualifies(c: Candidate): boolean {
  if (checkTable(c.table, c.ep.transcript, c.timings).length) return false;
  const sents = sentencesOf(c.timings);
  const clips = clipsOf(c, sents);
  if (Object.keys(clips).length !== Object.keys(c.table.answers).length) return false;
  return autoLines(c).lines.length >= MIN_SENTENCES;
}

/**
 * Plugs after the lesson has started, and the jingle after each — what the
 * player jumps over, as the podcast room's does. The ones before `startAt`
 * are already behind it.
 */
function skipsOf(t: TimedTranscript) {
  const from = lessonStart(t);
  return promoSkips(t, findPromoSentences(t))
    .filter((r) => r.start >= from && r.end > r.start)
    .map((r) => ({ start: round(r.start), end: round(r.end) }));
}

function buildDay(day: number, c: Candidate, lines: TimedSegment[], aimed: boolean) {
  return {
    day,
    episodeId: c.ep.id,
    title: c.ep.title,
    show: c.ep.show,
    section: c.table.section,
    audioUrl: c.ep.audioUrl,
    /** Where the lesson starts, past the BBC's download line and jingle. */
    startAt: round(lessonStart(c.timings)),
    /** Plugs later in the recording that playback jumps over. */
    skips: skipsOf(c.timings),
    /** True when every line carries an answer. */
    aimed,
    sentences: lines,
    /** Question number → the line that carried its answer, for "Hear it again". */
    clips: clipsOf(c, sentencesOf(c.timings)),
  };
}

const say = (d: { day: number; episodeId: string; show: string; sentences: unknown[]; aimed: boolean }) =>
  console.log(`  ✓ day ${String(d.day).padStart(2)}  ${d.episodeId.padEnd(10)} ${d.show.padEnd(14)} ${d.sentences.length} lines${d.aimed ? "" : " (spread)"}`);

const find = (id: string) => {
  const c = existsSync(join(TABLES, `${id}.json`)) ? load(id) : null;
  if (!c || !qualifies(c)) {
    console.error(`  ✗ ${id}: not an episode with a checked table and local timings`);
    process.exit(1);
  }
  return c;
};

const candidatesOf = flag("candidates");
const oneDay = Number(flag("day")) || 0;

if (candidatesOf) {
  console.log(JSON.stringify(candidates(find(candidatesOf)).map(({ n, s, answer }) => ({ n, speaker: s.speaker, text: s.text, answer, start: s.start, end: s.end }))));
} else if (oneDay) {
  const plan = read<{ days: { day: number; episodeId: string }[] }>(OUT);
  const at = plan.days.findIndex((d) => d.day === oneDay);
  if (at < 0) {
    console.error(`  ✗ day ${oneDay} is not in the plan`);
    process.exit(1);
  }
  const c = find(flag("episode") || plan.days[at].episodeId);
  const wanted = flag("lines");
  let picked: { lines: TimedSegment[]; aimed: boolean };
  if (wanted) {
    const all = candidates(c);
    const ns = wanted.split(",").map(Number);
    const bad = ns.find((n) => !all.some((x) => x.n === n));
    if (bad !== undefined) {
      console.error(`  ✗ line ${bad} is not a candidate for ${c.ep.id}`);
      process.exit(1);
    }
    if (ns.length < MIN_SENTENCES || ns.length > MAX_SENTENCES) {
      console.error(`  ✗ pick ${MIN_SENTENCES}–${MAX_SENTENCES} lines, got ${ns.length}`);
      process.exit(1);
    }
    const chosen = all.filter((x) => ns.includes(x.n));
    picked = { lines: chosen.map((x) => x.s), aimed: chosen.every((x) => x.answer) };
  } else {
    picked = autoLines(c);
  }
  const built = buildDay(oneDay, c, picked.lines, picked.aimed);
  plan.days[at] = built;
  writeFileSync(OUT, `${JSON.stringify(plan, null, 2)}\n`);
  say(built);
  console.log(`Updated day ${oneDay} in content/roadmap/daily-listening.json`);
} else {
  // Every table with timings, grouped by section and show, newest first.
  const pools = new Map<string, Candidate[]>();
  for (const f of readdirSync(TABLES).filter((f) => f.endsWith(".json")).sort()) {
    const c = load(f.replace(/\.json$/, ""));
    if (!c) continue;
    const key = `${c.table.section}:${c.ep.show}`;
    pools.set(key, [...(pools.get(key) ?? []), c]);
  }
  for (const pool of pools.values()) pool.sort((a, b) => b.ep.date.localeCompare(a.ep.date));

  const days: unknown[] = [];
  const turn: Record<1 | 3, number> = { 1: 0, 3: 0 };
  for (let day = 1; day <= DAYS; day++) {
    const section = day <= BEGINNER_DAYS ? 1 : 3;
    const shows = SHOWS[section];
    let chosen: Candidate | undefined;
    for (let k = 0; k < shows.length && !chosen; k++) {
      const pool = pools.get(`${section}:${shows[(turn[section] + k) % shows.length]}`) ?? [];
      while (pool.length && !chosen) {
        const c = pool.shift()!;
        if (qualifies(c)) chosen = c;
      }
    }
    turn[section]++;
    if (!chosen) {
      console.error(`  ✗ day ${day}: no Section ${section} episode left`);
      process.exit(1);
    }
    const { lines, aimed } = autoLines(chosen);
    const built = buildDay(day, chosen, lines, aimed);
    days.push(built);
    say(built);
  }
  writeFileSync(OUT, `${JSON.stringify({ source: "podcast-tables", days }, null, 2)}\n`);
  console.log(`Wrote ${days.length} day(s) to content/roadmap/daily-listening.json`);
}
