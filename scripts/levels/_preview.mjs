#!/usr/bin/env node
/**
 * A contact sheet for eyeballing the badges:
 *
 *   node scripts/levels/_preview.mjs && open .tmp/levels-preview.html
 *
 * Shows every badge at the three sizes it actually renders at — 128px in the
 * level-up modal, 40px on the ladder rung, 32px on the profile avatar — on both
 * the light card and a dark ground, plus the greyed "not reached yet" state the
 * ladder uses.
 *
 * The small columns are the point. A motif that only works at 128px is a motif
 * that works nowhere a reader spends time, and it is very hard to see that while
 * drawing one at 512.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { LEVELS, TIERS } from "./data.mjs";
import { renderBadge } from "./badge.mjs";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT = join(ROOT, ".tmp");

const rows = LEVELS.map((L) => {
  const svg = renderBadge(L).replace(/ (width|height)="512"/g, "");
  const at = (px, cls = "") => `<span class="b ${cls}" style="width:${px}px;height:${px}px">${svg}</span>`;
  return `<tr>
    <td class="n">${L.lv}</td>
    <td class="t">${L.title}<em>Tier ${L.tier} · ${TIERS[L.tier].metal}<br>${L.field} ${L.fieldName}</em></td>
    <td>${at(128)}</td>
    <td>${at(40)}</td>
    <td>${at(32)}</td>
    <td class="dark">${at(40)}</td>
    <td>${at(40, "locked")}</td>
  </tr>`;
}).join("");

mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, "levels-preview.html"),
  `<!doctype html><meta charset="utf-8"><title>Level badges</title>
<style>
  body{font:14px/1.5 -apple-system,system-ui,sans-serif;background:#EFF2EC;color:#161D18;margin:0;padding:32px}
  table{border-collapse:collapse;margin:0 auto;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  th{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#6B756C;padding:12px 14px;border-bottom:1px solid #E1E6DC;font-weight:600}
  td{padding:12px 14px;border-bottom:1px solid #F0F3EE;text-align:center;vertical-align:middle}
  tr:last-child td{border-bottom:0}
  .n{font-variant-numeric:tabular-nums;color:#6B756C;font-size:12px}
  .t{text-align:left;font-weight:600;min-width:200px}
  .t em{display:block;font-weight:400;font-style:normal;font-size:11px;color:#6B756C;margin-top:2px}
  .b{display:inline-block;line-height:0}
  .b svg{width:100%;height:100%;display:block}
  .dark{background:#161D18}
  .locked{filter:grayscale(1);opacity:.45}
</style>
<table>
  <tr><th></th><th>Level</th><th>128 · modal</th><th>40 · rung</th><th>32 · avatar</th><th>40 on dark</th><th>40 locked</th></tr>
  ${rows}
</table>`,
);
console.log(`${LEVELS.length} badges -> .tmp/levels-preview.html`);
