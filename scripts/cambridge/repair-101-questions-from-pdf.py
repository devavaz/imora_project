#!/usr/bin/env python3
"""
Repair book 101 reading question groups from pdftotext -layout source.

Fills:
  - MCQ / multi options A–H
  - matching_* choices pools
  - completion context skeletons (summary/note/table) when bare
  - item prompts from numbered stems when currently "_____" / stubs
  - items_count mismatches (pad/trim to range)

Usage:
  python3 scripts/cambridge/repair-101-questions-from-pdf.py \
    --text ~/ocr-work/101-book/all.txt --write
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BOOK_DIR = ROOT / "src/data/cambridge/books/101"

TEST_START_RE = re.compile(r"(?m)^Reading Test\s+(\d+)\s*$")
SECTION_RE = re.compile(r"(?m)^\s*Section\s*([123])\s*$")
Q_BLOCK_RE = re.compile(
    r"(?mi)^(?:"
    r"Questions?\s+\d|"
    r"Do the following statements|"
    r"Complete the|"
    r"Choose (?:the correct|ONE|TWO|THREE|NO MORE)|"
    r"Look at the following|"
    r"Reading Passage \d has|"
    r"Which paragraph contains|"
    r"Match |"
    r"Classify|"
    r"Answer the questions below|"
    r"Label the"
    r")"
)
NUM_STEM_RE = re.compile(
    r"(?m)^\s*(\d{1,2})[.\)]\s+(.+?)(?=^\s*\d{1,2}[.\)]\s+|\Z)",
    re.S,
)
OPTION_RE = re.compile(
    r"(?m)^\s*([A-H])[.\)]\s+(.+?)(?=^\s*[A-H][.\)]\s+|\Z)",
    re.S,
)
ROMAN_RE = re.compile(
    r"(?m)^\s*((?:x{0,3})(?:ix|iv|v?i{0,3}))[.\)]\s+(.+?)(?=^\s*(?:x{0,3})(?:ix|iv|v?i{0,3})[.\)]\s+|\Z)",
    re.S | re.I,
)


def load_content(text_path: Path) -> str:
    raw = text_path.read_text(encoding="utf-8", errors="replace").replace("\x0c", "\n")
    start = raw.find("Reading Test 1\nSection 1")
    if start < 0:
        start = raw.find("Reading Test 1")
    ans = None
    for m in re.finditer(r"(?m)^Reading Test\s+1\s*\nSection\s+1\s*\n\s*1\s+", raw):
        if m.start() > start + 50_000:
            ans = m.start()
            break
    if ans is None:
        ans = max(start + 1, len(raw) - 40_000)
    return raw[start:ans]


def split_tests(content: str) -> dict[int, str]:
    hits = list(TEST_START_RE.finditer(content))
    out: dict[int, str] = {}
    for i, m in enumerate(hits):
        n = int(m.group(1))
        end = hits[i + 1].start() if i + 1 < len(hits) else len(content)
        if n not in out:
            out[n] = content[m.start() : end]
    return out


def split_sections(test_blob: str) -> dict[int, str]:
    hits = list(SECTION_RE.finditer(test_blob))
    out: dict[int, str] = {}
    for i, m in enumerate(hits):
        n = int(m.group(1))
        end = hits[i + 1].start() if i + 1 < len(hits) else len(test_blob)
        if n not in out:
            out[n] = test_blob[m.end() : end]
    return out


def clean_line(s: str) -> str:
    s = re.sub(r"\s+", " ", s).strip()
    s = s.replace("die ", "the ").replace(" Die ", " The ")
    return s


def question_region(section_blob: str) -> str:
    """Everything from the first question marker onward."""
    blob = section_blob.replace("\r", "")
    cut = None
    for m in Q_BLOCK_RE.finditer(blob):
        if m.start() > 200:
            cut = m.start()
            break
    if cut is None:
        # try numbered stems mid-section
        m = re.search(r"(?m)^\s*1[.\)]\s+\S", blob)
        cut = m.start() if m else len(blob) // 2
    return blob[cut:]


def parse_numbered_stems(qtext: str) -> dict[int, str]:
    stems: dict[int, str] = {}
    # Line-oriented: "27. stem" or "27 stem"
    for m in re.finditer(
        r"(?m)^\s*(\d{1,2})[.\)]\s+(\S.*)$",
        qtext,
    ):
        n = int(m.group(1))
        if n < 1 or n > 40:
            continue
        # gather continuation lines until next number / letter option / Questions
        start = m.end()
        lines = [m.group(2)]
        rest = qtext[start:]
        for ln in rest.splitlines()[1:]:
            if re.match(r"^\s*\d{1,2}[.\)]\s+\S", ln):
                break
            if re.match(r"^\s*[A-H][.\)]\s+\S", ln):
                break
            if re.match(r"(?i)^\s*Questions?\s+\d", ln):
                break
            if re.match(r"(?i)^\s*(TRUE|FALSE|YES|NO|NOT GIVEN)\b", ln):
                break
            if re.match(r"^\s*-{3,}", ln):
                break
            t = ln.strip()
            if t:
                lines.append(t)
        stems[n] = clean_line(" ".join(lines))
    return stems


def parse_letter_options_near(qtext: str, qnum: int) -> list[dict]:
    """Find A/B/C/D… options that follow question qnum."""
    # Locate question number line
    m = re.search(rf"(?m)^\s*{qnum}[.\)]\s+", qtext)
    if not m:
        return []
    chunk = qtext[m.end() :]
    # stop at next numbered question or next Questions header
    stop = re.search(r"(?m)^\s*(?:\d{1,2}[.\)]\s+|Questions?\s+\d)", chunk)
    if stop:
        chunk = chunk[: stop.start()]
    opts = []
    for om in re.finditer(r"(?m)^\s*([A-H])[.\)]\s+(\S.*)$", chunk):
        lab = om.group(1)
        lines = [om.group(2)]
        rest = chunk[om.end() :]
        for ln in rest.splitlines()[1:]:
            if re.match(r"^\s*[A-H][.\)]\s+\S", ln):
                break
            if re.match(r"^\s*\d{1,2}[.\)]\s+\S", ln):
                break
            t = ln.strip()
            if t:
                lines.append(t)
        opts.append({"label": lab, "text": clean_line(" ".join(lines))})
    # de-dupe by label keep first
    seen = set()
    out = []
    for o in opts:
        if o["label"] in seen:
            continue
        seen.add(o["label"])
        out.append(o)
    return out


def parse_shared_letter_pool(qtext: str, start_q: int, end_q: int) -> list[dict]:
    """
    For matching / multi: look for a letter list after the question block.
    Prefer pool after last stem in range, else any A–H list in region.
    """
    # Region covering Q start..end + following pool
    m = re.search(rf"(?m)^\s*{start_q}[.\)]\s+", qtext)
    if not m:
        m = re.search(rf"(?m)^\s*{end_q}[.\)]\s+", qtext)
    if not m:
        region = qtext
    else:
        region = qtext[m.start() :]
        # cut at next Questions header after some content
        nxt = re.search(r"(?mi)^\s*Questions?\s+\d", region[80:])
        if nxt:
            region = region[: 80 + nxt.start()]

    # After last numbered stem in range, collect A–H
    last = None
    for n in range(end_q, start_q - 1, -1):
        mm = re.search(rf"(?m)^\s*{n}[.\)]\s+", region)
        if mm:
            last = mm
            break
    search_from = last.end() if last else 0
    chunk = region[search_from:]
    opts = []
    for om in re.finditer(r"(?m)^\s*([A-H])[.\)]\s+(\S.*)$", chunk):
        lab = om.group(1)
        lines = [om.group(2)]
        rest = chunk[om.end() :]
        for ln in rest.splitlines()[1:]:
            if re.match(r"^\s*[A-H][.\)]\s+\S", ln):
                break
            if re.match(r"^\s*\d{1,2}[.\)]\s+\S", ln):
                break
            if re.match(r"(?i)^\s*Questions?\s+\d", ln):
                break
            t = ln.strip()
            if t and not re.match(r"^-{3,}", t):
                lines.append(t)
        text = clean_line(" ".join(lines))
        if len(text) > 1:
            opts.append({"label": lab, "text": text})
    # unique
    seen = set()
    out = []
    for o in opts:
        if o["label"] in seen:
            continue
        seen.add(o["label"])
        out.append(o)
    if len(out) >= 3:
        return out

    # Roman headings pool
    romans = []
    for om in re.finditer(
        r"(?mi)^\s*((?:x{0,3})(?:ix|iv|v?i{0,3}))[.\)]\s+(\S.*)$",
        region,
    ):
        lab = om.group(1).lower()
        text = clean_line(om.group(2))
        if lab and text:
            romans.append({"label": lab, "text": text})
    seen = set()
    out = []
    for o in romans:
        if o["label"] in seen:
            continue
        seen.add(o["label"])
        out.append(o)
    return out if len(out) >= 3 else []


def parse_completion_context(qtext: str, start_q: int, end_q: int) -> str:
    """Best-effort summary/note skeleton between instruction and next Questions."""
    # Find block that mentions this range
    m = re.search(
        rf"(?mi)Questions?\s+{start_q}\s*[-–—]\s*{end_q}",
        qtext,
    )
    if not m:
        m = re.search(rf"(?mi)Questions?\s+{start_q}\b", qtext)
    if not m:
        return ""
    chunk = qtext[m.start() :]
    nxt = re.search(r"(?mi)^\s*Questions?\s+\d", chunk[40:])
    if nxt:
        chunk = chunk[: 40 + nxt.start()]
    # Drop pure instruction lines; keep lines with blanks or prose
    lines = []
    for ln in chunk.splitlines():
        if re.match(r"(?i)^\s*Questions?\s+\d", ln):
            continue
        if re.match(r"(?i)^\s*(Complete|Choose|Write|NB\b)", ln):
            continue
        if re.match(r"(?i)^\s*NO MORE THAN", ln):
            continue
        t = ln.rstrip()
        if not t.strip():
            lines.append("")
            continue
        lines.append(t)
    text = "\n".join(lines).strip()
    # Normalize blanks to N_____
    text = re.sub(r"\.{3,}|_{3,}|\s+\.+\s*", " _____ ", text)
    # If numbers appear as "20 ...." attach number to blank
    text = re.sub(r"\b(\d{1,2})\s*_____", r"\1_____", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    # Need some letters + blanks
    if len(re.findall(r"[A-Za-z]", text)) < 25:
        return ""
    return text.strip()


def is_stub_prompt(p: str | None) -> bool:
    if not p:
        return True
    p = p.strip()
    if len(p) < 8:
        return True
    if re.fullmatch(r"_+", p) or p in {"_____", "…", "..."}:
        return True
    if re.match(r"^(item|question|note|reading question)\s*\d+$", p, re.I):
        return True
    return False


def ensure_items(group: dict) -> None:
    lo, hi = group.get("range") or [0, 0]
    items = group.get("items") or []
    by_n = {it.get("number"): it for it in items if isinstance(it.get("number"), int)}
    new_items = []
    for n in range(lo, hi + 1):
        if n in by_n:
            new_items.append(by_n[n])
        else:
            new_items.append({"number": n, "prompt": f"Question {n}"})
    group["items"] = new_items


def repair_group(group: dict, qtext: str) -> list[str]:
    changes = []
    lo, hi = group.get("range") or [0, 0]
    if not lo or not hi:
        return changes
    ensure_items(group)
    stems = parse_numbered_stems(qtext)
    gtype = group.get("type") or ""

    # prompts
    for it in group["items"]:
        n = it["number"]
        if is_stub_prompt(it.get("prompt")) and n in stems:
            it["prompt"] = stems[n]
            changes.append(f"prompt Q{n}")
        elif n in stems and len(stems[n]) > len(it.get("prompt") or "") + 10:
            # replace truncated garbage
            if "Questions " in (it.get("prompt") or "") or len(it.get("prompt") or "") < 20:
                it["prompt"] = stems[n]
                changes.append(f"prompt+ Q{n}")

    # MCQ options per item
    if gtype in ("multiple_choice", "multiple_choice_multi"):
        shared = parse_shared_letter_pool(qtext, lo, hi)
        for it in group["items"]:
            opts = parse_letter_options_near(qtext, it["number"])
            if len(opts) < 2 and shared:
                opts = shared
            if len(opts) >= 2:
                it["options"] = opts
                changes.append(f"opts Q{it['number']}")
        if shared and gtype == "multiple_choice_multi":
            group["choices"] = shared
            changes.append("multi choices")

    # matching pools
    if gtype in (
        "matching_headings",
        "matching_features",
        "matching_information",
        "matching_sentence_endings",
    ):
        pool = parse_shared_letter_pool(qtext, lo, hi)
        if pool and (not group.get("choices") or len(group.get("choices") or []) < 3):
            group["choices"] = pool
            changes.append(f"choices {gtype}")
        # matching_headings items should be Paragraph X if possible
        if gtype == "matching_headings":
            for it in group["items"]:
                if is_stub_prompt(it.get("prompt")) or "_____" in (it.get("prompt") or ""):
                    # leave; can't invent paragraph letter without OCR map
                    pass

    # completion context
    if gtype in (
        "summary_completion",
        "note_completion",
        "table_completion",
        "flow_chart_completion",
        "sentence_completion",
    ):
        ctx = group.get("context") or ""
        bare = not ctx.strip() or (
            len(re.findall(r"[A-Za-z]", ctx)) < 30
            and len(re.findall(r"\d+_____", ctx)) >= 1
        )
        if bare or "_____" == ctx.strip():
            new_ctx = parse_completion_context(qtext, lo, hi)
            if new_ctx:
                group["context"] = new_ctx
                changes.append("context")
        # item prompts from context blanks
        for it in group["items"]:
            if is_stub_prompt(it.get("prompt")):
                n = it["number"]
                if n in stems:
                    it["prompt"] = stems[n]
                    changes.append(f"comp prompt Q{n}")
                else:
                    it["prompt"] = f"Gap {n}"
                    changes.append(f"gap label Q{n}")

    return changes


def clear_listening_scaffold(test: dict) -> None:
    """Reading-only: strip bogus audio defaults so hub stays reading-only."""
    for s in test.get("listening") or []:
        s["audioUrl"] = ""
        s["transcript"] = s.get("transcript") or ""
        if not s.get("groups"):
            s["groups"] = []


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--text", required=True)
    ap.add_argument("--tests", default="")
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args()
    content = load_content(Path(args.text).expanduser())
    tests = split_tests(content)
    want = None
    if args.tests.strip():
        want = {int(x) for x in args.tests.split(",") if x.strip()}

    total_changes = 0
    for n in sorted(tests):
        if want and n not in want:
            continue
        path = BOOK_DIR / f"test-{n}.json"
        if not path.exists():
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        data["readingOnly"] = True
        data["skills"] = ["reading"]
        clear_listening_scaffold(data)
        sections = split_sections(tests[n])
        t_changes = []
        for i, passage in enumerate(data.get("reading") or []):
            sec = sections.get(i + 1, "")
            qtext = question_region(sec) if sec else ""
            for g in passage.get("groups") or []:
                ch = repair_group(g, qtext)
                t_changes.extend(ch)
        total_changes += len(t_changes)
        print(f"test-{n}: {len(t_changes)} fixes")
        if args.write:
            path.write_text(
                json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
    print(f"total fix ops: {total_changes} write={args.write}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
