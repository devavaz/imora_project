#!/usr/bin/env node
/**
 * Demo builder — turns ONE BBC 6 Minute English episode into a "Listening Lab"
 * listen-only entry: the whole audio + transcript + vocabulary. No drills.
 *
 * Episode: "Stress-free family meals" (ep-260625). Audio already downloaded to
 * public/bbc/. Transcript + vocab come from the cached episode page (/tmp/ep.html).
 * Writes src/data/bbc/episodes.json.
 *
 * NOTE: BBC content — local demo only. Secure a licence before publishing.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), "../..");

function extractTranscript() {
  let h;
  try { h = readFileSync("/tmp/ep.html", "utf8"); } catch { return ""; }
  h = h.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  const txt = h
    .replace(/<\/(p|div|h[1-6]|li|br)>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&#39;|&rsquo;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ").replace(/&ndash;/g, "–").replace(/[ \t]+/g, " ");
  const lines = txt.split("\n").map((l) => l.trim()).filter(Boolean);
  const start = lines.findIndex((l) => /not a word-for-word transcript/i.test(l));
  const end = lines.findIndex((l, i) => i > start && /^Next$/.test(l));
  const body = lines.slice(start + 1, end === -1 ? start + 4 : end).join("\n");
  // one speaker turn per line for clean read-along
  return body.replace(/\s+(Neil|Georgie|Charlotte Stirling-Reed|Dr Anne Fishel|Ruth Alexander|Sharon Wee)\s+/g, "\n$1: ").trim();
}

const episodes = [
  {
    id: "stress-free-family-meals",
    title: "Stress-free family meals",
    episode: "ep-260625",
    date: "2026-06-25",
    durationSec: 405,
    audioUrl: "/bbc/stress-free-family-meals.mp3",
    hook: "What foods did you dislike when you were growing up?",
    summary:
      "Neil and Georgie discuss how parents can make family mealtimes less stressful, hearing from three child-nutrition experts.",
    transcript: extractTranscript(),
    vocab: [
      { word: "ups and downs", definition: "a mixture of good and bad things happening to someone" },
      { word: "mood", definition: "how a person is feeling at a particular time" },
      { word: "battleground", definition: "a place or situation where argument or conflict happens" },
      { word: "a big deal", definition: "something of special importance to you" },
      { word: "food allergy", definition: "a medical condition where certain foods make your body sick" },
      { word: "winning formula", definition: "a method or strategy that produces successful results" },
    ],
    source: "BBC 6 Minute English (demo — licence pending)",
  },
];

mkdirSync(join(ROOT, "src/data/bbc"), { recursive: true });
writeFileSync(join(ROOT, "src/data/bbc/episodes.json"), JSON.stringify(episodes, null, 2) + "\n");
console.log(`✓ Wrote src/data/bbc/episodes.json — ${episodes.length} episode(s)`);
console.log(`  transcript: ${episodes[0].transcript.length} chars · vocab: ${episodes[0].vocab.length}`);
