#!/usr/bin/env python3
"""Normalize completion blanks and fill missing N_____ slots across Cambridge tests."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path("/Users/avazbek/Desktop/get9/src/data/cambridge/books")
COMPLETION_TYPES = {
    "note_completion",
    "table_completion",
    "form_completion",
    "summary_completion",
    "flow_chart_completion",
}

# Core gap markers
GAP = r"(?:_{2,}|\.{3,}|…+|……+)"

def normalize_blanks(text: str) -> str:
    if not text:
        return text
    s = text
    # £(2)_____ / $(2)_____ / (2)_____
    s = re.sub(rf"£\s*\((\d+)\)\s*{GAP}", r"£\1_____", s)
    s = re.sub(rf"\$\s*\((\d+)\)\s*{GAP}", r"$\1_____", s)
    s = re.sub(rf"\((\d+)\)\s*{GAP}", r"\1_____", s)
    # 7 $_____ / 20£_____ / 8£_____
    s = re.sub(rf"(\d+)\s*\$\s*{GAP}", r"\1_____", s)
    s = re.sub(rf"(\d+)\s*£\s*{GAP}", r"\1_____", s)
    # 1 ......... / 1……… / 1 ______ / 1___
    s = re.sub(rf"(\d+)\s*{GAP}", r"\1_____", s)
    # bare gaps already numbered? leave; unify bare multi-underscore length
    s = re.sub(r"_{2,}", "_____", s)
    s = re.sub(r"\.{3,}", "_____", s)
    s = re.sub(r"…+|……+", "_____", s)
    # "_____ (12)" trailing number form → 12_____
    s = re.sub(r"_____\s*\((\d+)\)", r"\1_____", s)
    return s


def find_covered(ctx: str, lo: int, hi: int) -> set[int]:
    """Mirror app blank detection (after normalize)."""
    # After normalize, prefer N_____ form; also allow residual patterns
    pat = re.compile(
        r"(?:£\s*)?(?:\((\d+)\)|(\d+))\.?\s*(?:£|\$)?\s*_____|_____\s*\((\d+)\)|_____"
    )
    covered: set[int] = set()
    counter = lo
    for m in pat.finditer(ctx or ""):
        exp = None
        for g in m.groups():
            if g is not None:
                exp = int(g)
                break
        q = exp if exp is not None else counter
        if lo <= q <= hi:
            covered.add(q)
            if exp is None:
                counter += 1
    return covered


def ensure_line(prompt: str, n: int) -> str:
    p = (prompt or "").strip()
    p = normalize_blanks(p)
    if not p:
        return f"{n}_____"
    # Already has this number's blank
    if re.search(rf"(?:£\s*)?(?:\({n}\)|{n})\.?\s*(?:£|\$)?\s*_____", p):
        return p
    # Has any blank → stamp first blank with number
    if "_____" in p:
        # If blank already numbered differently, leave; else number first bare
        if re.search(r"(?:£\s*)?(?:\(\d+\)|\d+)\.?\s*(?:£|\$)?\s*_____", p):
            # numbered blanks present but not n — append n
            return f"{p} {n}_____"
        return re.sub(r"_____", f"{n}_____", p, count=1)
    # No blank: append
    if p.endswith(":"):
        return f"{p} {n}_____"
    return f"{p} {n}_____"


def try_replace_label_value(ctx: str, n: int, prompt: str) -> str | None:
    """If prompt is 'Label: …' and context has 'Label: plainValue', insert blank."""
    p = normalize_blanks((prompt or "").strip())
    m = re.match(r"^(.+?):\s*(.*)$", p)
    if not m:
        return None
    label, rest = m.group(1).strip(), m.group(2).strip()
    if len(label) < 2 or len(label) > 60:
        return None
    # Context line with same label and no blank (or wrong content)
    pat = re.compile(
        rf"(^|\n)([ \t•\-\*]*)({re.escape(label)})\s*:\s*([^\n]*)",
        re.IGNORECASE,
    )

    def repl(mo: re.Match) -> str:
        val = mo.group(4)
        if "_____" in val or re.search(rf"\b{n}_____", val):
            return mo.group(0)
        # Preserve trailing non-answer text from prompt if any (e.g. "White Stone Road")
        trailing = ""
        rm = re.match(r"_____\s*(.*)$", rest)
        if rm and rm.group(1).strip():
            trailing = " " + rm.group(1).strip()
        elif rest and "_____" not in rest and not rest.startswith(str(n)):
            # prompt rest is hint text without blank
            trailing = ""
        return f"{mo.group(1)}{mo.group(2)}{mo.group(3)}: {n}_____{trailing}"

    new, count = pat.subn(repl, ctx, count=1)
    return new if count else None


def assign_anonymous_in_order(ctx: str, lo: int, hi: int, missing: list[int]) -> str:
    """Number bare _____ left-to-right using missing numbers (then free nums)."""
    if not missing:
        return ctx
    miss = list(missing)
    covered = find_covered(ctx, lo, hi)

    def repl(m: re.Match) -> str:
        nonlocal miss
        full = m.group(0)
        # already numbered?
        if re.search(r"\d", full.replace("_____", "")):
            return full
        if miss:
            n = miss.pop(0)
            return f"{n}_____"
        # assign next free
        for n in range(lo, hi + 1):
            if n not in covered:
                covered.add(n)
                return f"{n}_____"
        return full

    # Only bare _____ not preceded by digit/)
    return re.sub(r"(?<![\d)])_____", repl, ctx)


def fix_group(g: dict) -> list[str]:
    notes: list[str] = []
    t = g.get("type")
    if t not in COMPLETION_TYPES:
        return notes
    lo, hi = g["range"]
    expected = list(range(lo, hi + 1))
    items = g.get("items") or []
    by_num = {it.get("number"): it for it in items if isinstance(it.get("number"), int)}

    ctx = g.get("context") or ""
    orig = ctx
    ctx = normalize_blanks(ctx)

    # Normalize item prompts too
    for it in items:
        if isinstance(it.get("prompt"), str):
            it["prompt"] = normalize_blanks(it["prompt"])

    covered = find_covered(ctx, lo, hi)
    missing = [n for n in expected if n not in covered]

    # Number anonymous blanks using missing ids
    if missing and "_____" in ctx:
        before = list(missing)
        ctx2 = assign_anonymous_in_order(ctx, lo, hi, missing)
        if ctx2 != ctx:
            ctx = ctx2
            covered = find_covered(ctx, lo, hi)
            missing = [n for n in expected if n not in covered]
            notes.append(f"numbered anonymous blanks (had {before})")

    # Title-only / empty: rebuild from items
    has_any_blank = "_____" in ctx
    if missing and not has_any_blank:
        title = ctx.strip()
        lines = []
        for n in expected:
            it = by_num.get(n)
            prompt = (it or {}).get("prompt") or ""
            lines.append(ensure_line(prompt, n))
        ctx = (title + "\n\n" if title else "") + "\n".join(lines)
        notes.append(f"rebuilt context from items ({len(expected)} lines)")
        covered = find_covered(ctx, lo, hi)
        missing = [n for n in expected if n not in covered]

    # Partial gaps: inject via label match or append
    if missing:
        for n in list(missing):
            it = by_num.get(n)
            prompt = (it or {}).get("prompt") or f"{n}"
            replaced = try_replace_label_value(ctx, n, prompt)
            if replaced is not None:
                ctx = replaced
                notes.append(f"Q{n} injected via label")
            else:
                # Try embed into multi-blank table cells that mention the q in prompt
                line = ensure_line(prompt, n)
                # Avoid duplicating if already present
                if f"{n}_____" not in ctx:
                    ctx = ctx.rstrip() + "\n" + line
                    notes.append(f"Q{n} appended from item")
        covered = find_covered(ctx, lo, hi)
        missing = [n for n in expected if n not in covered]

    # Table: ensure header row when all rows are "Label: value | ..."
    if t == "table_completion" and "|" in ctx:
        lines = ctx.split("\n")
        pipe = [i for i, l in enumerate(lines) if "|" in l]
        if len(pipe) >= 2:
            first = lines[pipe[0]]
            if "_____" in first and not re.search(r"^\s*[^|]*\|\s*[^|]*\|\s*[^|]*\s*$", first.replace("_____", "X")):
                # try extract labels
                cells = [c.strip() for c in first.strip().strip("|").split("|")]
                labels = []
                ok = True
                for c in cells:
                    m = re.match(r"^([^:|]+):\s+", c)
                    if not m:
                        ok = False
                        break
                    labels.append(m.group(1).strip())
                if ok and labels:
                    # strip labels from data rows
                    for i in pipe:
                        cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                        new_cells = []
                        for c in cells:
                            m = re.match(r"^[^:|]+:\s+(.*)$", c)
                            new_cells.append(m.group(1) if m else c)
                        lines[i] = " | ".join(new_cells)
                    lines.insert(pipe[0], " | ".join(labels))
                    ctx = "\n".join(lines)
                    notes.append("added table header from Label: prefixes")

    if ctx != orig:
        g["context"] = ctx
        if not notes:
            notes.append("normalized blanks")
    elif notes:
        g["context"] = ctx

    # Final coverage report
    covered = find_covered(g.get("context") or "", lo, hi)
    still = [n for n in expected if n not in covered]
    if still:
        notes.append(f"STILL_MISSING {still}")
    return notes


def iter_groups(data: dict):
    for skill in ("listening", "reading"):
        sections = data.get(skill) or []
        if skill == "reading":
            for p in sections:
                for g in p.get("groups") or []:
                    yield skill, p.get("number"), g
        else:
            for s in sections:
                for g in s.get("groups") or []:
                    yield skill, s.get("number"), g


def main():
    fixed_files = 0
    still_missing = []
    changes = []
    for path in sorted(ROOT.glob("*/test-*.json")):
        data = json.loads(path.read_text())
        file_notes = []
        for skill, sec, g in iter_groups(data):
            notes = fix_group(g)
            if notes:
                file_notes.append((skill, sec, g.get("type"), g.get("range"), notes))
        if file_notes:
            path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
            fixed_files += 1
            for skill, sec, typ, rng, notes in file_notes:
                changes.append(f"{path.parent.name}/{path.name} {skill} S{sec} {typ} {rng}: {'; '.join(notes)}")
                for n in notes:
                    if n.startswith("STILL_MISSING"):
                        still_missing.append(f"{path.parent.name}/{path.name} {skill} S{sec} {n}")

    print(f"Updated {fixed_files} files, {len(changes)} groups touched")
    print("\n--- Changes (first 80) ---")
    for c in changes[:80]:
        print(c)
    if len(changes) > 80:
        print(f"... +{len(changes)-80} more")
    print(f"\n--- STILL MISSING ({len(still_missing)}) ---")
    for s in still_missing:
        print(s)


if __name__ == "__main__":
    main()
