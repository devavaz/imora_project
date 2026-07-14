#!/usr/bin/env python3
"""
Fill empty reading passages for book `101` (101 IELTS Reading Past Papers)
from readingbook.pdf text layer (pdftotext -layout output).

This book is **reading-only**. Listening scaffolding stays empty; validate/seed
must use readingOnly book flag.

Usage:
  python3 scripts/cambridge/patch-101-reading-from-pdf.py \
    --text ~/ocr-work/101-book/all.txt \
    --write

  # single test dry-run:
  python3 scripts/cambridge/patch-101-reading-from-pdf.py --text ... --tests 1,2 --dry-run
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BOOK_DIR = ROOT / "src/data/cambridge/books/101"

# Markers that start the question block for a section (passage ends here).
Q_START_RE = re.compile(
    r"(?mi)^(?:"
    r"Questions?\s+\d|"
    r"Do the following statements|"
    r"Complete the (?:notes|summary|table|sentences|flowchart|flow.?chart)|"
    r"Choose (?:the correct|ONE|TWO|THREE|NO MORE)|"
    r"Look at the following|"
    r"Reading Passage \d has|"
    r"Which paragraph contains|"
    r"Match (?:each|the)|"
    r"Classify|"
    r"Answer the questions below|"
    r"Label the (?:diagram|map)|"
    r"You should spend about 20 minutes on Questions"
    r")"
)

TEST_START_RE = re.compile(r"(?m)^Reading Test\s+(\d+)\s*$")
# PDF often indents "Section 2" / writes "Section3" without a space.
SECTION_RE = re.compile(r"(?m)^\s*Section\s*([123])\s*$")
PARA_SPLIT_RE = re.compile(r"(?m)^\s*([A-J])\.\s+(?=[A-Z“\"'‘\(0-9])")
FOOTER_RE = re.compile(
    r"(?mi)^\s*(?:\d{1,3}\s+)?(?:Reading Test\s+\d+|IELTS|www\.|Page\s+\d+)\s*$"
)
NOISE_LINE_RE = re.compile(
    r"(?mi)^\s*(?:You should spend about 20 minutes.*|Reading Passage \d below\.?)\s*$"
)


def load_content(text_path: Path) -> str:
    raw = text_path.read_text(encoding="utf-8", errors="replace")
    # Form feeds sit mid-stream as "\x0cReading Test N" — treat as newlines so
    # ^ anchors and section splits work.
    raw = raw.replace("\x0c", "\n")
    # Body starts at first real Test 1 with Palladio / Section title layout
    start = raw.find("Reading Test 1\nSection 1")
    if start < 0:
        start = raw.find("Reading Test 1")
    # Answer key table (dense numbers) — first "1    NOT" style block near end
    ans = None
    for m in re.finditer(r"(?m)^Reading Test\s+1\s*\nSection\s+1\s*\n\s*1\s+", raw):
        if m.start() > start + 50_000:
            ans = m.start()
            break
    if ans is None:
        # fallback: last 40k is answers
        ans = max(start + 1, len(raw) - 40_000)
    return raw[start:ans]


def split_tests(content: str) -> dict[int, str]:
    hits = list(TEST_START_RE.finditer(content))
    out: dict[int, str] = {}
    for i, m in enumerate(hits):
        n = int(m.group(1))
        end = hits[i + 1].start() if i + 1 < len(hits) else len(content)
        # Prefer first occurrence of each test number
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


def clean_prose(s: str) -> str:
    s = s.replace("\r", "")
    # drop form feeds
    s = s.replace("\x0c", "\n")
    lines = []
    for ln in s.splitlines():
        if FOOTER_RE.match(ln):
            continue
        if NOISE_LINE_RE.match(ln):
            continue
        lines.append(ln)
    s = "\n".join(lines)
    # collapse whitespace within paragraphs but keep para breaks
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def join_wrapped_lines(block: str) -> str:
    """Turn soft-wrapped PDF lines into continuous prose sentences."""
    lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
    if not lines:
        return ""
    out: list[str] = []
    buf = lines[0]
    for ln in lines[1:]:
        # New sentence / paragraph break heuristics
        if re.match(r"^[A-J]\.\s", ln):
            out.append(buf)
            buf = ln
            continue
        # If previous ends mid-word hyphenation
        if buf.endswith("-") and ln and ln[0].islower():
            buf = buf[:-1] + ln
            continue
        # Continue same paragraph
        if buf.endswith((".", "?", "!", ":", '"', "'", "”", "’")) and ln[0].isupper():
            # could still be same para
            buf = buf + " " + ln
        else:
            buf = buf + " " + ln
    out.append(buf)
    text = " ".join(out)
    text = re.sub(r"\s+", " ", text).strip()
    # light OCR fixes common in this book
    text = text.replace("die ", "the ").replace(" Die ", " The ")
    return text


def extract_title_and_body(section_blob: str) -> tuple[str, str, list[dict]]:
    """
    Returns (title, subtitle_or_empty, paragraphs[{label?, text}]).
    Cuts at first question block.
    """
    blob = clean_prose(section_blob)
    # Find earliest question marker after some body content
    cut = len(blob)
    for m in Q_START_RE.finditer(blob):
        # Don't cut if "Questions" appears too early in a title line accidentally
        if m.start() < 80:
            continue
        # Prefer markers after we have real prose
        if m.start() > 200:
            cut = m.start()
            break
        # if first real match is later than 80 and body exists
        if m.start() > 80 and re.search(r"[a-z]{4,}", blob[: m.start()]):
            cut = m.start()
            break
    body_region = blob[:cut].strip()

    # Title: first non-empty substantial line(s) before A. or long prose
    lines = [ln.strip() for ln in body_region.splitlines() if ln.strip()]
    title = ""
    subtitle = ""
    body_start_idx = 0
    for i, ln in enumerate(lines):
        if re.match(r"^[A-J]\.\s", ln):
            body_start_idx = i
            break
        if re.match(r"(?i)^you should spend", ln):
            continue
        if re.match(r"(?i)^reading passage", ln):
            continue
        if not title and len(ln) > 3:
            title = ln
            body_start_idx = i + 1
            continue
        if title and not subtitle and len(ln) > 10 and not re.match(r"^[A-J]\.\s", ln):
            # second line often subtitle
            if len(ln) < 200:
                subtitle = ln
                body_start_idx = i + 1
            break
        if title:
            body_start_idx = i
            break
    else:
        # no labeled A. found — whole after title is body
        pass

    prose_src = "\n".join(lines[body_start_idx:])

    # Labeled paragraphs
    parts = PARA_SPLIT_RE.split(prose_src)
    paras: list[dict] = []
    if len(parts) >= 5:
        # parts[0] may be unlabeled lead-in
        lead = join_wrapped_lines(parts[0])
        if len(lead) > 80:
            paras.append({"text": lead})
        for i in range(1, len(parts) - 1, 2):
            lab = parts[i]
            chunk = parts[i + 1]
            # stop if question debris leaked
            chunk = Q_START_RE.split(chunk, maxsplit=1)[0]
            text = join_wrapped_lines(chunk)
            if len(text) > 40:
                paras.append({"label": lab, "text": text})
    if len(paras) < 2:
        # continuous prose fallback
        text = join_wrapped_lines(prose_src)
        # split into ~paragraphs on double newlines or every ~500 chars at sentence
        if len(text) < 100:
            return title, subtitle, paras
        chunks = re.split(r"(?<=[.!?])\s+(?=[A-Z“\"'])", text)
        buf = ""
        paras = []
        for sent in chunks:
            if not buf:
                buf = sent
            elif len(buf) + len(sent) < 550:
                buf = buf + " " + sent
            else:
                if len(buf) > 40:
                    paras.append({"text": buf.strip()})
                buf = sent
        if buf and len(buf) > 40:
            paras.append({"text": buf.strip()})

    # Drop very short junk paras
    paras = [p for p in paras if len(p.get("text", "")) >= 40]
    return title, subtitle, paras


def total_chars(paras: list[dict]) -> int:
    return sum(len(p.get("text", "")) for p in paras)


def patch_test(test_path: Path, sections: dict[int, str], write: bool) -> dict:
    data = json.loads(test_path.read_text(encoding="utf-8"))
    report = {"file": test_path.name, "passages": []}
    reading = data.get("reading") or []
    for i, passage in enumerate(reading):
        sec_n = i + 1
        blob = sections.get(sec_n, "")
        if not blob:
            report["passages"].append({"n": sec_n, "error": "no section blob"})
            continue
        title, subtitle, paras = extract_title_and_body(blob)
        chars = total_chars(paras)
        # Keep existing title if extraction is weak
        if title and (not passage.get("title") or len(title) > 5):
            # Prefer book title already in JSON if similar length
            if not passage.get("title") or chars > 500:
                if len(title) < 120:
                    passage["title"] = title
        if subtitle and not passage.get("subtitle"):
            passage["subtitle"] = subtitle
        if not passage.get("questionRange"):
            defaults = {1: [1, 13], 2: [14, 26], 3: [27, 40]}
            passage["questionRange"] = defaults[sec_n]
        if chars >= 400:
            passage["paragraphs"] = paras
        report["passages"].append(
            {
                "n": sec_n,
                "title": passage.get("title", "")[:50],
                "chars": chars,
                "paras": len(paras),
                "labels": [p.get("label") for p in paras if p.get("label")],
            }
        )
    if write:
        test_path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    return report


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--text", required=True, help="pdftotext -layout all.txt path")
    ap.add_argument("--tests", default="", help="comma list e.g. 1,2,5 or empty=all")
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    write = args.write and not args.dry_run

    content = load_content(Path(args.text).expanduser())
    tests = split_tests(content)
    print(f"Found tests in PDF text: {sorted(tests)}")

    want = None
    if args.tests.strip():
        want = {int(x) for x in args.tests.split(",") if x.strip()}

    all_reports = []
    for n in sorted(tests):
        if want and n not in want:
            continue
        path = BOOK_DIR / f"test-{n}.json"
        if not path.exists():
            print(f"skip missing {path.name}")
            continue
        sections = split_sections(tests[n])
        rep = patch_test(path, sections, write=write)
        all_reports.append(rep)
        ok = all(p.get("chars", 0) >= 1200 for p in rep["passages"] if "error" not in p)
        status = "OK" if ok else "THIN"
        chars = "/".join(str(p.get("chars", 0)) for p in rep["passages"])
        print(f"{'WRITE' if write else 'DRY '} test-{n}: {status} chars {chars}")
        for p in rep["passages"]:
            if p.get("chars", 0) < 1200:
                print(f"   P{p['n']}: {p}")

    thin = sum(
        1
        for r in all_reports
        for p in r["passages"]
        if p.get("chars", 0) < 1200
    )
    print(f"\nDone. tests={len(all_reports)} thin_passages={thin} write={write}")
    return 0 if thin == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
