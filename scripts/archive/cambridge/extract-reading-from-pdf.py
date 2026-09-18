#!/usr/bin/env python3
"""
Extract Cambridge IELTS Academic reading passages (+ best-effort questions)
from a PDF with a text layer, and patch existing test-N.json files.

Uses column-aware pymupdf extraction so two-column pages read correctly.

Usage:
  python3 scripts/cambridge/extract-reading-from-pdf.py \
    --book cambridge-3 \
    --pdf "/Users/avazbek/Desktop/tests/3/Cambridge IELTS 03.pdf"

  python3 scripts/cambridge/extract-reading-from-pdf.py --book cambridge-1 \
    --pdf "/Users/avazbek/Desktop/tests/1/Cambridge IELTS 01.pdf" --dry-run
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import fitz

ROOT = Path(__file__).resolve().parents[2]
BOOKS = ROOT / "src/data/cambridge/books"

# Approximate page ranges (1-indexed) for reading sections per book.
# Refined at runtime by searching for "READING PASSAGE 1" markers.
BOOK_HINTS = {
    "cambridge-1": {"tests": 4},
    "cambridge-2": {"tests": 4},
    "cambridge-3": {"tests": 4},
    "cambridge-4": {"tests": 4},
    "cambridge-18": {"tests": 4},
}


def page_text_columns(page: fitz.Page) -> str:
    blocks = page.get_text("dict")["blocks"]
    lines = []
    for b in blocks:
        if b.get("type") != 0:
            continue
        for line in b.get("lines", []):
            spans = line.get("spans", [])
            if not spans:
                continue
            text = "".join(s["text"] for s in spans).strip()
            if not text:
                continue
            x0 = min(s["bbox"][0] for s in spans)
            y0 = min(s["bbox"][1] for s in spans)
            lines.append({"text": text, "x0": x0, "y0": y0})
    if not lines:
        return page.get_text()

    mid = page.rect.width / 2
    left = [l for l in lines if l["x0"] < mid - 10]
    right = [l for l in lines if l["x0"] >= mid - 10]
    if len(right) > 5 and len(left) > 5:
        left.sort(key=lambda l: (round(l["y0"] / 3), l["x0"]))
        right.sort(key=lambda l: (round(l["y0"] / 3), l["x0"]))
        return "\n".join(l["text"] for l in left) + "\n" + "\n".join(l["text"] for l in right)
    lines.sort(key=lambda l: (round(l["y0"] / 2), l["x0"]))
    return "\n".join(l["text"] for l in lines)


def extract_all_pages(pdf: Path) -> list[str]:
    doc = fitz.open(pdf)
    pages = [page_text_columns(doc[i]) for i in range(len(doc))]
    doc.close()
    return pages


def find_passage_starts(pages: list[str]) -> list[tuple[int, int, int]]:
    """Return list of (page_idx0, test_guess, passage_num) for READING PASSAGE N."""
    hits = []
    for i, p in enumerate(pages):
        for m in re.finditer(r"READING\s+PASSAGE\s+([123])\b", p, re.I):
            hits.append((i, int(m.group(1))))
    return hits


def group_by_test(hits: list[tuple[int, int]]) -> dict[int, dict[int, int]]:
    """
    Group passage starts into tests. Academic books have 4 tests × 3 passages.
    We take consecutive P1,P2,P3 as a test.
    """
    tests: dict[int, dict[int, int]] = {}
    test_n = 0
    expect = 1
    for page_i, pnum in hits:
        if pnum == 1:
            test_n += 1
            expect = 2
            tests[test_n] = {1: page_i}
        elif test_n in tests and pnum not in tests[test_n]:
            tests[test_n][pnum] = page_i
    return tests


def slice_passage_text(pages: list[str], start: int, end: int) -> str:
    return "\n".join(pages[start:end])


def extract_title_and_paragraphs(raw: str) -> tuple[str, list[dict]]:
    """Pull title + paragraphs (labeled A/B/C… when present) from a passage blob."""
    # Drop everything before the actual body: after question preamble if any
    # Prefer text after a clear title line or first labeled paragraph

    # Labeled paragraphs A-H
    parts = re.split(r"(?m)^([A-H])\s{1,3}(?=[A-Z“\"'‘])", raw)
    if len(parts) >= 5:
        preamble = parts[0]
        title = _guess_title(preamble)
        paras = []
        for i in range(1, len(parts) - 1, 2):
            lab = parts[i]
            body = parts[i + 1]
            body = re.split(r"(?m)^Questions?\s+\d", body)[0]
            body = re.split(r"(?m)^READING\s+PASSAGE", body)[0]
            body = re.sub(r"\s+", " ", body).strip()
            body = re.sub(r"\s+\d{1,3}$", "", body)
            if len(body) > 50:
                paras.append({"label": lab, "text": body})
        if len(paras) >= 3:
            return title, paras

    # Unlabeled continuous prose
    # Remove question blocks (lines heavy with "Questions", "Choose", etc.)
    lines = raw.splitlines()
    body_start = 0
    for i, ln in enumerate(lines):
        if re.search(r"READING\s+PASSAGE", ln, re.I):
            body_start = i + 1
            continue
        if re.search(r"You should spend", ln, re.I):
            body_start = i + 1
            continue
    chunk = "\n".join(lines[body_start:])
    # If questions come first (matching headings layout), skip until substantial prose after a title
    # Find first stretch of 3+ consecutive long lines
    best_title = _guess_title(chunk)
    # Cut at next Questions / READING PASSAGE
    # Remove leading question instructions
    prose_lines = []
    started = False
    for ln in chunk.splitlines():
        s = ln.strip()
        if not s:
            if started:
                prose_lines.append("")
            continue
        if re.match(r"Questions?\s+\d", s, re.I):
            if started and len(" ".join(prose_lines)) > 800:
                break
            # questions before passage — reset
            if not started:
                prose_lines = []
                continue
            break
        if re.match(r"READING\s+PASSAGE", s, re.I):
            break
        if re.match(r"WRITING|SPEAKING", s, re.I):
            break
        # skip list-of-headings roman numerals lines early
        if not started and re.match(r"^(i{1,3}|iv|vi{0,3}|ix|x)\b", s):
            continue
        if not started and re.search(
            r"Choose|Write the|List of Headings|boxes \d|Example\b|Answer\b|You should spend",
            s,
            re.I,
        ):
            continue
        words = re.findall(r"[A-Za-z']+", s)
        if not started:
            if len(words) >= 10 or (len(words) >= 4 and s.isupper()):
                started = True
                prose_lines.append(s)
            elif best_title and s == best_title:
                continue
            elif len(words) >= 3 and len(s) < 80 and not re.search(r"\d", s):
                # possible title line
                best_title = s
            continue
        prose_lines.append(s)

    title = best_title or "Reading Passage"
    # Join lines into paragraphs on blank lines
    paras: list[dict] = []
    buf: list[str] = []
    for ln in prose_lines:
        if not ln.strip():
            if buf:
                paras.append({"text": re.sub(r"\s+", " ", " ".join(buf)).strip()})
                buf = []
            continue
        # skip title duplicate
        if ln.strip() == title:
            continue
        buf.append(ln.strip())
    if buf:
        paras.append({"text": re.sub(r"\s+", " ", " ".join(buf)).strip()})

    # Drop tiny junk paras
    paras = [p for p in paras if len(p["text"]) > 40]
    return title, paras


def _guess_title(preamble: str) -> str:
    lines = [ln.strip() for ln in preamble.splitlines() if ln.strip()]
    skip = re.compile(
        r"Questions?|You should|Choose|Write|List of|boxes|Paragraph|Example|Answer|"
        r"READING|spend about|following|headings|suitable|i{1,3}\b|iv\b|vi{0,3}\b",
        re.I,
    )
    cands = [
        ln
        for ln in lines
        if not skip.search(ln)
        and not re.fullmatch(r"[\divxlc\d\W]+", ln, re.I)
        and 5 < len(ln) < 90
    ]
    if not cands:
        return "Reading Passage"
    # Prefer Title Case / ALL CAPS near the end
    for ln in reversed(cands):
        if ln.isupper() or re.match(r"^[A-Z][A-Za-z].+", ln):
            return re.sub(r"\s+", " ", ln)
    return re.sub(r"\s+", " ", cands[-1])


def parse_groups(raw: str, q_start: int, q_end: int) -> list[dict]:
    groups = []
    pattern = re.compile(
        r"Questions?\s+(\d+)\s*(?:[-–—and]+\s*(\d+))?\s*\n(.*?)(?=Questions?\s+\d+|READING\s+PASSAGE|\Z)",
        re.S | re.I,
    )
    for m in pattern.finditer(raw):
        a = int(m.group(1))
        b = int(m.group(2) or a)
        if b < q_start or a > q_end:
            continue
        a = max(a, q_start)
        b = min(b, q_end)
        block = m.group(3).strip()
        bl = block.lower()
        qtype = "short_answer"
        if "true" in bl and "false" in bl and "not given" in bl:
            qtype = "true_false_not_given"
        elif "yes" in bl and "no" in bl and "not given" in bl:
            qtype = "yes_no_not_given"
        elif "heading" in bl:
            qtype = "matching_headings"
        elif "which paragraph" in bl or "which section" in bl:
            qtype = "matching_information"
        elif "classify" in bl:
            qtype = "matching_features"
        elif "match" in bl and ("list" in bl or "person" in bl or "name" in bl or "feature" in bl):
            qtype = "matching_features"
        elif "complete each of the following sentences" in bl or "phrase from the list" in bl:
            qtype = "matching_sentence_endings"
        elif re.search(r"choose\s+(two|three)", bl):
            qtype = "multiple_choice_multi"
        elif "choose the appropriate letter" in bl or "choose the correct letter" in bl:
            qtype = "multiple_choice"
        elif "complete the summary" in bl:
            qtype = "summary_completion"
        elif "complete the notes" in bl or "complete the form" in bl:
            qtype = "note_completion"
        elif "complete the sentences" in bl:
            qtype = "sentence_completion"
        elif "complete the table" in bl:
            qtype = "table_completion"
        elif "diagram" in bl and "label" in bl:
            qtype = "diagram_labeling"

        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        instructions = " ".join(lines[:8])[:600]

        choices = []
        for cm in re.finditer(r"(?m)^\s*(i{1,3}|iv|vi{0,3}|ix|x)\s+(.+)$", block):
            choices.append({"label": cm.group(1), "text": cm.group(2).strip()})
        if not choices:
            for cm in re.finditer(r"(?m)^\s*([A-J])\s{2,}(.{3,160})$", block):
                choices.append({"label": cm.group(1), "text": cm.group(2).strip()})

        items = []
        for n in range(a, b + 1):
            pm = re.search(rf"(?m)^\s*{n}\s+(.+)$", block)
            prompt = pm.group(1).strip() if pm else f"Question {n}"
            prompt = re.sub(r"^[.\s]+", "", prompt)
            item: dict = {"number": n, "prompt": prompt}
            if qtype == "multiple_choice":
                nm = re.search(rf"(?ms)^\s*{n}\s+(.+?)(?=^\s*\d+\s+|\Z)", block)
                if nm:
                    chunk = nm.group(1)
                    opts = []
                    for om in re.finditer(r"(?m)^\s*([A-D])\s+(.+)$", chunk):
                        opts.append({"label": om.group(1), "text": om.group(2).strip()})
                    if opts:
                        item["options"] = opts
                        item["prompt"] = re.split(r"(?m)^\s*[A-D]\s+", chunk)[0].strip() or prompt
            items.append(item)

        g: dict = {
            "range": [a, b],
            "type": qtype,
            "instructions": instructions,
            "items": items,
        }
        if choices and qtype in {
            "matching_headings",
            "matching_features",
            "matching_sentence_endings",
            "matching_information",
        }:
            g["choices"] = choices
        # word limit
        wm = re.search(r"NO MORE THAN[^\n.]+", block, re.I)
        if wm:
            g["wordLimit"] = wm.group(0).strip()
        groups.append(g)
    return groups


def infer_qrange(raw: str, pnum: int) -> tuple[int, int]:
    m = re.search(r"Questions?\s+(\d+)\s*[-–—]\s*(\d+)\s+which are based", raw, re.I)
    if m:
        return int(m.group(1)), int(m.group(2))
    defaults = {1: (1, 13), 2: (14, 26), 3: (27, 40)}
    return defaults[pnum]


def patch_book(book_id: str, pdf: Path, dry_run: bool = False) -> None:
    pages = extract_all_pages(pdf)
    hits = find_passage_starts(pages)
    tests = group_by_test(hits)
    print(f"{book_id}: {len(pages)} pages, {len(hits)} passage markers, tests={list(tests)}")

    book_dir = BOOKS / book_id
    book_dir.mkdir(parents=True, exist_ok=True)

    for test_n, pmap in sorted(tests.items()):
        if test_n > 4:
            break
        # determine end page for each passage
        starts = sorted((pn, pmap[pn]) for pn in pmap)
        # end = next passage start, or +8 pages
        ends = {}
        for i, (pn, start) in enumerate(starts):
            if i + 1 < len(starts):
                ends[pn] = starts[i + 1][1]
            else:
                # next test's P1 or +10
                next_starts = [
                    tests[t][1]
                    for t in tests
                    if t > test_n and 1 in tests[t]
                ]
                ends[pn] = min(next_starts) if next_starts else min(start + 10, len(pages))

        path = book_dir / f"test-{test_n}.json"
        if path.exists():
            data = json.loads(path.read_text())
        else:
            data = _empty_test(book_id, test_n)

        reading = []
        for pnum in (1, 2, 3):
            if pnum not in pmap:
                print(f"  T{test_n} P{pnum}: MISSING marker")
                if data.get("reading") and len(data["reading"]) >= pnum:
                    reading.append(data["reading"][pnum - 1])
                continue
            start = pmap[pnum]
            end = ends[pnum]
            raw = slice_passage_text(pages, start, end)
            title, paras = extract_title_and_paragraphs(raw)
            qs, qe = infer_qrange(raw, pnum)
            groups = parse_groups(raw, qs, qe)
            chars = sum(len(p.get("text", "")) for p in paras)

            # Prefer new paras if substantial; else keep old
            old = None
            if data.get("reading") and len(data["reading"]) >= pnum:
                old = data["reading"][pnum - 1]
                old_chars = sum(
                    len((x.get("text") if isinstance(x, dict) else str(x)) or "")
                    for x in old.get("paragraphs", [])
                )
            else:
                old_chars = 0

            if chars < 800 and old_chars > chars:
                print(f"  T{test_n} P{pnum}: keep old paras ({old_chars} chars) — new only {chars}")
                paras = old["paragraphs"]
                title = old.get("title") or title
            else:
                print(f"  T{test_n} P{pnum}: {title!r:.50} paras={len(paras)} chars={chars} groups={len(groups)}")

            if not groups and old:
                groups = old.get("groups", [])

            reading.append(
                {
                    "number": pnum,
                    "title": re.sub(r"\s+", " ", title).strip(),
                    "paragraphs": paras,
                    "questionRange": [qs, qe],
                    "groups": groups,
                }
            )

        data["bookId"] = book_id
        data["testNumber"] = test_n
        data["reading"] = reading

        # Fix audio URLs
        if "listening" in data:
            for i, sec in enumerate(data["listening"], 1):
                sec["audioUrl"] = f"/cambridge/{book_id}/test-{test_n}/listening-section-{i}.mp3"

        if dry_run:
            print(f"  [dry] would write {path}")
        else:
            path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
            print(f"  wrote {path.relative_to(ROOT)}")

    # book.json
    book_json = {
        "id": book_id,
        "title": book_id.replace("cambridge-", "Cambridge IELTS ") + " Academic",
        "publishedYear": {
            "cambridge-1": 1996,
            "cambridge-2": 2000,
            "cambridge-3": 2002,
            "cambridge-4": 2005,
            "cambridge-18": 2023,
        }.get(book_id, 2000),
        "testNumbers": sorted(
            int(p.stem.split("-")[1])
            for p in book_dir.glob("test-*.json")
        ),
    }
    # fix title casing for known
    titles = {
        "cambridge-1": ("Cambridge IELTS 1 Academic", 1996),
        "cambridge-2": ("Cambridge IELTS 2 Academic", 2000),
        "cambridge-3": ("Cambridge IELTS 3 Academic", 2002),
        "cambridge-4": ("Cambridge IELTS 4 Academic", 2005),
        "cambridge-18": ("Cambridge IELTS 18 Academic", 2023),
    }
    if book_id in titles:
        book_json["title"], book_json["publishedYear"] = titles[book_id]
    if not dry_run:
        (book_dir / "book.json").write_text(json.dumps(book_json, indent=2) + "\n")


def _empty_test(book_id: str, test_n: int) -> dict:
    return {
        "bookId": book_id,
        "testNumber": test_n,
        "reading": [],
        "listening": [
            {
                "number": i,
                "context": "",
                "audioUrl": f"/cambridge/{book_id}/test-{test_n}/listening-section-{i}.mp3",
                "transcript": "",
                "questionRange": [(i - 1) * 10 + 1, i * 10],
                "groups": [],
            }
            for i in range(1, 5)
        ],
        "writing": [],
        "speaking": [],
        "answerKey": {"reading": {}, "listening": {}},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--book", required=True)
    ap.add_argument("--pdf", required=True)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    pdf = Path(args.pdf)
    if not pdf.exists():
        sys.exit(f"PDF not found: {pdf}")
    patch_book(args.book, pdf, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
