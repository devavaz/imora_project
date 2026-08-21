#!/usr/bin/env node
/**
 * Rewrite triple phone/postcode/letter echoes into the real IELTS pattern:
 * one full dictation, then last 4–5 digits / inward postcode / last letters.
 *
 *   node scripts/tts/fix-spell-echo.mjs
 *   node scripts/tts/fix-spell-echo.mjs s1-adult-ballet-enrolment
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import { execFileSync } from "node:child_process";

const HERE = dirname(new URL(import.meta.url).pathname);
const ROOT = resolve(HERE, "../..");
const SCRIPTS = join(ROOT, "src/data/tts/scripts");

const WORD2D = {
  zero: "0", oh: "0", nought: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};
const D2WORD = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const PC_RE = /\b[A-Z]{1,2}\d{1,2}[A-Z]?\s*\d[A-Z]{2}\b/gi;
const LETTER_RE = /\b(?:[A-Z],\s*){3,}[A-Z]\b/g;

function extractDigits(text) {
  const raw = String(text || "");
  const words = [];
  for (const m of raw.toLowerCase().matchAll(
    /\b(zero|oh|nought|one|two|three|four|five|six|seven|eight|nine)\b/g,
  )) {
    words.push(WORD2D[m[1]]);
  }
  const compact = [];
  for (const m of raw.matchAll(/\b0?\d[\d\s]{7,}\d\b/g)) {
    compact.push(m[0].replace(/\D/g, ""));
  }
  const singles = [];
  const singleBits = raw.match(/\b(?:\d,\s*){5,}\d\b/g) || [];
  for (const chunk of singleBits) singles.push(...chunk.replace(/\s/g, "").split(",").filter(Boolean));
  const wordStr = words.join("");
  const singleStr = singles.join("");
  const best = [wordStr, singleStr, ...compact].sort((a, b) => b.length - a.length)[0] || "";
  return {
    digits: best,
    wordLen: Math.max(wordStr.length, singleStr.length),
    compact: compact[0] || (best.length >= 10 ? best : ""),
  };
}

function prettyPhone(digits) {
  const d = digits.replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("07")) return `${d.slice(0, 5)} ${d.slice(5)}`;
  return d;
}

function lastWords(digits, n = 4) {
  return [...digits.slice(-n)].map((ch) => D2WORD[Number(ch)] ?? ch).join(", ");
}

function letterKey(match) {
  return String(match).replace(/[^A-Za-z]/g, "").toUpperCase();
}

function lastLettersSpoken(key, n = 4) {
  return key.slice(-n).split("").join(", ");
}

function formatPhone(digits) {
  return prettyPhone(digits);
}

function samePhone(a, b) {
  if (!a || !b) return false;
  return a.replace(/^0+/, "").slice(-10) === b.replace(/^0+/, "").slice(-10);
}

function fixScript(script) {
  const turns = script.turns || [];
  const notes = [];

  // ── phones / long numbers ──────────────────────────────────────────────
  const hits = [];
  for (let i = 0; i < turns.length; i++) {
    if (turns[i].speaker === "Narrator") continue;
    const info = extractDigits(turns[i].text);
    if (info.digits.length < 8) continue;
    hits.push({ i, ...info, speaker: turns[i].speaker });
  }

  const groups = [];
  const used = new Set();
  for (let a = 0; a < hits.length; a++) {
    if (used.has(a)) continue;
    const g = [hits[a]];
    used.add(a);
    for (let b = a + 1; b < hits.length; b++) {
      if (used.has(b)) continue;
      if (hits[b].i - g[g.length - 1].i > 3) continue;
      if (!samePhone(hits[a].digits, hits[b].digits)) continue;
      g.push(hits[b]);
      used.add(b);
    }
    if (g.length >= 2) groups.push(g);
  }

  for (const g of groups) {
    const first = g[0];
    const digits = first.digits;
    const last4 = lastWords(digits, 4);
    const compact = formatPhone(first.compact || digits);
    // Keep the first full dictation. Ensure compact form appears once there if missing.
    const firstText = String(turns[first.i].text || "");
    if (!/\d{5,}/.test(firstText.replace(/\s/g, "")) && compact) {
      turns[first.i].text = firstText.replace(/\s*$/, "") + ` That's ${compact}.`;
      notes.push(`t${first.i}: kept full dictation + one compact ${compact}`);
    }
    if (g[1]) {
      const asker = turns[g[1].i];
      asker.text = "Sorry — could I just take the last four digits again?";
      notes.push(`t${g[1].i}: full read-back → last-four ask`);
    }
    if (g[2]) {
      const conf = turns[g[2].i];
      conf.text = `Yes, ${last4} — that's right.`;
      conf.gapAfterMs = 500;
      notes.push(`t${g[2].i}: third full echo → last four only`);
    }
    for (let k = 3; k < g.length; k++) {
      turns[g[k].i].text = "Got it, thank you.";
      notes.push(`t${g[k].i}: extra echo dropped`);
    }
  }

  // ── postcodes said 3+ times ────────────────────────────────────────────
  const pcs = [];
  for (let i = 0; i < turns.length; i++) {
    if (turns[i].speaker === "Narrator") continue;
    for (const m of String(turns[i].text || "").matchAll(new RegExp(PC_RE.source, "gi"))) {
      pcs.push({
        i,
        speaker: turns[i].speaker,
        raw: m[0],
        key: m[0].replace(/\s+/g, "").toUpperCase(),
      });
    }
  }
  const pcBy = new Map();
  for (const p of pcs) {
    if (!pcBy.has(p.key)) pcBy.set(p.key, []);
    pcBy.get(p.key).push(p);
  }
  for (const [key, list] of pcBy) {
    if (list.length < 3) continue;
    const inward = key.slice(-3);
    const second = list[1];
    const third = list[2];
    turns[second.i].text = String(turns[second.i].text || "").replace(
      new RegExp(list[1].raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
      inward,
    );
    if (turns[second.i].text === list[1].raw || !turns[second.i].text.includes(inward)) {
      turns[second.i].text = `Sorry — the second half of the postcode, is that ${inward}?`;
    } else if (!/\?/.test(turns[second.i].text)) {
      turns[second.i].text = `The second half — ${inward}?`;
    }
    turns[second.i].gapAfterMs = Math.max(turns[second.i].gapAfterMs || 0, 500);
    turns[third.i].text = `Yes, ${inward}.`;
    notes.push(`t${second.i}+t${third.i}: postcode ${key} → inward ${inward} check`);
    for (const extra of list.slice(3)) {
      turns[extra.i].text = String(turns[extra.i].text || "").replace(
        new RegExp(extra.raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
        inward,
      );
    }
  }

  // ── full letter re-spell by a second speaker ───────────────────────────
  const spells = [];
  for (let i = 0; i < turns.length; i++) {
    if (turns[i].speaker === "Narrator") continue;
    for (const m of String(turns[i].text || "").matchAll(new RegExp(LETTER_RE.source, "g"))) {
      const key = letterKey(m[0]);
      if (key.length >= 4) spells.push({ i, speaker: turns[i].speaker, key, raw: m[0] });
    }
  }
  for (let a = 0; a < spells.length; a++) {
    for (let b = a + 1; b < spells.length; b++) {
      if (spells[b].i - spells[a].i > 3) continue;
      if (spells[a].speaker === spells[b].speaker) continue;
      const prev = spells[a].key;
      const mine = spells[b].key;
      if (prev === mine || (mine.length >= 6 && (prev.includes(mine) || mine.includes(prev)))) {
        const last = lastLettersSpoken(prev, Math.min(4, prev.length));
        turns[spells[b].i].text = `Could I just check the last letters — ${last}?`;
        turns[spells[b].i].gapAfterMs = Math.max(turns[spells[b].i].gapAfterMs || 0, 400);
        notes.push(`t${spells[b].i}: full letter re-spell ${mine} → last letters ${last}`);
      }
    }
  }

  return notes;
}

const only = process.argv.slice(2).find((a) => !a.startsWith("-"));
const files = only
  ? [`${only.replace(/\.json$/, "")}.json`]
  : readdirSync(SCRIPTS).filter((f) => f.endsWith(".json") && !f.startsWith("polly-"));

let changed = 0;
let failed = 0;
for (const f of files) {
  const path = join(SCRIPTS, f);
  let script;
  try {
    script = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    continue;
  }
  const notes = fixScript(script);
  if (!notes.length) continue;
  writeFileSync(path, JSON.stringify(script, null, 2) + "\n");
  try {
    execFileSync("node", [join(HERE, "validate.mjs"), path], {
      cwd: ROOT,
      stdio: "pipe",
      encoding: "utf8",
    });
    console.log(`✓ ${f.replace(/\.json$/, "")}`);
    for (const n of notes) console.log(`    ${n}`);
    changed += 1;
  } catch (e) {
    const out = `${e.stdout || ""}${e.stderr || ""}`;
    const errors = out
      .split("\n")
      .filter((l) => l.includes("ERROR:"))
      .slice(0, 6);
    console.log(`✗ ${f.replace(/\.json$/, "")} — validate after fix:`);
    for (const er of errors) console.log(`    ${er}`);
    failed += 1;
  }
}

console.log(`\nFixed ${changed} script(s)${failed ? `, ${failed} still fail validate` : ""}`);
if (failed) process.exit(1);
