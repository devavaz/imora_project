#!/usr/bin/env python3
"""
Parse OCR text into a full Cambridge test (reading + listening + writing).
Preserves answerKey and audio URLs from existing JSON.

  python3 scripts/cambridge/parse-ocr-to-test.py \
    --book cambridge-11 --test 1 --ocr ~/ocr-work/c11-t1-full/all.txt
"""
from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def clean_ws(s: str) -> str:
    s = re.sub(r"[ \t]+", " ", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def detect_type(block: str) -> str:
    bl = block.lower()
    if "true" in bl and "false" in bl and "not given" in bl:
        return "true_false_not_given"
    if "yes" in bl and "no" in bl and "not given" in bl:
        return "yes_no_not_given"
    if "heading" in bl:
        return "matching_headings"
    if "which paragraph" in bl or ("which" in bl and "contains the following" in bl):
        return "matching_information"
    if "correct ending" in bl or "phrase from the list" in bl:
        return "matching_sentence_endings"
    if re.search(r"choose\s+(two|three)", bl):
        return "multiple_choice_multi"
    if "choose the correct letter" in bl or "choose the appropriate letter" in bl:
        return "multiple_choice"
    if "complete the summary" in bl:
        return "summary_completion"
    if "complete the table" in bl:
        return "table_completion"
    if "complete the notes" in bl or "complete the form" in bl:
        return "note_completion"
    if "complete the sentences" in bl or "complete each sentence" in bl:
        return "sentence_completion"
    if "complete the flow" in bl:
        return "flow_chart_completion"
    if "label the diagram" in bl or "label the map" in bl:
        return "diagram_labeling" if "diagram" in bl else "map_labeling"
    if "match" in bl or "classif" in bl:
        return "matching_features"
    return "short_answer"


def parse_groups(text: str, q0: int, q1: int) -> list[dict]:
    groups = []
    pat = re.compile(
        r"Questions?\s+(\d+)\s*(?:[-–—and]+\s*(\d+))?\s*\n(.*?)(?=Questions?\s+\d+|READING\s+PASSAGE|WRITING\s+TASK|SECTION\s+\d|SPEAKING|\Z)",
        re.S | re.I,
    )
    for m in pat.finditer(text):
        a, b = int(m.group(1)), int(m.group(2) or m.group(1))
        if b < q0 or a > q1:
            continue
        a, b = max(a, q0), min(b, q1)
        block = m.group(3)
        qtype = detect_type(block)
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        # drop junk OCR headers
        lines = [
            ln
            for ln in lines
            if not re.search(r"www\.|iyuce|Edit by|FEAMI|bbs\.|FLFAM", ln, re.I)
        ]
        instructions = " ".join(lines[:12])[:800]
        choices = []
        for cm in re.finditer(r"(?m)^\s*(i{1,3}|iv|vi{0,3}|ix|x)\s+(.+)$", block):
            choices.append(
                {"label": cm.group(1), "text": re.sub(r"\s+", " ", cm.group(2)).strip()}
            )
        if not choices:
            for cm in re.finditer(r"(?m)^\s*([A-J])\s{2,}(.{3,200})$", block):
                choices.append(
                    {
                        "label": cm.group(1),
                        "text": re.sub(r"\s+", " ", cm.group(2)).strip(),
                    }
                )
        items = []
        for n in range(a, b + 1):
            pm = re.search(rf"(?m)^\s*{n}\s+(.+)$", block)
            prompt = (
                re.sub(r"\s+", " ", pm.group(1)).strip() if pm else f"Question {n}"
            )
            prompt = re.sub(r"\s+(Test\s+\d|FEAMI|www\.).*$", "", prompt, flags=re.I)
            # OCR blank markers
            prompt = re.sub(r"[.…·]{2,}|u{3,}|_{2,}", "_____", prompt)
            item: dict = {"number": n, "prompt": prompt}
            if qtype == "multiple_choice":
                nm = re.search(rf"(?ms)^\s*{n}\s+(.+?)(?=^\s*\d+\s+|\Z)", block)
                if nm:
                    chunk = nm.group(1)
                    opts = []
                    for om in re.finditer(r"(?m)^\s*([A-D])\s+(.+)$", chunk):
                        opts.append(
                            {
                                "label": om.group(1),
                                "text": re.sub(r"\s+", " ", om.group(2)).strip(),
                            }
                        )
                    if opts:
                        item["options"] = opts
                        stem = re.split(r"(?m)^\s*[A-D]\s+", chunk)[0]
                        item["prompt"] = (
                            re.sub(r"\s+", " ", stem).strip() or prompt
                        )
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
        wm = re.search(r"NO MORE THAN[^\n.]+", block, re.I)
        if wm:
            g["wordLimit"] = wm.group(0).strip()
        if qtype in {
            "summary_completion",
            "note_completion",
            "table_completion",
            "flow_chart_completion",
            "diagram_labeling",
            "map_labeling",
        }:
            ctx_lines = []
            for ln in lines:
                if re.match(
                    r"^(Choose|Write|Complete|NB\b|Questions?|Do the following|Label)",
                    ln,
                    re.I,
                ):
                    continue
                if re.match(r"^\d+\s+", ln):
                    continue
                ctx_lines.append(ln)
            if ctx_lines:
                g["context"] = "\n".join(ctx_lines[:60])[:3000]
        groups.append(g)
    return groups


def extract_passages(ocr: str) -> dict[int, str]:
    # Prefer longest body per passage number
    parts = re.split(r"READING\s+PASSAGE\s+([123])\b", ocr, flags=re.I)
    by: dict[int, list[str]] = {1: [], 2: [], 3: []}
    for i in range(1, len(parts) - 1, 2):
        n = int(parts[i])
        body = parts[i + 1]
        body = re.split(r"(?i)WRITING\s+TASK|SPEAKING\b", body)[0]
        if n in by:
            by[n].append(body)
    return {n: max(lst, key=len) if lst else "" for n, lst in by.items()}


def extract_paragraphs(body: str, known_title: str | None = None) -> tuple[str, list[dict]]:
    # Labeled A-H
    matches = list(
        re.finditer(
            r"(?m)^([A-H])\s{1,4}([A-Z“\"'A-Za-z].*?)(?=^[A-H]\s{1,4}[A-Za-z“\"']|^Questions?\s+\d|\Z)",
            body,
            re.S,
        )
    )
    if len(matches) >= 3:
        paras = []
        for m in matches:
            t = re.sub(r"\s+", " ", m.group(2)).strip()
            t = re.split(r"\bQuestions?\s+\d", t)[0].strip()
            # drop website junk
            t = re.sub(r"www\.\S+|iyuce\S*|Edit by:[^\n]*", "", t, flags=re.I)
            t = re.sub(r"\s+", " ", t).strip()
            if len(t) > 80:
                paras.append({"label": m.group(1), "text": t})
        title = known_title or "Reading Passage"
        pre = body[: matches[0].start()]
        for ln in reversed([x.strip() for x in pre.splitlines() if x.strip()]):
            if re.search(
                r"Questions?|You should|Choose|Write|READING|boxes|heading|spend about|www\.|iyuce",
                ln,
                re.I,
            ):
                continue
            if 6 < len(ln) < 90:
                title = known_title or ln
                break
        if sum(len(p["text"]) for p in paras) > 1200:
            return title, paras

    # Unlabeled continuous
    text = body
    for m in re.finditer(r"(?m)^Questions?\s+\d", text):
        if m.start() > 1500:
            text = text[: m.start()]
            break
    text = re.sub(r"(?is)You should spend about 20 minutes[^\n]*\n?", "", text)
    text = re.sub(r"(?is)which are based on Reading Passage[^\n]*\n?", "", text)
    text = re.sub(r"www\.\S+|iyuce\S*|Edit by:[^\n]*|FEAMI\S*|bbs\.\S*", "", text, flags=re.I)
    lines = []
    title = known_title or "Reading Passage"
    for ln in text.splitlines():
        s = ln.strip()
        if not s:
            continue
        if re.match(
            r"^(Questions?|TRUE|FALSE|NOT GIVEN|YES|NO|In boxes|Write |Choose |Test \d|Reading\s*$|---COL---|=====)",
            s,
            re.I,
        ):
            continue
        if re.search(r"www\.|iyuce|Edit by", s, re.I):
            continue
        if known_title and s.lower().startswith(known_title.lower()[:12]):
            continue
        if not known_title and 4 < len(s) < 80 and len(s.split()) <= 10 and not re.search(r"\d{2,}", s):
            if re.match(r"^[A-Z]", s) and title == "Reading Passage":
                title = s
                continue
        lines.append(s)
    full = re.sub(r"\s+", " ", " ".join(lines)).strip()
    # sentence chunk paras
    sents = re.split(r"(?<=[.!?])\s+(?=[A-Z“\"'])", full)
    paras: list[dict] = []
    buf: list[str] = []
    n = 0
    for s in sents:
        if len(s) < 15:
            continue
        buf.append(s)
        n += len(s)
        if n > 520:
            paras.append({"text": " ".join(buf)})
            buf, n = [], 0
    if buf:
        paras.append({"text": " ".join(buf)})
    paras = [p for p in paras if len(p["text"]) > 50]
    return title, paras


def extract_listening(ocr: str) -> list[dict]:
    sections = []
    # Split by SECTION N
    parts = re.split(r"(?i)SECTION\s*([1-4])\b", ocr)
    # parts[0] preamble, then num, body, ...
    found: dict[int, str] = {}
    for i in range(1, len(parts) - 1, 2):
        num = int(parts[i])
        body = parts[i + 1]
        body = re.split(r"(?i)SECTION\s*[1-4]\b|READING\s+PASSAGE|WRITING\s+TASK", body)[0]
        if num not in found or len(body) > len(found[num]):
            found[num] = body
    for sn in (1, 2, 3, 4):
        body = found.get(sn, "")
        q0, q1 = (sn - 1) * 10 + 1, sn * 10
        groups = parse_groups(body, q0, q1)
        if not groups:
            # fallback single group
            groups = [
                {
                    "range": [q0, q1],
                    "type": "note_completion",
                    "instructions": "Complete the notes below.",
                    "items": [
                        {"number": n, "prompt": f"Question {n}"}
                        for n in range(q0, q1 + 1)
                    ],
                }
            ]
        ctx = ""
        m = re.search(
            r"(?i)((?:You will hear|Questions?\s+\d)[^\n]{8,140})", body
        )
        if m:
            ctx = re.sub(r"\s+", " ", m.group(1))[:180]
        sections.append(
            {
                "number": sn,
                "context": ctx,
                "audioUrl": "",  # filled later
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
        r"(?is)WRITING\s+TASK\s+2\s*(.*?)(?=SPEAKING|TEST\s+\d|\Z)", ocr
    )
    if m1:
        p = re.sub(r"\s+", " ", m1.group(1)).strip()
        p = re.sub(r"^You should spend about 20 minutes on this task\.\s*", "", p, flags=re.I)
        p = re.sub(r"www\.\S+|iyuce\S*|Edit by:[^.]*", "", p, flags=re.I)
        writing.append(
            {
                "number": 1,
                "recommendedTime": "20 minutes",
                "wordCount": "at least 150 words",
                "prompt": p[:900] or "Writing Task 1",
            }
        )
    else:
        writing.append(
            {
                "number": 1,
                "recommendedTime": "20 minutes",
                "wordCount": "at least 150 words",
                "prompt": "Writing Task 1",
            }
        )
    if m2:
        p = re.sub(r"\s+", " ", m2.group(1)).strip()
        p = re.sub(r"^You should spend about 40 minutes on this task\.\s*", "", p, flags=re.I)
        p = re.sub(r"www\.\S+|iyuce\S*|Edit by:[^.]*", "", p, flags=re.I)
        writing.append(
            {
                "number": 2,
                "recommendedTime": "40 minutes",
                "wordCount": "at least 250 words",
                "prompt": p[:1200] or "Writing Task 2",
            }
        )
    else:
        writing.append(
            {
                "number": 2,
                "recommendedTime": "40 minutes",
                "wordCount": "at least 250 words",
                "prompt": "Writing Task 2",
            }
        )
    return writing


def stub_pct(groups: list[dict]) -> float:
    items = [it for g in groups for it in g.get("items", [])]
    if not items:
        return 1.0
    stubs = sum(
        1
        for it in items
        if re.match(r"^Question \d+$", it.get("prompt", ""))
        or it.get("prompt", "") in ("_____", "")
    )
    return stubs / len(items)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--book", required=True)
    ap.add_argument("--test", type=int, required=True)
    ap.add_argument("--ocr", required=True)
    args = ap.parse_args()
    ocr_path = Path(args.ocr).expanduser()
    json_path = ROOT / "src/data/cambridge/books" / args.book / f"test-{args.test}.json"
    ocr = ocr_path.read_text(errors="replace")
    # strip column markers for simpler parse
    ocr = ocr.replace("---COL---", "\n")
    ocr = re.sub(r"===== PAGE \S+ =====", "\n", ocr)

    existing = json.loads(json_path.read_text()) if json_path.exists() else {
        "bookId": args.book,
        "testNumber": args.test,
        "answerKey": {"reading": {}, "listening": {}},
        "speaking": [
            {"number": 1, "topic": "General", "questions": []},
            {"number": 2, "topic": "Cue card", "cueCard": "", "questions": []},
            {"number": 3, "topic": "Discussion", "questions": []},
        ],
    }

    bodies = extract_passages(ocr)
    reading = []
    old_titles = {
        p.get("number", i + 1): p.get("title")
        for i, p in enumerate(existing.get("reading") or [])
    }
    for pnum in (1, 2, 3):
        body = bodies.get(pnum, "")
        known = old_titles.get(pnum)
        if known and (
            known.startswith("[")
            or "pending" in known.lower()
            or re.search(r"grees with|claims of", known, re.I)
        ):
            known = None
        title, paras = extract_paragraphs(body, known)
        # keep old long paras if new weak
        old = (existing.get("reading") or [None] * 3)[pnum - 1]
        neu_chars = sum(len(p.get("text", "")) for p in paras)
        old_chars = 0
        if old:
            old_chars = sum(
                len((x.get("text") if isinstance(x, dict) else str(x)) or "")
                for x in old.get("paragraphs") or []
            )
        if neu_chars < 800 and old_chars > neu_chars:
            paras = old["paragraphs"]
            title = old.get("title") or title
            neu_chars = old_chars

        if old and old.get("questionRange"):
            q0, q1 = old["questionRange"]
        else:
            m = re.search(r"Questions?\s+(\d+)\s*[-–—]\s*(\d+)", body)
            if m:
                q0, q1 = int(m.group(1)), int(m.group(2))
            else:
                q0, q1 = {1: (1, 13), 2: (14, 26), 3: (27, 40)}[pnum]

        groups = parse_groups(body, q0, q1)
        # If questions appear before passage (matching headings layout), also parse full body
        if stub_pct(groups) > 0.5:
            groups2 = parse_groups(body + "\n" + ocr, q0, q1)
            if stub_pct(groups2) < stub_pct(groups):
                groups = groups2

        # keep old groups if better
        if old and old.get("groups") and stub_pct(old["groups"]) < stub_pct(groups):
            # only if old not mostly Question N either
            if stub_pct(old["groups"]) < 0.9:
                groups = old["groups"]

        print(
            f"  P{pnum}: {title!r:.45} chars={neu_chars} groups={len(groups)} "
            f"items={sum(len(g['items']) for g in groups)} stub={stub_pct(groups):.0%}"
        )
        all_nums = [it["number"] for g in groups for it in g.get("items", [])]
        if all_nums:
            q0, q1 = min(all_nums), max(all_nums)
        reading.append(
            {
                "number": pnum,
                "title": re.sub(r"\s+", " ", title).strip(),
                "paragraphs": paras
                if paras
                else [{"text": "[Passage text incomplete]"}],
                "questionRange": [q0, q1],
                "groups": groups,
            }
        )

    listening = extract_listening(ocr)
    for i, sec in enumerate(listening):
        sec["audioUrl"] = (
            f"/cambridge/{args.book}/test-{args.test}/listening-section-{i + 1}.mp3"
        )
        old_sec = (existing.get("listening") or [None] * 4)[i]
        if old_sec and old_sec.get("groups") and stub_pct(old_sec["groups"]) < stub_pct(
            sec["groups"]
        ):
            if stub_pct(old_sec["groups"]) < 0.9:
                sec["groups"] = old_sec["groups"]
                sec["context"] = old_sec.get("context") or sec["context"]
        if old_sec and old_sec.get("transcript"):
            sec["transcript"] = old_sec["transcript"]
        if old_sec and old_sec.get("imageUrl"):
            sec["imageUrl"] = old_sec["imageUrl"]
        all_nums = [it["number"] for g in sec["groups"] for it in g.get("items", [])]
        if all_nums:
            sec["questionRange"] = [min(all_nums), max(all_nums)]
        print(
            f"  L{i + 1}: items={sum(len(g['items']) for g in sec['groups'])} "
            f"stub={stub_pct(sec['groups']):.0%} ctx={sec['context'][:50]!r}"
        )

    writing = extract_writing(ocr)
    writing[0]["imageUrl"] = (
        f"/cambridge/{args.book}/test-{args.test}/writing-task-1.png"
    )
    # keep old writing if better
    for i in range(2):
        old_w = (existing.get("writing") or [None, None])[i]
        if (
            old_w
            and len(old_w.get("prompt") or "") > len(writing[i].get("prompt") or "")
            and not old_w["prompt"].startswith("Writing Task")
        ):
            writing[i]["prompt"] = old_w["prompt"]

    out = {
        "bookId": args.book,
        "testNumber": args.test,
        "reading": reading,
        "listening": listening,
        "writing": writing,
        "speaking": existing.get("speaking")
        or [
            {"number": 1, "topic": "General questions", "questions": []},
            {"number": 2, "topic": "Cue card", "cueCard": "", "questions": []},
            {"number": 3, "topic": "Discussion", "questions": []},
        ],
        "answerKey": existing.get("answerKey")
        or {"reading": {}, "listening": {}},
    }

    json_path.parent.mkdir(parents=True, exist_ok=True)
    json_path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    print(f"✓ wrote {json_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
