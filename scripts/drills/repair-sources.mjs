/**
 * Stop reading drills claiming sources they were not taken from.
 *
 *   node scripts/drills/repair-sources.mjs            # dry run (default)
 *   node scripts/drills/repair-sources.mjs --write
 *
 * 754 of 1,038 reading drills carried a source of the form
 * `ai-gen:<provider>:<url>:<date>`, and the drill page prints it under the
 * passage as "Adapted from <Provider>". Checked, a large share of those URLs
 * name nothing: slugs ending in `-12345`, `-123456`, `-240000`, DOIs such as
 * `pone.0123456`, bare homepages (`https://www.noaa.gov`), and paths that 404.
 * Worse than a 404 is The Conversation, which resolves an article by the number
 * at the end of its slug — so `…/the-art-and-science-of-cheese-12345` answers
 * 200 and redirects to an unrelated piece called "So Long, Hollywood". A status
 * check alone calls that verified.
 *
 * So a claim is kept only when all three hold:
 *
 *  - the URL answers 200 at the path it names (a redirect to another path is
 *    the lookup-by-number trap above, and a homepage names no article);
 *  - the page's <title> shares a content word with the drill's topic or
 *    passage title (catches a real DOI pointing at an unrelated paper);
 *  - it is reachable at all — a site that answers a script with 403 cannot be
 *    checked, and a claim nobody can check is not one to print.
 *
 * Anything else becomes `source: "original"` — the passage was written for
 * Imora, which is what it is — and the old string moves to
 * `source_unverified`, so the provenance is kept and never shown.
 *
 * Only `ai-gen:` sources are judged. Hand-authored ones (`wikipedia/Space_debris`)
 * came from the generator that really fetched the article.
 */

import { neonReadingDrillDocs, patchNeonDrill } from "../lib/drill-corpus.mjs";
import { pool } from "../lib/agy-json.mjs";

const write = process.argv.includes("--write");

// Words too general to tie a page to a topic: "The perceived impact of
// isoniazid resistance" shares "impact" with "The impact of light pollution".
const STOP = new Set(
  (
    "about after also among been being between both could does from have into more most much only other over same some such than that their them then there these they this those through under very were what when where which while will with would your first people years world known " +
    "impact impacts effect effects role history science scientific study studies research facts fact human humans life future guide using role new modern theory analysis systems system role world global health data change changes natural nature role between article news " +
    "plos biology genetics openstax wikipedia wikivoyage nasa esa national oceanic atmospheric administration park service ncbi bookshelf smithsonian magazine data " +
    "chemistry psychology microbiology anatomy physiology"
  ).split(" "),
);
// Stems, so "Penguin" meets "penguins" and "History of cartography" meets
// "historical-cartographers". Three letters is the floor ("Emu War").
const SHORT = new Set("the and for how why its are was can has not but all you our one two".split(" "));
const words = (s) =>
  new Set(
    String(s ?? "")
      .toLowerCase()
      .replace(/[_-]+/g, " ")
      .match(/[a-z]{3,}/g)
      ?.filter((w) => !STOP.has(w) && !SHORT.has(w))
      .map((w) => w.slice(0, 5)) ?? [],
  );

/** `ai-gen:provider:https://…:2026-06-14` → { provider, url } */
function parseClaim(source) {
  const m = /^ai-gen:([^:]+):(https?:\/\/.+?)(?::\d{4}-\d{2}-\d{2})?$/.exec(source);
  return m ? { provider: m[1], url: m[2] } : null;
}

const pathOf = (u) => {
  const x = new URL(u);
  return (x.pathname.replace(/\/+$/, "") + x.search).toLowerCase();
};

async function verify(url, topicWords) {
  let path;
  try {
    path = pathOf(url);
  } catch {
    return { ok: false, why: "not a URL" };
  }
  if (!path || path === "/") return { ok: false, why: "homepage, names no article" };
  let res;
  // Wikipedia answers a burst with 429; that is "ask later", not "no page".
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      res = await fetch(url, {
        redirect: "follow",
        signal: AbortSignal.timeout(20_000),
        headers: {
          // A plain browser signature — several publishers answer a script's
          // user agent with 403, which would read as "no such page".
          "user-agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
          accept: "text/html,application/xhtml+xml",
          "accept-language": "en-GB,en;q=0.9",
        },
      });
    } catch (e) {
      return { ok: false, why: `unreachable (${e.cause?.code ?? e.name})` };
    }
    if (res.status !== 429) break;
    await new Promise((r) => setTimeout(r, 5_000 * (attempt + 1)));
  }
  if (res.status !== 200) return { ok: false, why: `HTTP ${res.status}` };
  if (pathOf(res.url) !== path) return { ok: false, why: `redirects to ${res.url}` };
  const html = await res.text();
  const full = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? "";
  // Compare the article's own title, not the site's name: "… | PLOS Biology"
  // otherwise matches every drill about biology. Splitting on the separator
  // loses too much ("Pollinators - Monarch butterfly"), so the publisher
  // names go through the stop list instead.
  const title = full;
  const shared = [...words(title)].filter((w) => topicWords.has(w));
  if (!shared.length) return { ok: false, why: `page is "${title.slice(0, 70)}"` };
  return { ok: true, why: `"${title.slice(0, 70)}"` };
}

const rows = await neonReadingDrillDocs();
const claims = rows
  .map((r) => ({ r, claim: parseClaim(r.doc.source ?? "") }))
  .filter((x) => x.claim);

console.log(`${claims.length} ai-gen source claims of ${rows.length} drills — checking …`);

const verdicts = await pool(
  claims,
  4,
  async ({ r, claim }) => {
    const topicWords = words(`${r.doc.topic ?? ""} ${r.doc.data?.passage?.title ?? ""} ${r.id}`);
    return verify(claim.url, topicWords);
  },
  { label: "checked" },
);

let kept = 0;
const relabel = [];
claims.forEach(({ r, claim }, i) => {
  const v = verdicts[i];
  if (v.ok) {
    kept++;
    console.log(`  keep   ${r.id} ← ${claim.url} ${v.why}`);
  } else {
    relabel.push(r);
    console.log(`  RELABEL ${r.id} ← ${claim.url} — ${v.why ?? v.error}`);
  }
});

console.log(`\n${kept} verified and kept · ${relabel.length} relabelled "original"`);

if (!write) {
  console.log("dry run — pass --write to apply");
  process.exit(0);
}

for (const r of relabel) {
  await patchNeonDrill(r.rowId, [
    ["{source_unverified}", r.doc.source],
    ["{source}", "original"],
  ]);
}
console.log(`wrote ${relabel.length} row(s)`);
