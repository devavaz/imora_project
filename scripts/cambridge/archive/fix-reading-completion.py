#!/usr/bin/env python3
"""
Fix reading-passage completion groups: strip OCR instruction boilerplate,
dedupe footer blank dumps, repair common OCR blank forms, apply special layouts.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "src/data/cambridge/books"
COMPLETION = {
    "note_completion",
    "table_completion",
    "form_completion",
    "summary_completion",
    "flow_chart_completion",
}

BLANK_NUM = re.compile(r"(?<!\d)(\d+)_____")

INSTR_LINE = re.compile(
    r"^(?:"
    r"Questions?\s+\d"
    r"|Complete the "
    r"|Choose (?:ONE|NO MORE|TWO|the correct)"
    r"|Write (?:your|уоиг|the correct)"
    r"|Test[Bб56]?\s*$"
    r"|Reading\s*$"
    r"|Do the following"
    r"|YES\s+if "
    r"|NO\s+if "
    r"|NOT GIVEN if "
    r"|TRUE\s+if "
    r"|FALSE\s+if "
    r"|/п boxes"
    r"|In boxes \d"
    r"|Question \d+-\d+: Multiple choice"
    r")",
    re.I,
)


def blank_set(ctx: str, lo: int, hi: int) -> set[int]:
    return {int(n) for n in BLANK_NUM.findall(ctx or "") if lo <= int(n) <= hi}


def coverage_ok(ctx: str, lo: int, hi: int) -> bool:
    return set(range(lo, hi + 1)).issubset(blank_set(ctx, lo, hi))


def normalize_ocr(text: str) -> str:
    s = text
    # cyrillic lookalikes / OCR junk
    s = s.replace("аге", "are").replace("Аге", "Are")
    s = s.replace("аЬ", "ab").replace("Ь", "b")
    s = s.replace("оп ", "on ").replace("уоиг", "your")
    s = s.replace("sиттагу", "summary").replace("tаЬ/е", "table")
    s = s.replace("ТWО", "TWO").replace("impossiЬ/e", "impossible")
    s = s.replace("statem�nt", "statement").replace("�", "")
    # "1 О _____" / "1 O _____" → 10_____
    s = re.sub(r"1\s*[OoОо]\s*_____", "10_____", s)
    # "39. [blank]" / "38. [blank]" → numbered blank
    s = re.sub(r"(\d+)\.\s*\[blank\]", r"\1_____", s, flags=re.I)
    s = re.sub(r"\[blank\]", "_____", s, flags=re.I)
    # unify gaps
    s = re.sub(r"(\d+)\s*(?:_{2,}|\.{3,}|…+)", r"\1_____", s)
    s = re.sub(r"_{3,}", "_____", s)
    return s


def strip_boilerplate(ctx: str, lo: int, hi: int) -> str:
    lines = ctx.replace("\r\n", "\n").split("\n")
    kept: list[str] = []
    for line in lines:
        s = line.strip()
        if not s:
            kept.append("")
            continue
        if INSTR_LINE.match(s):
            continue
        # standalone page number
        if re.match(r"^\d{1,3}$", s):
            continue
        # footer dump: only blanks
        if re.match(r"^(\d+_____[\s]*)+$", s):
            continue
        # TF/YN statements for a *later* question section mixed into this context
        m = re.match(r"^(\d+)\s{1,}[A-Za-zА-Яа-яIt]", s)
        if m:
            n = int(m.group(1))
            # outside this group's range and looks like a full statement line
            if n > hi and len(s) > 40 and "_____" not in s:
                continue
            if n > hi and re.match(r"^\d+\s{2,}", s):
                continue
        # letter bank lines like "A trees B endangered..."
        if re.match(r"^[A-F]\s{2,}\S+", s) and "_____" not in s:
            # keep if short choice list on one line with multiple letters — actually choices belong on group.choices
            if re.search(r"\b[A-F]\s{2,}\w+", s) and s.count("  ") >= 2:
                continue
        kept.append(line.rstrip())

    # collapse excess blank lines
    out: list[str] = []
    prev_empty = False
    for line in kept:
        empty = not line.strip()
        if empty and prev_empty:
            continue
        out.append(line)
        prev_empty = empty
    text = "\n".join(out).strip()
    return text


def dedupe_blanks(ctx: str, lo: int, hi: int) -> str:
    """If a question number's blank appears more than once, keep the first only."""
    seen: set[int] = set()

    def repl(m: re.Match) -> str:
        n = int(m.group(1))
        if lo <= n <= hi:
            if n in seen:
                return "_____"  # leave bare — will renumber or drop
            seen.add(n)
        return m.group(0)

    # First pass: mark duplicates as bare
    text = re.sub(r"(?<!\d)(\d+)_____", repl, ctx)
    # Remove lines that became only bare blanks from footer
    lines = []
    for line in text.split("\n"):
        if re.match(r"^(_____[\s]*)+$", line.strip()):
            continue
        # if line is only bare blanks and whitespace
        if line.strip() and not re.search(r"\d+_____|[A-Za-z]", line):
            if "_____" in line:
                continue
        lines.append(line)
    text = "\n".join(lines)
    # Number remaining bare blanks with any still-missing ids (shouldn't be needed often)
    missing = [n for n in range(lo, hi + 1) if n not in blank_set(text, lo, hi)]
    it = iter(missing)

    def bare(m: re.Match) -> str:
        try:
            n = next(it)
            return f"{n}_____"
        except StopIteration:
            return m.group(0)

    text = re.sub(r"(?<![\d)])_____", bare, text)
    return text


SPECIAL: dict[tuple, str] = {}


def add(key: tuple, ctx: str) -> None:
    SPECIAL[key] = ctx.strip() + "\n"


# Cambridge 12 — clean note/summary/table bodies (content was good under the OCR junk)
add(
    ("cambridge-12/test-1.json", 1, "note_completion", 6),
    """
Comparison of aluminium screw caps and cork bottle stoppers

Advantages of aluminium screw caps
• do not affect the 6_____ of the bottle contents
• are 7_____ to produce
• are 8_____ to use

Advantages of cork bottle stoppers
• suit the 9_____ of quality products
• made from a 10_____ material
• easily 11_____
• cork forests aid 12_____
• cork forests stop 13_____ happening
""",
)

add(
    ("cambridge-12/test-1.json", 3, "summary_completion", 33),
    """
The 'Arson for Profit' course

This is a university course intended for students who are undergraduates and who are studying 33_____. The expectation is that they will become 34_____ specialising in arson. The course will help them to detect cases of arson and find 35_____ of criminal intent, leading to successful 36_____ in the courts.
""",
)

add(
    ("cambridge-12/test-2.json", 3, "table_completion", 27),
    """
Test | Findings
Observing the 27_____ of Russian-English bilingual people when asked to select certain objects | Bilingual people engage both languages simultaneously: a mechanism known as 28_____
A test called the 29_____, focusing on naming colours | Bilingual people are more able to handle tasks involving a skill called 30_____
A test involving switching between tasks | When changing strategies, bilingual people have superior 31_____
""",
)

add(
    ("cambridge-12/test-4.json", 1, "note_completion", 1),
    """
The History of Glass

• Early humans used a material called 1_____ to make the sharp points of their 2_____.
• 4000 BC: 3_____ made of stone were covered in a coating of man-made glass.
• First century BC: glass was coloured because of the 4_____ in the material.
• Until 476 AD: Only the 5_____ knew how to make glass.
• From 10th century: Venetians became famous for making bottles out of glass.
• 17th century: George Ravenscroft developed a process using 6_____ to avoid the occurrence of 7_____ in blown glass.
• Mid-19th century: British glass production developed after changes to laws concerning 8_____.
""",
)

add(
    ("cambridge-12/test-4.json", 2, "summary_completion", 19),
    """
Reintroducing the lynx to Britain

There would be many advantages to reintroducing the lynx to Britain. While there is no evidence that the lynx has ever put 19_____ in danger, it would reduce the numbers of certain 20_____ whose populations have increased enormously in recent decades. It would present only a minimal threat to 21_____, provided these were kept away from lynx habitats. Furthermore, the reintroduction programme would also link efficiently with initiatives to return native 22_____ to certain areas of the country.
""",
)

add(
    ("cambridge-15/test-1.json", 1, "table_completion", 8),
    """
Period | Event
Middle Ages | Nutmeg was brought to Europe by the 8_____
17th century | Demand for nutmeg grew, as it was believed to be effective against the disease known as the 9_____
Late 18th century | 10_____ — nutmeg plants were secretly taken to Mauritius
Late 18th century | 1770 — nutmeg plants were secretly taken to 11_____
19th century | 12_____ — the British returned the islands to the Dutch
Late 18th century | 1778 — half the Banda Islands' nutmeg plantations were destroyed by a 13_____
""",
)

add(
    ("cambridge-15/test-1.json", 3, "summary_completion", 38),
    """
The writer has experience of a large number of 38_____, and was the first stranger that certain previously 39_____ people had encountered.
He believes there is no need for further exploration of Earth's 40_____, except to answer specific questions such as how buffalo eat.
""",
)

add(
    ("cambridge-1/test-2.json", 1, "table_completion", 8),
    """
Percentage of left-handers in general population: 8_____
Percentage of people who are ambidextrous: 9_____
Percentage of left-handed twins: 10_____
The writer suggests that left-handedness is mainly 11_____
Research into left-handedness has mainly focused on 12_____
""",
)

add(
    ("cambridge-8/test-2.json", 1, "table_completion", 1),
    """
Early methods of producing flat glass

Method | Advantages | Disadvantages
1_____ | • Glass remained 2_____ | • Slow
 | | • 3_____
Ribbon | • Could produce glass sheets of varying 4_____ | • Glass was 5_____
 | • Non-stop process | • 20% of glass rubbed away
 | | • Machines were expensive

Pilkington's float process
6_____ → melting zone | cooling zone → 8_____
         7_____
""",
)

add(
    ("cambridge-6/test-3.json", 3, "flow_chart_completion", 38),
    """
How a caloric-restriction mimetic works

CR mimetic
↓
less 38_____ is processed
↓
production of ATP is decreased
↙                    ↘
Theory 1:                    Theory 2:
cells less damaged            cells focus on 40_____
by disease because            because food is in
fewer 39_____ are emitted     short supply
""",
)

add(
    ("cambridge-18/test-1.json", 1, "table_completion", 4),
    """
Intensive farming versus aeroponic urban farming

| | Intensive farming | Aeroponic urban farming |
| :--- | :--- | :--- |
| **Growth** | wide range of 4_____ used techniques that can pollute air | no soil used nutrients added to water, which is recycled |
| **Selection** | varieties of fruit and vegetables chosen that can survive long 5_____ | produce chosen because of its 7_____ |
| **Sale** | 6_____ receive very little of overall income | produce is sold locally and therefore stays fresh |
""",
)


def improve_items_from_context(g: dict) -> None:
    """If items are just 'Question N', replace prompts with a short label from context."""
    lo, hi = g["range"]
    ctx = g.get("context") or ""
    items = g.get("items") or []
    if not items:
        return
    # build map number -> snippet around blank
    snippets: dict[int, str] = {}
    for m in re.finditer(r".{0,40}(?<!\d)(\d+)_____.{0,40}", ctx):
        n = int(m.group(1))
        if lo <= n <= hi:
            snip = re.sub(r"\s+", " ", m.group(0)).strip()
            snippets[n] = snip
    for it in items:
        n = it.get("number")
        p = (it.get("prompt") or "").strip()
        if n in snippets and (not p or re.match(r"^Question\s+\d+$", p, re.I)):
            it["prompt"] = snippets[n]


def main() -> None:
    changed_files = 0
    log: list[str] = []

    for path in sorted(ROOT.glob("*/test-*.json")):
        rel = f"{path.parent.name}/{path.name}"
        data = json.loads(path.read_text())
        file_changed = False

        for passage in data.get("reading") or []:
            pnum = passage.get("number") or 0
            for g in passage.get("groups") or []:
                t = g.get("type")
                if t not in COMPLETION:
                    continue
                lo, hi = g["range"]
                orig = g.get("context") or ""
                key = (rel, pnum, t, lo)

                if key in SPECIAL:
                    new = SPECIAL[key]
                    tag = "special"
                else:
                    new = normalize_ocr(orig)
                    new = strip_boilerplate(new, lo, hi)
                    new = dedupe_blanks(new, lo, hi)
                    new = normalize_ocr(new)
                    tag = "clean"

                if not new.strip():
                    log.append(f"SKIP empty {rel} P{pnum} {t} {g['range']}")
                    continue

                if not coverage_ok(new, lo, hi):
                    # try numbering bare blanks for missing
                    missing = [n for n in range(lo, hi + 1) if n not in blank_set(new, lo, hi)]
                    it = iter(missing)

                    def stamp(m: re.Match) -> str:
                        try:
                            return f"{next(it)}_____"
                        except StopIteration:
                            return m.group(0)

                    trial = re.sub(r"(?<![\d)])_____", stamp, new)
                    if coverage_ok(trial, lo, hi):
                        new = trial
                    else:
                        miss = sorted(set(range(lo, hi + 1)) - blank_set(new, lo, hi))
                        log.append(f"SKIP coverage {rel} P{pnum} {t} {g['range']} miss={miss}")
                        continue

                if new.rstrip() != orig.rstrip():
                    g["context"] = new.rstrip() + "\n"
                    improve_items_from_context(g)
                    file_changed = True
                    nums = [int(n) for n in BLANK_NUM.findall(new) if lo <= int(n) <= hi]
                    order = "asc" if nums == sorted(nums) else f"order={nums}"
                    dups = [n for n, c in __import__("collections").Counter(nums).items() if c > 1]
                    log.append(
                        f"OK {tag} {rel} P{pnum} {t} {g['range']} {order}"
                        + (f" dups={dups}" if dups else "")
                    )

        if file_changed:
            path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
            changed_files += 1

    print(f"Updated {changed_files} files / {len(log)} actions")
    for line in log:
        print(line)

    # Final reading audit
    hard = []
    dups = []
    garbled = []
    for path in sorted(ROOT.glob("*/test-*.json")):
        data = json.loads(path.read_text())
        rel = f"{path.parent.name}/{path.name}"
        for passage in data.get("reading") or []:
            for g in passage.get("groups") or []:
                if g.get("type") not in COMPLETION:
                    continue
                lo, hi = g["range"]
                ctx = g.get("context") or ""
                if not coverage_ok(ctx, lo, hi):
                    hard.append((rel, passage.get("number"), g["range"], sorted(set(range(lo, hi + 1)) - blank_set(ctx, lo, hi))))
                nums = [int(n) for n in BLANK_NUM.findall(ctx) if lo <= int(n) <= hi]
                from collections import Counter

                dup = [n for n, c in Counter(nums).items() if c > 1]
                if dup:
                    dups.append((rel, passage.get("number"), dup))
                if INSTR_LINE.search(ctx.split("\n")[0] if ctx else "") or re.search(
                    r"Complete the notes|Write your answers in boxes", ctx
                ):
                    garbled.append((rel, passage.get("number"), g["range"]))

    print(f"\nFinal hard incomplete: {len(hard)}")
    for h in hard:
        print(" ", h)
    print(f"Final dups: {len(dups)}")
    for d in dups:
        print(" ", d)
    print(f"Final still-garbled: {len(garbled)}")
    for g in garbled:
        print(" ", g)


if __name__ == "__main__":
    main()
