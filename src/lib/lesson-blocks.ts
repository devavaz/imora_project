/**
 * MDX → typed blocks. **One parser, three readers.**
 *
 * The website renders lesson bodies through `next-mdx-remote`. Neither of the
 * other two apps can: React Native has no MDX runtime, and the Telegram Mini
 * App is not going to ship one to a phone over a chat connection. So the same
 * vocabulary is resolved to a small typed union that anything can draw.
 *
 * It began as a private function inside `imoramobile/scripts/gen-courses.mjs`,
 * where it ran at build time to bake the phone's catalogue. It is here now
 * because a second app needed the same answer, and this repo's rule for that
 * is not negotiable: **truth two apps depend on gets one declaration.** The
 * phone's generator should import this rather than keep its copy — until it
 * does, the two are a `git diff` apart and this comment is the warning.
 *
 * Zero imports, by design, so `@shared` can mirror it into React Native.
 *
 * Every construct handled below was found by surveying all 323 authored
 * bodies rather than by reading the component source: the content uses a
 * smaller set than the components allow, and two of them are not what the
 * signature suggests — `<Flow>` takes a pipe-joined *string*, not an array,
 * and half of all `<Callout>`s carry no `type` (the web defaults to "tip").
 */

export type CalloutVariant = "tip" | "note" | "warning" | "example";

export type Block =
  | { type: "h"; text: string }
  | { type: "p"; text: string }
  | { type: "callout"; variant: CalloutVariant; title?: string; text: string }
  | { type: "flow"; steps: string[] }
  | { type: "steps"; items: string[] }
  | { type: "compare"; good: string; bad: string }
  | { type: "band"; band: number }
  | { type: "list"; ordered?: boolean; items: string[] }
  | { type: "table"; header?: string[]; rows: string[][] }
  | { type: "quote"; text: string }
  | { type: "figure"; caption: string; src?: string };

/** Inline text: key terms become `[[…]]`, everything else flattens. */
function inline(raw: string): string {
  return raw
    .replace(/<KeyTerm>([\s\S]*?)<\/KeyTerm>/g, (_, x) => `[[${x.trim()}]]`)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    // A `<BandScale>` mid-sentence is a *reference* to a band, not a scale to
    // draw: "failing to reach a <BandScale band='7.5' /> in Listening". Nine
    // of them read that way, and dropping the tag with the rule below would
    // punch a hole in the sentence rather than lose an illustration.
    .replace(/<BandScale\b[^>]*band="([^"]*)"[^>]*\/?>/g, (_, b) => `Band ${b}`)
    // Any component that survived is one this renderer has no counterpart for;
    // dropping the tag keeps its text rather than printing markup at a reader.
    .replace(/<\/?[A-Za-z][^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const attr = (tag: string, name: string): string | undefined =>
  tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];

/** Collect lines until `end` matches, returning [joined, nextIndex]. */
function until(lines: string[], i: number, end: RegExp): [string, number] {
  const buf: string[] = [];
  for (let j = i; j < lines.length; j++) {
    buf.push(lines[j]!);
    if (end.test(lines[j]!)) return [buf.join('\n'), j + 1];
  }
  return [buf.join('\n'), lines.length];
}

const BLOCK_START =
  /^\s*(<(Callout|Steps|Compare|Flow|BandScale|Figure)\b|#{1,6}\s|>\s|[-*]\s+|\d+\.\s+|\|)/;

const VARIANTS: readonly CalloutVariant[] = ['tip', 'note', 'warning', 'example'];

function asVariant(raw: string | undefined): CalloutVariant {
  return VARIANTS.includes(raw as CalloutVariant) ? (raw as CalloutVariant) : 'tip';
}

export function parseLessonBody(mdx: string): Block[] {
  // Strip YAML frontmatter if the seeder left any on the body.
  const src = mdx.replace(/^---\n[\s\S]*?\n---\n/, '');
  const lines = src.split('\n');
  const out: Block[] = [];
  let i = 0;

  const push = (b: Block | null) => {
    if (b) out.push(b);
  };

  while (i < lines.length) {
    const line = lines[i]!;

    if (!line.trim()) {
      i++;
      continue;
    }

    // ── container components ────────────────────────────────────────────
    if (/^\s*<Callout\b/.test(line)) {
      const [chunk, next] = until(lines, i, /<\/Callout>/);
      i = next;
      const open = chunk.match(/<Callout\b[^>]*>/)?.[0] ?? '';
      const text = inline(chunk.replace(/<Callout\b[^>]*>/, '').replace(/<\/Callout>/, ''));
      // Half of all authored callouts carry no `type` at all — the website's
      // component defaults it, so this must too, or a third of the tips in
      // the catalogue would render as an unknown variant.
      const variant = asVariant(attr(open, 'type'));
      const title = attr(open, 'title');
      if (text) {
        push({
          type: 'callout',
          variant,
          ...(title ? { title } : null),
          text,
        });
      }
      continue;
    }

    if (/^\s*<Steps>/.test(line)) {
      const [chunk, next] = until(lines, i, /<\/Steps>/);
      i = next;
      const items = [...chunk.matchAll(/<Step>([\s\S]*?)<\/Step>/g)]
        .map((m) => inline(m[1] ?? ''))
        .filter(Boolean);
      if (items.length) push({ type: 'steps', items });
      continue;
    }

    if (/^\s*<Compare>/.test(line)) {
      const [chunk, next] = until(lines, i, /<\/Compare>/);
      i = next;
      const good = inline(chunk.match(/<Do>([\s\S]*?)<\/Do>/)?.[1] ?? '');
      const bad = inline(chunk.match(/<Dont>([\s\S]*?)<\/Dont>/)?.[1] ?? '');
      if (good || bad) push({ type: 'compare', good, bad });
      continue;
    }

    // ── self-closing components ─────────────────────────────────────────
    if (/^\s*<Flow\b/.test(line)) {
      // `steps="a|b|c"` — a delimited string, not the array the prop name
      // implies. Splitting on the pipe is the whole contract.
      const steps = (attr(line, 'steps') || '')
        .split('|')
        .map((s) => inline(s))
        .filter(Boolean);
      i++;
      if (steps.length) push({ type: 'flow', steps });
      continue;
    }

    if (/^\s*<BandScale\b/.test(line)) {
      const band = Number(attr(line, 'band'));
      i++;
      if (Number.isFinite(band)) push({ type: 'band', band });
      continue;
    }

    if (/^\s*<Figure\b/.test(line)) {
      const caption = inline(attr(line, 'caption') || attr(line, 'alt') || '');
      const src2 = attr(line, 'src') || '';
      i++;
      // Site-relative paths only resolve against the web origin.
      const url = src2.startsWith('/') ? `https://www.imora.uz${src2}` : src2;
      if (caption || url) push({ type: 'figure', caption, ...(url ? { src: url } : null) });
      continue;
    }

    // ── markdown ────────────────────────────────────────────────────────
    const heading = line.match(/^\s*(#{1,6})\s+(.*)$/);
    if (heading) {
      const text = inline(heading[2] ?? '');
      i++;
      if (text) push({ type: 'h', text });
      continue;
    }

    if (/^\s*>/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!)) {
        buf.push(lines[i]!.replace(/^\s*>\s?/, ''));
        i++;
      }
      const text = inline(buf.join(' '));
      if (text) push({ type: 'quote', text });
      continue;
    }

    if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i]!)) {
        rows.push(
          lines[i]!
            .trim()
            .replace(/^\||\|$/g, '')
            .split('|')
            .map((c) => inline(c))
        );
        i++;
      }
      // Row 2 is the alignment rule (`| :--- | :--- |`), not data.
      const isRule = (r: string[]) => r.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s/g, '')));
      const header = rows.length > 1 && isRule(rows[1]) ? rows[0] : null;
      const body = rows.filter((r, idx) => !(header && idx <= 1) && !isRule(r));
      if (body.length) push({ type: 'table', ...(header ? { header } : null), rows: body });
      continue;
    }

    const bullet = /^\s*[-*]\s+/;
    const ordered = /^\s*\d+\.\s+/;
    if (bullet.test(line) || ordered.test(line)) {
      const isOrdered = ordered.test(line);
      const marker = isOrdered ? ordered : bullet;
      const items: string[] = [];
      while (i < lines.length && marker.test(lines[i]!)) {
        let item = lines[i]!.replace(marker, '');
        i++;
        // A wrapped item continues on an indented, unmarked line.
        while (
          i < lines.length &&
          lines[i]!.trim() &&
          !marker.test(lines[i]!) &&
          !BLOCK_START.test(lines[i]!)
        ) {
          item += ' ' + lines[i]!.trim();
          i++;
        }
        const text = inline(item);
        if (text) items.push(text);
      }
      if (items.length) push({ type: 'list', ...(isOrdered ? { ordered: true } : null), items });
      continue;
    }

    // ── paragraph ───────────────────────────────────────────────────────
    const buf: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !BLOCK_START.test(lines[i]!)) {
      buf.push(lines[i]!);
      i++;
    }
    const text = inline(buf.join(' '));
    if (text) push({ type: 'p', text });
  }

  return out;
}
