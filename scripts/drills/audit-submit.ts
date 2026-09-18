/**
 * Could a flawless candidate score full marks on every published drill?
 *
 *   npx tsx scripts/drills/audit-submit.ts             # every live drill
 *   npx tsx scripts/drills/audit-submit.ts --json      # for a dashboard
 *   npx tsx scripts/drills/audit-submit.ts --limit=50  # a slice, while iterating
 *
 * `drills:audit` runs the authoring validator: is this drill well made. This
 * asks the other question, the one a learner asks — when I press Submit, does
 * what I typed reach the marker, and does the key it is marked against agree?
 *
 * It answers by *being* the submit path rather than describing it. The answers
 * a perfect candidate would give are built from each drill's own key, put
 * through `JSON` (as the browser does), through `normalizeAnswers` (which is
 * where the route drops anything it will not mark) and through `scoreGroup`
 * (the marker itself). Anything short of full marks is a mark no learner can
 * earn either. That is the whole reason this file is TypeScript under tsx and
 * not another .mjs: a checker that reimplements the marking rules drifts from
 * them, and the drift is invisible until somebody loses a mark they answered
 * correctly.
 *
 * Four faults it is looking for, each of which renders or marks silently:
 *
 *   - a question numbered outside 1–40, which `normalizeAnswers` discards, so
 *     the answer never reaches the marker at all;
 *   - a question in the group's range with no key, which is a mark nobody can
 *     score, counted in the denominator all the same;
 *   - a range and an item list that disagree, so a field is never rendered (or
 *     is rendered and never marked);
 *   - a key naming an option the drill does not offer — the right answer is
 *     not on screen to be chosen.
 */
import { normalizeAnswers } from "../../src/lib/exam-score";
import { expandKey, scoreGroup } from "../../src/lib/scoring";
import type { AnswerValue } from "../../src/lib/drills-wire";
import { neonReadingDrills, listeningDrills } from "../lib/drill-corpus.mjs";

interface CorpusDrill {
  id: string;
  skill: string;
  group: {
    type: string;
    range: [number, number];
    items?: { number: number; options?: { label?: string }[] }[];
    choices?: { label?: string }[];
  };
  answers: Record<string, AnswerValue>;
}

interface Finding {
  id: string;
  skill: string;
  type: string;
  code: string;
  detail: string;
}

/** Types answered by choosing a label the drill prints, not by typing. */
const LABEL_TYPES = new Set([
  "multiple_choice",
  "multiple_choice_multi",
  "matching_headings",
  "matching_features",
  "matching_information",
  "matching_sentence_endings",
  "matching_paragraph_information",
  "matching",
  "classification",
]);
/** Label types whose options are a fixed verdict set rather than a printed pool. */
const VERDICT_TYPES = new Set(["true_false_not_given", "yes_no_not_given"]);

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const asJson = process.argv.includes("--json");
const limit = Number(arg("limit") ?? 0) || 0;

/** Every label this drill actually renders as a choice, or null if it prints none. */
function optionPool(group: CorpusDrill["group"]): string[] | null {
  const fromChoices = (group.choices ?? [])
    .map((c) => String(c.label ?? "").trim())
    .filter(Boolean);
  if (fromChoices.length) return fromChoices;
  const perItem = new Set<string>();
  for (const item of group.items ?? []) {
    for (const option of item.options ?? []) {
      const label = String(option.label ?? "").trim();
      if (label) perItem.add(label);
    }
  }
  return perItem.size ? [...perItem] : null;
}

function keysOf(drill: CorpusDrill): Record<number, AnswerValue> {
  const map: Record<number, AnswerValue> = {};
  for (const [k, v] of Object.entries(drill.answers ?? {})) {
    const n = Number(k);
    if (Number.isInteger(n)) map[n] = v;
  }
  return map;
}

function audit(drill: CorpusDrill, out: Finding[]): void {
  const group = drill.group;
  const flag = (code: string, detail: string) =>
    out.push({ id: drill.id, skill: drill.skill, type: group?.type ?? "?", code, detail });

  const range = group?.range;
  if (!Array.isArray(range) || !Number.isInteger(range[0]) || !Number.isInteger(range[1])) {
    flag("range-shape", JSON.stringify(range));
    return;
  }
  const [start, end] = range;
  if (end < start) {
    flag("range-inverted", `${start}..${end}`);
    return;
  }
  const total = end - start + 1;
  const keys = keysOf(drill);
  const multi = group.type === "multiple_choice_multi";

  // 1. Inside the window the wire keeps.
  if (start < 1 || end > 40) {
    flag("range-outside-wire", `${start}..${end} — normalizeAnswers drops q<1 and q>40`);
  }

  // 2. A field per question, and no field that is never marked.
  if (!multi) {
    const numbers = (group.items ?? []).map((i) => i.number);
    const missing: number[] = [];
    for (let n = start; n <= end; n += 1) if (!numbers.includes(n)) missing.push(n);
    if (missing.length) flag("items-missing", `no item for q${missing.join(",")}`);
    const stray = numbers.filter((n) => n < start || n > end);
    if (stray.length) flag("items-outside-range", `q${stray.join(",")} is never marked`);
  }

  // 3. A key per question.
  const unkeyed: number[] = [];
  if (multi) {
    if (keys[start] === undefined) unkeyed.push(start);
  } else {
    for (let n = start; n <= end; n += 1) if (keys[n] === undefined) unkeyed.push(n);
  }
  if (unkeyed.length) flag("key-missing", `q${unkeyed.join(",")} has no answer key`);

  // 4. The right answer is on screen.
  if (LABEL_TYPES.has(group.type) && !VERDICT_TYPES.has(group.type)) {
    const pool = optionPool(group);
    if (!pool) {
      flag("no-option-pool", `${group.type} renders no options`);
    } else {
      const offered = new Set(pool.map((l) => l.toUpperCase()));
      const unreachable: string[] = [];
      for (let n = start; n <= end; n += 1) {
        const key = keys[n];
        for (const v of Array.isArray(key) ? key : key === undefined ? [] : [key]) {
          const label = String(v).trim().toUpperCase();
          if (label && !offered.has(label)) unreachable.push(`q${n}=${v}`);
        }
      }
      if (unreachable.length) {
        flag("key-not-in-options", `${unreachable.join(", ")} | offered ${pool.join("/")}`);
      }
    }
  }

  // 5. The submission itself.
  const wire: Record<string, AnswerValue> = {};
  if (multi) {
    const key = keys[start];
    const picks = (Array.isArray(key) ? key : key === undefined ? [] : [key]).map(String);
    // Mirrored across the range, exactly as the renderer stores it.
    for (let n = start; n <= end; n += 1) wire[String(n)] = picks;
  } else {
    for (let n = start; n <= end; n += 1) {
      const key = keys[n];
      if (key === undefined) continue;
      const first = Array.isArray(key) ? key[0] : key;
      // One accepted spelling of the key — what a candidate who knows the
      // answer would actually type.
      wire[String(n)] = expandKey(String(first))[0] ?? String(first);
    }
  }
  const sent = normalizeAnswers(JSON.parse(JSON.stringify(wire)));
  const correct = sent ? scoreGroup(group as never, sent, keys) : 0;
  if (correct !== total) {
    flag("perfect-run-short", `a flawless candidate scores ${correct}/${total}`);
  }

  // 6. Every spelling the key says it accepts is in fact accepted. Catches a
  //    key whose notation expands past the variant cap.
  if (!LABEL_TYPES.has(group.type) && !VERDICT_TYPES.has(group.type)) {
    for (let n = start; n <= end; n += 1) {
      const key = keys[n];
      for (const raw of Array.isArray(key) ? key : key === undefined ? [] : [key]) {
        if (typeof raw !== "string") continue;
        for (const spelling of expandKey(raw)) {
          const one = normalizeAnswers({ [String(n)]: spelling });
          const single = { type: group.type, range: [n, n], items: [{ number: n }] };
          if (!one || scoreGroup(single as never, one, keys) !== 1) {
            flag("variant-rejected", `q${n}: key "${raw}" offers "${spelling}", marking refuses it`);
            break;
          }
        }
      }
    }
  }
}

async function main() {
  const reading = (await neonReadingDrills()) as CorpusDrill[];
  const listening = listeningDrills() as CorpusDrill[];
  const all = [...reading, ...listening];
  const scope = limit ? all.slice(0, limit) : all;

  const findings: Finding[] = [];
  for (const drill of scope) audit(drill, findings);

  if (asJson) {
    console.log(JSON.stringify({ audited: scope.length, findings }, null, 2));
    process.exit(findings.length ? 1 : 0);
  }

  console.log(
    `simulated a perfect submission of ${scope.length} drill(s) — ` +
      `${reading.length} reading, ${listening.length} listening\n`,
  );
  // Grouped by fault, not by drill: forty drills failing one rule is one fix.
  const byCode = new Map<string, Finding[]>();
  for (const f of findings) byCode.set(f.code, [...(byCode.get(f.code) ?? []), f]);
  for (const [code, list] of [...byCode].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`${code} — ${list.length}`);
    for (const f of list.slice(0, 10)) console.log(`   ${f.id} [${f.type}] ${f.detail}`);
    if (list.length > 10) console.log(`   … ${list.length - 10} more`);
    console.log();
  }
  console.log(findings.length === 0 ? "clean" : `${findings.length} finding(s)`);
  process.exit(findings.length ? 1 : 0);
}

void main();
