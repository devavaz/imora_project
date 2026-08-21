import { hasAnswerBlank } from "./blank-resolve";

export function stripEmbeddedOptionList(
  ctx: string,
  choices?: { label: string; text: string }[],
): string {
  if (!choices || choices.length < 2) return ctx;
  const optionLine = /^\s*[A-Za-z]{1,4}\s*[—–:.)-]\s*\S/;
  const lines = ctx.replace(/\r\n/g, "\n").split("\n");
  // The list sits at the top of the chart, sometimes under its title.
  const start = lines.findIndex((l) => /^\s*options?\s*:?\s*$/i.test(l));
  if (start === -1 || start > 3) return ctx;
  let end = start + 1;
  while (end < lines.length && (optionLine.test(lines[end]) || !lines[end].trim())) {
    end++;
  }
  // Only strip when we actually consumed a run of option lines.
  if (end - start < 3) return ctx;
  return [...lines.slice(0, start), ...lines.slice(end)].join("\n").trim();
}

type BranchNode = { key?: string; body: string };

/**
 * Column text is hard-wrapped to fit the printed page, so re-flow it into one
 * paragraph; a leading "Theory 1:" style label stays as the branch heading.
 */
function toBranch(lines: string[]): BranchNode {
  const [first, ...rest] = lines;
  if (/[:：]$/.test(first) && rest.length > 0) {
    return { key: first.replace(/[:：]$/, ""), body: rest.join(" ") };
  }
  return { body: lines.join(" ") };
}

/**
 * Charts that fork into two parallel branches encode the split as a "↙   ↘"
 * line followed by whitespace-aligned columns. Read as plain lines the two
 * columns interleave into nonsense, so pull them apart into real branches.
 */
export function parseForkChart(
  ctx: string,
): {
  title?: string;
  head: string[];
  branches: [BranchNode, BranchNode];
} | null {
  const raw = ctx.replace(/\r\n/g, "\n");
  const lines = raw.split("\n");
  const forkIdx = lines.findIndex((l) => l.includes("↙") && l.includes("↘"));
  if (forkIdx === -1) return null;

  let title: string | undefined;
  let headSource = lines.slice(0, forkIdx);
  const blankSepIdx = raw.indexOf("\n\n");
  if (blankSepIdx > 0) {
    const candidate = raw.slice(0, blankSepIdx).trim();
    if (!candidate.includes("\n") && !hasAnswerBlank(candidate) && candidate.length <= 80) {
      title = candidate;
      headSource = headSource.slice(headSource.indexOf(lines[0]) + 1);
    }
  }
  const head = headSource
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^(?:↓|▼|⬇)$/.test(l));

  const tail = lines.slice(forkIdx + 1).filter((l) => l.trim().length > 0);
  if (head.length === 0 || tail.length === 0) return null;

  const left: string[] = [];
  const right: string[] = [];
  let boundary = -1;
  for (const line of tail) {
    const split = line.match(/^(\s*)(\S.*?)\s{2,}(\S.*)$/);
    if (split) {
      if (boundary < 0) boundary = split[1].length + split[2].length;
      left.push(split[2].trim());
      right.push(split[3].trim());
    } else {
      const indent = line.match(/^(\s*)/)?.[1].length ?? 0;
      (boundary >= 0 && indent >= boundary ? right : left).push(line.trim());
    }
  }
  if (left.length === 0 || right.length === 0) return null;
  return { title, head, branches: [toBranch(left), toBranch(right)] };
}

/**
 * Split a flow-chart context into ordered step texts. `arrowLabels[i]` is the
 * annotation printed on the arrow *entering* step i (Cambridge charts label
 * transitions: "↓ combine under vacuum").
 */
export function parseFlowChartSteps(ctx: string): {
  title?: string;
  steps: string[];
  arrowLabels?: (string | undefined)[];
} {
  const raw = ctx.replace(/\r\n/g, "\n").trim();
  if (!raw) return { steps: [] };

  // Pre-extract a title separated from the body by a blank line (\n\n).
  // This handles contexts like "My Title\n\nStep A\n↓\nStep B" where filtering
  // empty lines would otherwise merge the title into the first step.
  let body = raw;
  let blankSepTitle: string | undefined;
  const blankSepIdx = raw.indexOf("\n\n");
  if (blankSepIdx !== -1) {
    const candidate = raw.slice(0, blankSepIdx).trim();
    const candidateHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(candidate);
    if (!candidate.includes("\n") && !candidateHasBlank && candidate.length <= 80) {
      blankSepTitle = candidate;
      body = raw.slice(blankSepIdx).trim();
    }
  }

  // 1) Bracketed-node syntax (legacy Cambridge extracts)
  const nodeRe = /^\s*\[([\s\S]+?)\]\s*$/;
  const bracketed = body
    .split("\n")
    .map((line) => {
      const m = line.match(nodeRe);
      return m ? m[1].trim() : null;
    })
    .filter((n): n is string => n !== null && n.length > 0);
  if (bracketed.length >= 2) return { title: blankSepTitle, steps: bracketed };

  // 2) Normalise vertical arrow lines into a splitter token, then split
  // Standalone arrow lines, or an arrow used inline as "step ▼ step" — some
  // extracts flatten the whole chart onto one line, and treating ▼/⬇ as
  // ordinary text there collapsed the chart into a single giant step card.
  const hasVerticalArrow =
    /(?:^|\n)\s*(?:↓|▼|⬇|v)\s*(?:\n|$)/i.test(body) || /[↓▼⬇]/.test(body);
  if (hasVerticalArrow) {
    const normalised = body
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => {
        if (/^(?:↓|▼|⬇|v)$/i.test(l)) return "§§§";
        // "↓ combine under vacuum" — an annotated transition, not a step.
        const labelled = l.match(/^(?:↓|▼|⬇)\s+(\S.*)$/);
        return labelled ? `§§§⟪${labelled[1]}⟫` : l;
      })
      .join("\n");
    // Also allow inline "text ↓ text"
    const rawChunks = normalised
      .split(/\s*§§§\s*|\s*[↓▼⬇]\s*/)
      // Keep intra-step newlines (collapse only surrounding spaces) so a
      // process "main key" line — e.g. "Decide on sample:" above its detail —
      // stays separable from its body when we render the step card.
      .map((c) => c.replace(/[^\S\n]*\n[^\S\n]*/g, "\n").trim());

    const chunks: string[] = [];
    const labels: (string | undefined)[] = [];
    for (const chunk of rawChunks) {
      const m = chunk.match(/^⟪(.+?)⟫\s*/);
      const text = m ? chunk.slice(m[0].length).trim() : chunk;
      if (!text) continue;
      chunks.push(text);
      labels.push(m?.[1]);
    }
    const anyLabel = labels.some(Boolean);

    if (chunks.length >= 2) {
      if (blankSepTitle) {
        return {
          title: blankSepTitle,
          steps: chunks,
          arrowLabels: anyLabel ? labels : undefined,
        };
      }
      // First chunk is a title when it has no blank and is short
      const firstHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(chunks[0]);
      if (!firstHasBlank && chunks[0].length <= 48 && chunks.length >= 3) {
        return {
          title: chunks[0],
          steps: chunks.slice(1),
          arrowLabels: anyLabel ? labels.slice(1) : undefined,
        };
      }
      return { steps: chunks, arrowLabels: anyLabel ? labels : undefined };
    }
  }

  // 3) Multi-line skeleton without explicit arrows — each non-empty line is a step
  const lines = body
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^(?:↓|▼|⬇|->|→|⇒)$/i.test(l));

  if (lines.length >= 2) {
    if (blankSepTitle) return { title: blankSepTitle, steps: lines };
    const firstHasBlank = /(?:_{3,}|\.{3,}|…+|\d+\s*_{2,})/.test(lines[0]);
    if (!firstHasBlank && lines[0].length <= 48) {
      return { title: lines[0], steps: lines.slice(1) };
    }
    return { steps: lines };
  }

  // 4) Single-line horizontal chain
  if (/→|->|⇒/.test(body)) {
    const parts = body
      .split(/\s*(?:→|->|⇒)\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) return { title: blankSepTitle, steps: parts };
  }

  return { steps: body ? [body] : [] };
}

/**
 * Split a flow-chart step into its bold "main key" (the process label that
 * names what happens at this stage — e.g. "Decide on sample:") and the detail
 * body that carries the answer blank. Returns `{ body }` with no key when the
 * step is a plain instruction with no separable label.
 */
export function splitMainKey(raw: string): { key?: string; body: string } {
  const stepText = raw.replace(/<br\s*\/?>/gi, "\n");
  const nlIdx = stepText.search(/\n/);
  if (nlIdx !== -1) {
    const head = stepText.slice(0, nlIdx).trim();
    const rest = stepText.slice(nlIdx + 1).trim();
    // The heading line is a key only when it holds no blank itself (the answer
    // lives in the detail below) and there is a detail body to head.
    if (head && rest && !hasAnswerBlank(head)) {
      return { key: head.replace(/[:：]\s*$/, ""), body: rest };
    }
  }
  // Single line "Label: detail" — split only when the label is short, blank-free
  // and real detail follows (guards against times like "9:00" and blank labels).
  const m = stepText.match(/^([^:：\n]{2,40})[:：]\s+(\S[\s\S]*)$/);
  if (m && !hasAnswerBlank(m[1]) && m[2].trim().length > 0) {
    return { key: m[1].trim(), body: m[2].trim() };
  }
  // No separable key — hand back the original so <br> line breaks still render.
  return { body: raw };
}
