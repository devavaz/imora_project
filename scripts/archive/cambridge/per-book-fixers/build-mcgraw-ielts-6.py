#!/usr/bin/env python3
"""
Build mcgraw-ielts-6 test JSON from OCR (no Gemini).
Force-overwrites scaffold stubs.

  python3 scripts/cambridge/archive/build-mcgraw-ielts-6.py
  python3 scripts/cambridge/archive/build-mcgraw-ielts-6.py --test 1
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BOOK = "mcgraw-ielts-6"
OCR_DIR = Path.home() / "ocr-work" / "mcgraw-ielts-6"
OUT_DIR = ROOT / "src/data/cambridge/books" / BOOK

TIP_RE = re.compile(
    r"(?is)When you have to\s+(?:answer|complete|label|choose|write)[^\n]{0,40}"
    r"(?:\n[^\n]{0,80}){0,8}"
)


def clean(s: str) -> str:
    s = TIP_RE.sub(" ", s)
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def clean_line(s: str) -> str:
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"[&%6$]\s*(test|TEST)\s*[\d_]+", "", s)
    s = re.sub(r"\bTEST\s*[1-6]\b", "", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip(" .")
    return s


def detect_type(block: str) -> str:
    bl = block.lower()
    if "true" in bl and "false" in bl and "not given" in bl:
        return "true_false_not_given"
    if "yes" in bl and "no" in bl and "not given" in bl:
        return "yes_no_not_given"
    if "list of headings" in bl or "correct heading" in bl:
        return "matching_headings"
    if "which paragraph" in bl or "which section" in bl and "contains" in bl:
        return "matching_information"
    if "correct ending" in bl or "sentence endings" in bl:
        return "matching_sentence_endings"
    if re.search(r"choose\s+(two|three)\s+(letters?|answers?)", bl):
        return "multiple_choice_multi"
    if "choose three letters" in bl or "choose two letters" in bl:
        return "multiple_choice_multi"
    if "label the plan" in bl or "label the map" in bl:
        return "map_labeling"
    if "label the diagram" in bl or "complete the diagram" in bl:
        return "diagram_labeling"
    if "complete the flow" in bl:
        return "flow_chart_completion"
    if "complete the table" in bl:
        return "table_completion"
    if "complete the notes" in bl or "complete the form" in bl:
        return "note_completion"
    if "complete the summary" in bl:
        return "summary_completion"
    if "complete the sentences" in bl or "complete each sentence" in bl:
        return "sentence_completion"
    if "match the" in bl or "classify" in bl or "which.*statements are true" in bl:
        return "matching_features"
    if "choose the correct letter" in bl or "choose the appropriate letter" in bl:
        return "multiple_choice"
    if "answer the questions" in bl:
        return "short_answer"
    return "short_answer"


def word_limit(block: str) -> str | None:
    m = re.search(r"NO MORE THAN[^\n.]+", block, re.I)
    return m.group(0).strip() if m else None


def parse_choices_roman(block: str) -> list[dict]:
    out = []
    for m in re.finditer(
        r"(?m)^\s*(i{1,3}|iv|vi{0,3}|ix|x|xi{0,2})\s+([A-Za-z].{3,120})$", block
    ):
        out.append({"label": m.group(1), "text": clean_line(m.group(2))})
    return out


def parse_choices_letter(block: str) -> list[dict]:
    out = []
    for m in re.finditer(r"(?m)^\s*([A-J])\s{1,3}([A-Za-z(].{2,160})$", block):
        t = clean_line(m.group(2))
        if t.lower().startswith("because"):
            continue
        out.append({"label": m.group(1), "text": t})
    return out


def parse_mcq_item(n: int, chunk: str) -> dict:
    lines = [ln.strip() for ln in chunk.splitlines() if ln.strip()]
    opts = []
    stem_parts = []
    for ln in lines:
        om = re.match(r"^([A-G])[\)\.\:]?\s+(.+)$", ln)
        if om:
            opts.append({"label": om.group(1), "text": clean_line(om.group(2))})
        else:
            # strip leading number
            ln2 = re.sub(rf"^{n}\s+", "", ln)
            if not re.match(r"^[A-G][\)\.\:]?\s", ln2):
                stem_parts.append(ln2)
    prompt = clean_line(" ".join(stem_parts)) or f"Question {n}"
    item: dict = {"number": n, "prompt": prompt}
    if opts:
        item["options"] = opts
    return item


def parse_items(block: str, a: int, b: int, qtype: str) -> list[dict]:
    items = []
    # split by leading question numbers
    parts = re.split(r"(?m)(?=^\s*\d{1,2}\s+)", block)
    by_n: dict[int, str] = {}
    for part in parts:
        m = re.match(r"^\s*(\d{1,2})\s+([\s\S]+)", part)
        if not m:
            continue
        n = int(m.group(1))
        if a <= n <= b:
            by_n[n] = m.group(2)

    for n in range(a, b + 1):
        chunk = by_n.get(n, "")
        if qtype in ("multiple_choice", "multiple_choice_multi") and chunk:
            items.append(parse_mcq_item(n, chunk))
            continue
        if chunk:
            # first line / first sentence as prompt
            first = chunk.split("\n")[0]
            prompt = clean_line(re.sub(r"[.…·]{2,}|_{2,}", "_____", first))
            # blanks in sentence completions may lose underscores in OCR
            prompt = re.sub(r"\s{3,}", " _____ ", prompt)
            if not prompt or len(prompt) < 2:
                prompt = f"Question {n}"
        else:
            prompt = f"Question {n}"
        items.append({"number": n, "prompt": prompt})
    return items


def parse_groups(text: str, q0: int, q1: int) -> list[dict]:
    text = clean(text)
    groups = []
    # Prefer "Questions N-M" / "Questions N and M" blocks; skip "SECTION N Questions"
    pat = re.compile(
        r"(?im)^(?!SECTION\b)Questions?\s+(\d+)\s*(?:[-–—]|and)\s*(\d+)\s*$"
        r"|^Questions?\s+(\d+)\s*(?:[-–—]|and)\s*(\d+)\s*\n",
    )
    # simpler: find all Questions N-M then take until next
    starts = list(
        re.finditer(
            r"(?im)(?:^|\n)\s*Questions?\s+(\d+)\s*(?:[-–—]|and)\s*(\d+)\s*(?:\n|$)",
            text,
        )
    )
    # also single "Questions N and N+1"
    if not starts:
        starts = list(
            re.finditer(
                r"(?im)(?:^|\n)\s*Questions?\s+(\d+)\s+and\s+(\d+)\s*(?:\n|$)",
                text,
            )
        )

    for i, m in enumerate(starts):
        a, b = int(m.group(1)), int(m.group(2))
        if b < a:
            a, b = b, a
        if b < q0 or a > q1:
            continue
        a, b = max(a, q0), min(b, q1)
        end = starts[i + 1].start() if i + 1 < len(starts) else len(text)
        block = text[m.end() : end]
        # cut at major section boundaries inside block
        block = re.split(
            r"(?i)\n(?:READING\s+PASSAGE|WRITING\s+TASK|SECTION\s+[1-4]\b|SPEAKING\b)",
            block,
        )[0]
        qtype = detect_type(block)
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        # instructions: leading non-question lines
        instr_lines = []
        for ln in lines:
            if re.match(r"^\d{1,2}\s+", ln):
                break
            if re.match(r"^(List of Headings|Example)\b", ln, re.I):
                instr_lines.append(ln)
                continue
            instr_lines.append(ln)
            if len(" ".join(instr_lines)) > 400:
                break
        instructions = clean_line(" ".join(instr_lines[:15]))[:600] or "Answer the questions."
        items = parse_items(block, a, b, qtype)
        g: dict = {
            "range": [a, b],
            "type": qtype,
            "instructions": instructions,
            "items": items,
        }
        wl = word_limit(block)
        if wl:
            g["wordLimit"] = wl

        if qtype == "matching_headings":
            ch = parse_choices_roman(block)
            if ch:
                g["choices"] = ch
        elif qtype in (
            "matching_features",
            "matching_sentence_endings",
            "matching_information",
            "multiple_choice_multi",
        ):
            ch = parse_choices_letter(block)
            if ch:
                g["choices"] = ch

        if qtype in (
            "summary_completion",
            "note_completion",
            "table_completion",
            "flow_chart_completion",
            "diagram_labeling",
            "map_labeling",
        ):
            ctx_lines = []
            for ln in lines:
                if re.match(
                    r"^(Choose|Write|Complete|NB\b|Questions?|Do the following|"
                    r"Label|Answer the|Which THREE|Match|Classify)",
                    ln,
                    re.I,
                ):
                    continue
                if re.match(r"^\d{1,2}\s+", ln) and qtype not in (
                    "note_completion",
                    "table_completion",
                    "flow_chart_completion",
                    "summary_completion",
                ):
                    continue
                ctx_lines.append(ln)
            # Build labeled context with blanks
            ctx = "\n".join(ctx_lines[:80])
            # Ensure numbered blanks appear as N_____
            for n in range(a, b + 1):
                if re.search(rf"(?m)^\s*{n}\b", ctx) or f"{n}_____" in ctx:
                    continue
            # Prefer item prompts embedded as labeled skeleton when thin context
            if len(ctx) < 40:
                skeleton = []
                for it in items:
                    p = it["prompt"]
                    if "_____" not in p and qtype.endswith("completion"):
                        p = f"{it['number']}_____ {p}" if not p.startswith(str(it["number"])) else p
                    skeleton.append(p if re.match(rf"^{it['number']}", p) else f"{it['number']}_____ {p}")
                ctx = "\n".join(skeleton)
            else:
                # normalize blanks
                ctx = re.sub(r"_{2,}|…{2,}|\.{3,}", "_____", ctx)
                for n in range(a, b + 1):
                    ctx = re.sub(
                        rf"(?m)^(\s*){n}(\s+)(?!_____)",
                        rf"\g<1>{n}_____\g<2>",
                        ctx,
                    )
            g["context"] = ctx[:4000]

        groups.append(g)

    # Fill gaps so every number q0..q1 is covered
    covered: set[int] = set()
    for g in groups:
        for n in range(g["range"][0], g["range"][1] + 1):
            covered.add(n)
    missing = [n for n in range(q0, q1 + 1) if n not in covered]
    if missing:
        # try line-based single questions
        for n in missing:
            m = re.search(rf"(?m)^\s*{n}\s+(.+)$", text)
            prompt = clean_line(m.group(1)) if m else f"Question {n}"
            groups.append(
                {
                    "range": [n, n],
                    "type": "short_answer",
                    "instructions": "Answer the question.",
                    "items": [{"number": n, "prompt": prompt}],
                }
            )
        groups.sort(key=lambda g: g["range"][0])

    # Merge adjacent singles of same type into contiguous ranges? keep as-is for accuracy
    # Deduplicate overlapping ranges (keep first)
    used: set[int] = set()
    final = []
    for g in groups:
        nums = [n for n in range(g["range"][0], g["range"][1] + 1) if n not in used]
        if not nums:
            continue
        if nums != list(range(g["range"][0], g["range"][1] + 1)):
            g = dict(g)
            g["range"] = [min(nums), max(nums)]
            g["items"] = [it for it in g["items"] if it["number"] in set(nums)]
        for n in range(g["range"][0], g["range"][1] + 1):
            used.add(n)
        final.append(g)
    return final


def extract_passages(ocr: str) -> dict[int, str]:
    parts = re.split(r"(?i)READING\s+PASSAGE\s+([123])\b", ocr)
    by: dict[int, list[str]] = {1: [], 2: [], 3: []}
    for i in range(1, len(parts) - 1, 2):
        n = int(parts[i])
        body = parts[i + 1]
        body = re.split(r"(?im)^WRITING\s+TASK|^SPEAKING\b|^READING\s+PASSAGE\s+[123]\b", body)[0]
        by[n].append(body)
    return {n: max(lst, key=len) if lst else "" for n, lst in by.items()}


def extract_paragraphs(body: str) -> tuple[str, list[dict]]:
    body = clean(body)
    # Title: first strong line after instructions
    title = "Reading Passage"
    title_m = re.search(
        r"(?im)^(?:You should spend[^\n]*\n)?(?:Questions?[^\n]*\n)?"
        r"([A-Z][A-Za-z0-9'’,\- ]{4,80})\s*$",
        body[:800],
    )
    # better: look for title-like line before para A or long prose
    for ln in body.splitlines()[:25]:
        s = ln.strip()
        if not s or len(s) < 5 or len(s) > 90:
            continue
        if re.search(
            r"You should|Questions?|based on Reading|Write |Choose |TRUE|FALSE|boxes",
            s,
            re.I,
        ):
            continue
        if re.match(r"^[A-H]\s{1,4}\S", s):
            break
        if re.match(r"^[A-Z]", s) and not re.match(r"^(READING|TEST|SECTION)\b", s):
            title = clean_line(s)
            break

    # Labeled A–H paragraphs
    matches = list(
        re.finditer(
            r"(?ms)^([A-H])\s{1,4}([A-Z“\"'‘].+?)(?=^[A-H]\s{1,4}[A-Za-z“\"'‘]|^Questions?\s+\d|\Z)",
            body,
        )
    )
    paras: list[dict] = []
    if len(matches) >= 3:
        for m in matches:
            t = re.sub(r"\s+", " ", m.group(2)).strip()
            t = re.split(r"\bQuestions?\s+\d", t)[0].strip()
            t = re.sub(r"www\.\S+", "", t)
            t = re.sub(r"\s+", " ", t).strip()
            if len(t) > 60:
                paras.append({"label": m.group(1), "text": t})
        if sum(len(p["text"]) for p in paras) >= 1000:
            return title, paras

    # Continuous prose until Questions
    text = body
    for m in re.finditer(r"(?m)^Questions?\s+\d", text):
        if m.start() > 800:
            text = text[: m.start()]
            break
    text = re.sub(r"(?is)You should spend about 20 minutes[^\n]*\n?", "", text)
    text = re.sub(r"(?is)which are based on Reading Passage[^\n]*\n?", "", text)
    lines = []
    for ln in text.splitlines():
        s = ln.strip()
        if not s:
            continue
        if re.match(
            r"^(Questions?\b|TRUE\b|FALSE\b|NOT\s+GIVEN\b|YES\b|NO\b|In\s+boxes\b|Write\b|Choose\b|Test\s+\d|READING\s*$)",
            s,
            re.I,
        ):
            continue
        if s == title:
            continue
        lines.append(s)
    full = re.sub(r"\s+", " ", " ".join(lines)).strip()
    # drop title if embedded at start
    if full.lower().startswith(title.lower()):
        full = full[len(title) :].strip()
    sents = re.split(r"(?<=[.!?])\s+(?=[A-Z“\"'‘])", full)
    paras = []
    buf: list[str] = []
    n = 0
    for s in sents:
        if len(s) < 12:
            continue
        buf.append(s)
        n += len(s)
        if n > 480:
            paras.append({"text": " ".join(buf)})
            buf, n = [], 0
    if buf:
        paras.append({"text": " ".join(buf)})
    paras = [p for p in paras if len(p["text"]) > 40]
    return title, paras


def extract_listening(ocr: str) -> list[dict]:
    ocr = clean(ocr)
    # only the listening portion (before reading section header — not the word "reading" in stems)
    listen_part = re.split(
        r"(?im)^(?:\s*[bB]?\s*)?READING(?:\s+PASSAGE)?\s*$|READING\s+PASSAGE\s+1\b",
        ocr,
        maxsplit=1,
    )[0]
    # fallback: first READING PASSAGE marker
    if len(listen_part) < 500:
        listen_part = re.split(r"(?i)READING\s+PASSAGE\s+1\b", ocr, maxsplit=1)[0]
    parts = re.split(r"(?i)SECTION\s*([1-4])\b", listen_part)
    found: dict[int, str] = {}
    for i in range(1, len(parts) - 1, 2):
        num = int(parts[i])
        body = parts[i + 1]
        body = re.split(r"(?i)SECTION\s*[1-4]\b", body)[0]
        if num not in found or len(body) > len(found[num]):
            found[num] = body

    sections = []
    for sn in (1, 2, 3, 4):
        body = found.get(sn, "")
        q0, q1 = (sn - 1) * 10 + 1, sn * 10
        groups = parse_groups(body, q0, q1)
        if not groups:
            groups = [
                {
                    "range": [q0, q1],
                    "type": "note_completion",
                    "instructions": "Complete the notes below.",
                    "context": "\n".join(f"{n}_____" for n in range(q0, q1 + 1)),
                    "items": [
                        {"number": n, "prompt": f"Item {n}"}
                        for n in range(q0, q1 + 1)
                    ],
                }
            ]
        # context line for section
        ctx = f"Listening Section {sn}"
        m = re.search(r"(?i)Questions?\s+\d+[^\n]{0,40}", body)
        if m:
            ctx = clean_line(m.group(0))[:120]
        sections.append(
            {
                "number": sn,
                "context": ctx,
                "audioUrl": "",
                "transcript": "",
                "questionRange": [q0, q1],
                "groups": groups,
            }
        )
    return sections


def extract_writing(ocr: str) -> list[dict]:
    writing = []
    m1 = re.search(
        r"(?is)WRITING\s+TASK\s+1\s*(.*?)(?=WRITING\s+TASK\s+2|SPEAKING|\Z)", ocr
    )
    m2 = re.search(
        r"(?is)WRITING\s+TASK\s+2\s*(.*?)(?=SPEAKING|TEST\s+\d|LISTENING|\Z)", ocr
    )
    for i, m in enumerate((m1, m2), start=1):
        if m:
            p = re.sub(r"\s+", " ", m.group(1)).strip()
            p = re.sub(
                r"^You should spend about \d+ minutes on this task\.\s*",
                "",
                p,
                flags=re.I,
            )
            p = re.sub(r"Write about the following topic:\s*", "", p, flags=re.I)
            p = re.sub(
                r"Give reasons for your answer[^.]*\.\s*", "", p, flags=re.I
            )
            p = re.sub(
                r"Write at least \d+ words\..*$", "", p, flags=re.I
            )
            p = re.sub(r"When discussing causes[^.]*", "", p, flags=re.I)
            p = clean_line(p)[:1000]
        else:
            p = f"Writing Task {i}"
        writing.append(
            {
                "number": i,
                "recommendedTime": "20 minutes" if i == 1 else "40 minutes",
                "wordCount": "at least 150 words" if i == 1 else "at least 250 words",
                "prompt": p or f"Writing Task {i}",
            }
        )
    return writing


# ── Answer key parsing ──────────────────────────────────────────────────────

def normalize_answer(raw: str) -> str | list[str]:
    raw = raw.strip()
    raw = re.sub(r"\s+", " ", raw)
    # drop "because..." explanations
    raw = re.split(r"\s+because\b", raw, maxsplit=1, flags=re.I)[0].strip()
    raw = re.sub(r"^[\"'‘’]+|[\"'‘’]+$", "", raw)
    # slash / OR alternatives
    if re.search(r"\s+OR\s+", raw, re.I):
        parts = [p.strip() for p in re.split(r"\s+OR\s+", raw, flags=re.I) if p.strip()]
        return parts if len(parts) > 1 else (parts[0] if parts else raw)
    if "/" in raw and not re.match(r"^[A-G]/?$", raw.replace("/", "").replace(" ", "")):
        # e.g. 8,000/8000/eight thousand
        parts = [p.strip() for p in raw.split("/") if p.strip()]
        # filter very long explanation fragments
        parts = [p for p in parts if len(p) < 60]
        if len(parts) > 1:
            return parts
    # multi-letter answers like B C / "14-16 (in any order) B ..."
    return raw


def parse_answer_block(block: str) -> dict[str, str | list[str]]:
    """Parse a listening or reading answer section into {num: answer}."""
    answers: dict[str, str | list[str]] = {}
    # multi-select ranges: "14-16 (in any order)" then letters
    multi = re.search(
        r"(\d+)\s*[-–—]\s*(\d+)\s*\(in any order\)\s*(.*?)(?=\n\s*\d{1,2}\s|\Z)",
        block,
        re.S | re.I,
    )
    # line-based: "1 A ..." or "1 barbecue"
    for m in re.finditer(
        r"(?m)^\s*(\d{1,2})\s+([A-G](?:\s*[/,]\s*[A-G])?|[^\n]{1,80})",
        block,
    ):
        n = m.group(1)
        rest = m.group(2).strip()
        # skip pure explanation starts
        if rest.lower().startswith("because"):
            continue
        # letter-only with optional multi
        lm = re.match(r"^([A-G])(?:\s*[/,]\s*([A-G]))?\b", rest)
        if lm and (
            len(rest) < 3
            or rest[1:2] in " \t/,"
            or rest.lower().startswith(lm.group(1).lower() + " because")
            or re.match(r"^[A-G]\s*$", rest)
        ):
            if lm.group(2):
                answers[n] = [lm.group(1), lm.group(2)]
            else:
                # might be "A because..."
                if re.match(r"^[A-G]\b", rest):
                    answers[n] = rest[0]
                else:
                    answers[n] = normalize_answer(rest)
            continue
        # TRUE/FALSE/NOT GIVEN / YES/NO
        tf = re.match(
            r"^(TRUE|FALSE|NOT\s*GIVEN|YES|NO)\b",
            rest,
            re.I,
        )
        if tf:
            val = re.sub(r"\s+", " ", tf.group(1).upper().replace(" ", " "))
            if "NOT" in val:
                val = "NOT GIVEN"
            answers[n] = val
            continue
        # roman numerals for headings
        rom = re.match(r"^(x?i{0,3}v?i{0,3}x?)\b", rest, re.I)
        if rom and len(rom.group(1)) <= 4 and re.match(r"^[ivx]+$", rom.group(1), re.I):
            answers[n] = rom.group(1).lower()
            continue
        answers[n] = normalize_answer(rest)

    # multi-answer blocks like 14-16
    for m in re.finditer(
        r"(?is)(\d+)\s*[-–—]\s*(\d+)\s*\(in any order\)\s*((?:[A-H]\s*.*?\n?)+)",
        block,
    ):
        a, b = int(m.group(1)), int(m.group(2))
        letters = re.findall(r"\b([A-H])\b(?=\s+because|\s*$|\s+[A-Z])", m.group(3))
        if not letters:
            letters = re.findall(r"(?m)^([A-H])\b", m.group(3))
        if letters and b - a + 1 == len(letters):
            for i, n in enumerate(range(a, b + 1)):
                answers[str(n)] = letters[i]
        elif letters:
            # store as multi on first number for choose-three style reading
            for i, n in enumerate(range(a, min(b, a + len(letters) - 1) + 1)):
                if i < len(letters):
                    answers[str(n)] = letters[i]

    return answers


def parse_all_answers(text: str) -> dict[int, dict]:
    """Return {test_num: {listening: {}, reading: {}}}."""
    text = re.sub(r"===== PAGE \S+ =====", "\n", text)
    # Split by TEST N headers in answer key
    parts = re.split(r"(?i)(?:^|\n)\s*TEST\s*([1-6])\b", text)
    out: dict[int, dict] = {}
    # parts[0] preamble; then num, body, num, body...
    # Also handle interleaved two-column layout where TEST N appears mid-stream

    # Alternative strategy: for each test, find LISTENING...READING blocks
    for t in range(1, 7):
        # Find region for this test in answer key
        # Prefer explicit "TEST N" followed by LISTENING
        m = re.search(
            rf"(?is)(?:TEST\s*{t}\b[^\n]{{0,40}}\n)?\s*LISTENING\b(.*?)(?=(?:TEST\s*{t+1}\b)|(?:TEST\s*{t}\b.*?READING)|(?:\Z))",
            text,
        )
        # simpler chunk: from "TEST t" or listening marker to next test
        chunk = ""
        mm = re.search(rf"(?is)TEST\s*{t}\b(.*?)(?=TEST\s*{t+1}\b|\Z)", text)
        if mm:
            chunk = mm.group(1)
        if len(chunk) < 200:
            # try SECTION markers with TEST t_0N
            mm = re.search(
                rf"(?is)(?:TEST\s*{t}[_\s.]|test\s*{t}[_\s.]).*?(?=TEST\s*{t+1}\b|\Z)",
                text,
            )
            if mm and len(mm.group(0)) > len(chunk):
                chunk = mm.group(0)

        out[t] = {"listening": {}, "reading": {}}
        if not chunk:
            continue

        # Split listening / reading
        lm = re.search(r"(?is)\bLISTENING\b(.*?)(?=\bREADING\b|\Z)", chunk)
        rm = re.search(r"(?is)\bREADING\b(.*?)(?=\bLISTENING\b|\bTEST\s*\d|\Z)", chunk)
        # Also answers may start without headers - section based
        if lm:
            L = parse_answer_block(lm.group(1))
            out[t]["listening"].update(L)
        if rm:
            R = parse_answer_block(rm.group(1))
            out[t]["reading"].update(R)

        # Section-based listening answers even without LISTENING header
        for sec_m in re.finditer(
            r"(?is)SECTION\s*([1-4])\s*Questions?\s*(\d+)\s*[-–—]\s*(\d+)\s*(.*?)(?=SECTION\s*[1-4]|READING\b|\Z)",
            chunk,
        ):
            block = sec_m.group(0)
            L = parse_answer_block(block)
            out[t]["listening"].update(L)

        for rp in re.finditer(
            r"(?is)READING\s+PASSAGE\s*([123])\s*(.*?)(?=READING\s+PASSAGE|LISTENING\b|TEST\s*\d|SECTION\s*[1-4]|\Z)",
            chunk,
        ):
            R = parse_answer_block(rp.group(2))
            out[t]["reading"].update(R)

    return out


def build_test(test_n: int, ocr: str, answers: dict) -> dict:
    bodies = extract_passages(ocr)
    reading = []
    defaults = {1: (1, 13), 2: (14, 26), 3: (27, 40)}
    # Test 4 has unusual ranges in OCR (15-27, 28-40) — detect from text
    for pnum in (1, 2, 3):
        body = bodies.get(pnum, "")
        title, paras = extract_paragraphs(body)
        m = re.search(r"Questions?\s+(\d+)\s*[-–—]\s*(\d+)", body)
        if m:
            q0, q1 = int(m.group(1)), int(m.group(2))
        else:
            q0, q1 = defaults[pnum]
        groups = parse_groups(body, q0, q1)
        # also search after-passage questions that appear after body cut
        # include full ocr segment for this passage's questions
        if sum(len(g["items"]) for g in groups) < (q1 - q0 + 1):
            # wider search: from this passage header to next
            groups2 = parse_groups(body + "\n" + ocr, q0, q1)
            if sum(len(g["items"]) for g in groups2) > sum(len(g["items"]) for g in groups):
                groups = groups2
        # ensure full coverage
        covered = {it["number"] for g in groups for it in g["items"]}
        for n in range(q0, q1 + 1):
            if n not in covered:
                groups.append(
                    {
                        "range": [n, n],
                        "type": "short_answer",
                        "instructions": "Answer the question.",
                        "items": [{"number": n, "prompt": f"Question {n}"}],
                    }
                )
        groups.sort(key=lambda g: g["range"][0])
        reading.append(
            {
                "number": pnum,
                "title": title if title and title != "MISSING" else f"Reading Passage {pnum}",
                "paragraphs": paras if paras else [{"text": "[Passage incomplete]"}],
                "questionRange": [q0, q1],
                "groups": groups,
            }
        )

    listening = extract_listening(ocr)
    for i, sec in enumerate(listening):
        sec["audioUrl"] = f"/cambridge/{BOOK}/test-{test_n}/listening-section-{i + 1}.mp3"
        sec["transcript"] = ""

    writing = extract_writing(ocr)
    writing[0]["imageUrl"] = f"/cambridge/{BOOK}/test-{test_n}/writing-task-1.png"

    # speaking not in this book
    speaking = [
        {"number": 1, "topic": "Not included in this book", "questions": []},
        {"number": 2, "topic": "Not included in this book", "cueCard": "", "questions": []},
        {"number": 3, "topic": "Not included in this book", "questions": []},
    ]

    ak = answers.get(test_n, {})
    reading_ak = {str(i): ak.get("reading", {}).get(str(i), "MISSING") for i in range(1, 41)}
    listening_ak = {str(i): ak.get("listening", {}).get(str(i), "MISSING") for i in range(1, 41)}
    # fill from ak if keys are int
    for k, v in (ak.get("reading") or {}).items():
        reading_ak[str(k)] = v
    for k, v in (ak.get("listening") or {}).items():
        listening_ak[str(k)] = v

    return {
        "bookId": BOOK,
        "testNumber": test_n,
        "reading": reading,
        "listening": listening,
        "writing": writing,
        "speaking": speaking,
        "answerKey": {"reading": reading_ak, "listening": listening_ak},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--test", type=int)
    args = ap.parse_args()

    ans_text = (OCR_DIR / "test-answers.txt").read_text(errors="replace")
    answers = parse_all_answers(ans_text)
    print("Answer coverage:")
    for t in range(1, 7):
        L = sum(1 for v in answers.get(t, {}).get("listening", {}).values() if v and v != "MISSING")
        R = sum(1 for v in answers.get(t, {}).get("reading", {}).values() if v and v != "MISSING")
        print(f"  Test {t}: L={L}/40 R={R}/40")

    tests = [args.test] if args.test else list(range(1, 7))
    for t in tests:
        ocr = (OCR_DIR / f"test-{t}.txt").read_text(errors="replace")
        data = build_test(t, ocr, answers)
        # stats
        rchars = [
            sum(len(p.get("text", "")) for p in passg["paragraphs"])
            for passg in data["reading"]
        ]
        lstub = 0
        ltotal = 0
        for sec in data["listening"]:
            for g in sec["groups"]:
                for it in g["items"]:
                    ltotal += 1
                    if re.match(r"^(Question|Item|note|item)\s*\d+$", it["prompt"], re.I):
                        lstub += 1
        path = OUT_DIR / f"test-{t}.json"
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
        Lmiss = sum(1 for v in data["answerKey"]["listening"].values() if v == "MISSING")
        Rmiss = sum(1 for v in data["answerKey"]["reading"].values() if v == "MISSING")
        print(
            f"✓ test-{t}.json  passages={rchars}  L stub={lstub}/{ltotal}  "
            f"answers missing L={Lmiss} R={Rmiss}"
        )


if __name__ == "__main__":
    main()
