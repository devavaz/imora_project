/**
 * Classify UI layout shapes for completion-type question contexts.
 *
 * Used by listening + reading drill validators so generated drills rotate
 * through the layouts the app already renders — students must not only ever
 * see one vertical flow-chart chain or one 3-column hire table.
 *
 * Keep in sync with:
 *   src/app/tests/(exam)/reading/reading-questions.tsx  (FlowChartBlock, tables)
 *   .grok/skills/gen-drill/SKILL.md
 *   .grok/skills/gen-reading-drill/SKILL.md
 *   scripts/tts/AGENT.md
 */

/** @typedef {{ id: string, label: string, when: string }} LayoutDef */

/** Flow-chart layouts the renderer supports (canonical ids). */
export const FLOW_CHART_LAYOUTS = /** @type {const} */ ([
  "vertical-linear",
  "vertical-staged",
  "horizontal",
  "branched",
  "sectioned",
  "word-bank",
]);

/** Table layouts the renderer supports. */
export const TABLE_LAYOUTS = /** @type {const} */ ([
  "options-3col",
  "schedule",
  "comparison-2col",
  "feature-matrix",
  "timeline",
  "scattered-blanks",
]);

/** Note / form layouts. */
export const NOTE_LAYOUTS = /** @type {const} */ ([
  "sectioned-form",
  "outline-notes",
  "mixed-fill",
  "two-block",
]);

/** Summary completion layouts. */
export const SUMMARY_LAYOUTS = /** @type {const} */ ([
  "sectioned-prose",
  "multi-para",
  "single-block",
  "word-bank",
]);

/**
 * @param {string} ctx
 * @param {{ choices?: unknown[] } | null | undefined} [group]
 * @returns {string} one of FLOW_CHART_LAYOUTS, or "unknown"
 */
export function classifyFlowChartLayout(ctx, group) {
  const text = String(ctx || "").replace(/\r\n/g, "\n").trim();
  if (!text) return "unknown";

  const hasWordBank = Array.isArray(group?.choices) && group.choices.length > 0;
  // Word-bank is a first-class exam variant — prefer it over geometry when present.
  if (hasWordBank) return "word-bank";

  const hasDown = /(?:^|\n)\s*(?:↓|▼|⬇)\s*(?:\n|$)/m.test(text) || text.includes("↓");
  const hasRight = /→|->|⇒/.test(text);

  // Branched: a content line contains `|` (renderer multi-branch path).
  // Ignore markdown-style tables that are pure header separators.
  const branchLines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.includes("|") && !/^[-|:\s]+$/.test(l) && !/^\|/.test(l));
  if (branchLines.length >= 1) return "branched";

  // Horizontal-only chain (no vertical arrows).
  if (hasRight && !hasDown) return "horizontal";

  // Sectioned: mid-chart ALL-CAPS phase headers (Cambridge tourism case study:
  // RESEARCH / WRITE-UP). Require true caps blocks — short Title Case phrases
  // are ordinary steps, not section markers.
  const bodyLines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  let sectionHeaders = 0;
  for (let i = 1; i < bodyLines.length; i++) {
    const l = bodyLines[i];
    if (/(?:↓|▼|⬇|→|->|⇒)/.test(l)) continue;
    if (/\d+_{2,}|_{3,}|\.{3,}|…/.test(l)) continue;
    if (l.endsWith(":")) continue; // staged keys handled below
    const isAllCaps =
      l.length >= 3 &&
      l.length <= 28 &&
      l === l.toUpperCase() &&
      /[A-Z]/.test(l) &&
      !/\d/.test(l);
    if (isAllCaps) sectionHeaders++;
  }
  if (sectionHeaders >= 2 && hasDown) return "sectioned";

  // Staged: Label: / Label\n detail keys on ≥ half of arrow-separated steps
  const steps = splitFlowSteps(text);
  if (steps.length >= 2) {
    let keyed = 0;
    for (const step of steps) {
      if (isStagedStep(step)) keyed++;
    }
    if (keyed >= 2 && keyed * 2 >= steps.length) return "vertical-staged";
  }

  if (hasDown || steps.length >= 2) return "vertical-linear";
  if (hasRight) return "horizontal";
  return "unknown";
}

/**
 * @param {string} ctx
 * @returns {string} one of TABLE_LAYOUTS, or "unknown"
 */
export function classifyTableLayout(ctx) {
  const text = String(ctx || "").replace(/\r\n/g, "\n").trim();
  if (!text || !text.includes("|")) return "unknown";

  const rows = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.includes("|") && !/^[-|:\s]+$/.test(l));
  if (rows.length < 2) return "unknown";

  const ncols = Math.max(...rows.map((r) => r.split("|").map((c) => c.trim()).filter(Boolean).length));
  const headerCells = rows[0].split("|").map((c) => c.trim().toLowerCase()).filter(Boolean);
  const headerJoined = headerCells.join(" ");

  // Timeline / chronology
  if (
    /\b(year|date|period|era|century|decade|week|month)\b/.test(headerJoined) ||
    headerCells.some((h) => /^(year|date|period|when)$/.test(h))
  ) {
    return "timeline";
  }

  // Schedule / timetable
  if (
    /\b(day|days|time|times|class|activity|age|session|slot)\b/.test(headerJoined) ||
    headerCells.some((h) => /^(day|days|time|class|activity)$/.test(h))
  ) {
    return "schedule";
  }

  // 2-column comparison (cause/effect, advantages/disadvantages, A vs B)
  if (ncols === 2) {
    if (
      /\b(cause|effect|advantage|disadvantage|pros?|cons?|before|after|problem|solution)\b/.test(
        headerJoined,
      )
    ) {
      return "comparison-2col";
    }
    return "comparison-2col";
  }

  // Feature matrix: Feature | EntityA | EntityB  (blank often under entity cols)
  if (ncols >= 3) {
    const h0 = headerCells[0] || "";
    if (/\b(feature|aspect|criterion|property|attribute|subject|topic|item)\b/.test(h0)) {
      // If col2/col3 look like named entities (not generic "details"), matrix
      const rest = headerCells.slice(1).join(" ");
      if (!/\b(detail|description|notes?|info|information|model|price|cost|rent)\b/.test(rest)) {
        return "feature-matrix";
      }
    }
    // Named entities as headers (Hemp | Marijuana, Spirit | Opportunity)
    if (
      headerCells.length >= 3 &&
      headerCells.slice(1).every((h) => h.length >= 2 && h[0] === h[0].toUpperCase()) &&
      !/\b(price|cost|rent|fee|model|type|name)\b/.test(headerJoined)
    ) {
      return "feature-matrix";
    }
  }

  // Scattered blanks: blanks appear in ≥2 different column indices
  const blankCols = new Set();
  for (const row of rows.slice(1)) {
    const cells = row.split("|").map((c) => c.trim());
    cells.forEach((c, i) => {
      if (/\d+_{2,}|_{3,}/.test(c)) blankCols.add(i);
    });
  }
  if (blankCols.size >= 2 && ncols >= 3) {
    // options-3col often scatters too — only call scattered when ≥3 cols hit OR first col has blanks
    if (blankCols.has(0) || blankCols.size >= 3) return "scattered-blanks";
  }

  // Default hire/options style 3–4 col
  if (ncols >= 3) return "options-3col";
  return "comparison-2col";
}

/**
 * @param {string} ctx
 * @returns {string} one of NOTE_LAYOUTS, or "unknown"
 */
export function classifyNoteLayout(ctx) {
  const text = String(ctx || "").replace(/\r\n/g, "\n").trim();
  if (!text) return "unknown";

  const lines = text.split("\n").map((l) => l.trim());
  const nonEmpty = lines.filter(Boolean);
  const bulletCount = nonEmpty.filter((l) => /^[•\-\*]/.test(l) || /•/.test(l)).length;
  const sectionHeaders = nonEmpty.filter((l) => {
    if (/\d+_{2,}|_{3,}/.test(l)) return false;
    if (/^[•\-\*]/.test(l)) return false;
    if (l.length > 40) return false;
    if (/[.!?]$/.test(l)) return false;
    return true;
  }).length;

  // Pre-filled fields (lines with content after : but no blank)
  const prefilled = nonEmpty.filter((l) => {
    if (/\d+_{2,}|_{3,}/.test(l)) return false;
    return /:\s+\S+/.test(l) && /^[•\-\*]/.test(l);
  }).length;

  // Mid-line blanks (blank not at end)
  const midLine = nonEmpty.filter((l) => /\d+_{2,}\s+\S+/.test(l)).length;

  if (bulletCount >= 3 && sectionHeaders >= 2) {
    if (prefilled >= 1 || midLine >= 1) return "sectioned-form";
    return "sectioned-form";
  }

  // Outline: numbered or lettered sections, fewer bullets
  const outlineMarkers = nonEmpty.filter((l) =>
    /^(?:[A-Z]\.|[IVX]+\.|Part\s+\d|Stage\s+\d|\d+\.)\s+/i.test(l),
  ).length;
  if (outlineMarkers >= 2 || (sectionHeaders >= 3 && bulletCount < 3)) {
    return "outline-notes";
  }

  if (prefilled + midLine >= 2) return "mixed-fill";

  // Two thematic blocks separated by blank line, few bullets
  const blocks = text.split(/\n\s*\n/).filter((b) => b.trim());
  if (blocks.length >= 2 && bulletCount <= 2) return "two-block";

  if (bulletCount >= 2) return "sectioned-form";
  return "outline-notes";
}

/**
 * @param {string} ctx
 * @param {{ choices?: unknown[] } | null | undefined} [group]
 * @returns {string} one of SUMMARY_LAYOUTS
 */
export function classifySummaryLayout(ctx, group) {
  const text = String(ctx || "").replace(/\r\n/g, "\n").trim();
  if (!text) return "unknown";
  if (Array.isArray(group?.choices) && group.choices.length > 0) return "word-bank";

  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);

  // Subheadings: short blank-free lines between prose (not the title)
  let subheads = 0;
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i];
    if (/\d+_{2,}|_{3,}/.test(l)) continue;
    if (l.length > 40 || /[.!?]$/.test(l)) continue;
    if (l.split(/\s+/).length <= 8) subheads++;
  }

  if (subheads >= 2 && blocks.length >= 3) return "sectioned-prose";
  if (blocks.length >= 2) return "multi-para";
  return "single-block";
}

/**
 * Classify a group by type.
 * @param {{ type?: string, context?: string, choices?: unknown[] }} group
 * @returns {{ kind: string, layout: string } | null}
 */
export function classifyGroupLayout(group) {
  if (!group || !group.type) return null;
  const t = group.type;
  const ctx = group.context || "";
  if (t === "flow_chart_completion") {
    return { kind: "flow_chart", layout: classifyFlowChartLayout(ctx, group) };
  }
  if (t === "table_completion") {
    return { kind: "table", layout: classifyTableLayout(ctx) };
  }
  if (t === "note_completion" || t === "form_completion") {
    return { kind: "note", layout: classifyNoteLayout(ctx) };
  }
  if (t === "summary_completion") {
    return { kind: "summary", layout: classifySummaryLayout(ctx, group) };
  }
  return null;
}

/**
 * Given peer layout counts for the same kind, decide if `layout` is overused.
 * Returns null if OK, or { level: 'error'|'warn', message }.
 *
 * Policy:
 *  - inventory < 3 of this kind → no check
 *  - piling onto the dominant shape when thinner/unused shapes exist:
 *      • NEW drills (opts.isNew === true) → ERROR (blocks validate → synth/seed)
 *      • already-published drills → WARN (does not break re-validation of inventory)
 *  - moderate skew → WARN
 *
 * @param {string} kind
 * @param {string} layout
 * @param {Record<string, number>} peerCounts counts of peer layouts (excluding self)
 * @param {string[]} allowedLayouts
 * @param {{ isNew?: boolean }} [opts]
 */
export function layoutVarietyVerdict(kind, layout, peerCounts, allowedLayouts, opts = {}) {
  if (!layout || layout === "unknown") {
    return {
      level: "warn",
      message: `${kind}: could not classify context layout — check separators (flow: ↓/→/|; table: |)`,
    };
  }

  const counts = { ...peerCounts };
  const totalPeers = Object.values(counts).reduce((a, b) => a + b, 0);
  if (totalPeers < 3) return null;

  const selfCount = counts[layout] || 0;
  const projected = selfCount + 1;
  const projectedTotal = totalPeers + 1;

  const mins = allowedLayouts.map((id) => counts[id] || 0);
  const minCount = Math.min(...mins);
  const underrep = allowedLayouts
    .filter((id) => (counts[id] || 0) === minCount)
    .filter((id) => id !== layout);

  const modeCount = Math.max(0, ...allowedLayouts.map((id) => counts[id] || 0));
  const isMode = selfCount === modeCount && modeCount > 0;
  const unused = allowedLayouts.filter((id) => (counts[id] || 0) === 0 && id !== layout);

  const inventoryHint = allowedLayouts
    .map((id) => `${id}:${counts[id] || 0}`)
    .join(" · ");

  // Dominant shape with clearly thinner alternatives available
  if (isMode && selfCount - minCount >= 3 && underrep.length > 0) {
    const prefer = (unused.length ? unused : underrep).slice(0, 4).join(", ");
    const message =
      `${kind} layout "${layout}" is overused (${selfCount} peers; inventory: ${inventoryHint}). ` +
      `Pick an underrepresented shape: ${prefer}. ` +
      `See scripts/lib/context-layout.mjs + gen-drill layout bank.`;
    // New drills must diversify; existing inventory only warns so re-validate still works
    return { level: opts.isNew ? "error" : "warn", message };
  }

  if (projected / projectedTotal >= 0.5 && projectedTotal >= 5 && underrep.length > 0) {
    return {
      level: "warn",
      message:
        `${kind} layout "${layout}" will be ~${Math.round((projected / projectedTotal) * 100)}% of inventory ` +
        `(${inventoryHint}). Prefer: ${underrep.slice(0, 3).join(", ")}.`,
    };
  }

  if (selfCount >= 2 && unused.length > 0) {
    return {
      level: "warn",
      message:
        `${kind}: layout "${layout}" already has ${selfCount} peers; unused shapes available: ${unused.join(", ")}.`,
    };
  }

  return null;
}

/**
 * Load peer layout counts from a directory of JSON drills.
 *
 * @param {object} opts
 * @param {string} opts.dir
 * @param {string} [opts.selfPath] absolute path to skip
 * @param {string} opts.kind  'flow_chart' | 'table' | 'note'
 * @param {(obj: any) => any | any[] | null} opts.extractGroups  return group or groups
 */
export function loadPeerLayoutCounts({ dir, selfPath, kind, extractGroups, readFileSync, readdirSync, join, resolve }) {
  let files = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".json"));
  } catch {
    return {};
  }

  const groups = [];
  for (const f of files) {
    const fp = join(dir, f);
    if (selfPath && resolve(fp) === resolve(selfPath)) continue;
    let j;
    try {
      j = JSON.parse(readFileSync(fp, "utf8"));
    } catch {
      continue;
    }
    const raw = extractGroups(j);
    if (!raw) continue;
    groups.push(...(Array.isArray(raw) ? raw : [raw]));
  }
  return countPeerLayouts(groups, kind);
}

/**
 * The same tally over groups already in memory — what the reading tools use,
 * since the reading corpus is rows in Neon rather than files in a directory.
 * @param {Iterable<object>} groups
 * @param {string} kind
 * @returns {Record<string, number>}
 */
export function countPeerLayouts(groups, kind) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const g of groups) {
    const c = classifyGroupLayout(g);
    if (!c || c.kind !== kind) continue;
    if (!c.layout || c.layout === "unknown") continue;
    counts[c.layout] = (counts[c.layout] || 0) + 1;
  }
  return counts;
}

// ── internals ──────────────────────────────────────────────────────────────

function splitFlowSteps(text) {
  const raw = text.replace(/\r\n/g, "\n").trim();
  let body = raw;
  const blankSepIdx = raw.indexOf("\n\n");
  if (blankSepIdx !== -1) {
    const candidate = raw.slice(0, blankSepIdx).trim();
    if (!candidate.includes("\n") && !/\d+_{2,}|_{3,}/.test(candidate) && candidate.length <= 80) {
      body = raw.slice(blankSepIdx).trim();
    }
  }

  if (/(?:^|\n)\s*(?:↓|▼|⬇)\s*(?:\n|$)/m.test(body) || body.includes("↓")) {
    const normalised = body
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => (/^(?:↓|▼|⬇|v)$/i.test(l) ? "§§§" : l))
      .join("\n");
    return normalised
      .split(/\s*§§§\s*|\s*↓\s*/)
      .map((c) => c.trim())
      .filter(Boolean)
      .filter((c, i, arr) => {
        // drop title-like first chunk
        if (i === 0 && arr.length >= 3 && !/\d+_{2,}|_{3,}/.test(c) && c.length <= 48 && !c.includes("\n")) {
          return false;
        }
        return true;
      });
  }

  if (/→|->|⇒/.test(body)) {
    return body
      .split(/\s*(?:→|->|⇒)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  return body
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^(?:↓|▼|⬇|->|→|⇒)$/i.test(l));
}

function isStagedStep(step) {
  const s = String(step).replace(/<br\s*\/?>/gi, "\n");
  const nl = s.search(/\n/);
  if (nl !== -1) {
    const head = s.slice(0, nl).trim();
    const rest = s.slice(nl + 1).trim();
    if (head && rest && !/\d+_{2,}|_{3,}/.test(head)) return true;
  }
  const m = s.match(/^([^:：\n]{2,40})[:：]\s+(\S[\s\S]*)$/);
  if (m && !/\d+_{2,}|_{3,}/.test(m[1]) && m[2].trim()) return true;
  return false;
}
