#!/usr/bin/env python3
"""
Verbatim Extraction & Audit Script for Barron's IELTS Practice Exams 3rd Edition
(barrons-practice-exams-3) Tests 1 through 6.
"""

import fitz
import json
import re
import os

pdf_path = "/Users/avazbek/Downloads/Test Prep/IELTS/Barron's IELTS Practice Exams/Barron's Practice Exam.pdf"
doc = fitz.open(pdf_path)

books_dir = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/barrons-practice-exams-3"

BARRON_PASSAGES = {
    1: [(29, 30), (31, 33), (35, 37)],
    2: [(71, 73), (74, 76), (77, 79)],
    3: [(111, 113), (115, 117), (118, 120)],
    4: [(151, 153), (155, 157), (158, 160)],
    5: [(193, 195), (196, 198), (199, 201)],
    6: [(233, 235), (236, 238), (239, 241)]
}

def clean_barron_text(txt):
    lines = txt.split('\n')
    cleaned_lines = []
    for l in lines:
        s = l.strip()
        if re.search(r'^(Reading Passage|ACADEMIC MODULE|PRACTICE TEST|IELTS PRACTICE EXAMS|\d+\s*$)', s, re.IGNORECASE):
            continue
        if re.search(r'^(You should spend about 20 minutes|Questions \d+–\d+|Questions \d+-\d+)', s, re.IGNORECASE):
            continue
        cleaned_lines.append(l)
    return '\n'.join(cleaned_lines)

print("Starting Barron's IELTS Practice Exams verbatim verification...")

for test_num, passages_pages in BARRON_PASSAGES.items():
    json_path = os.path.join(books_dir, f"test-{test_num}.json")
    if not os.path.exists(json_path):
        continue
    
    with open(json_path) as f:
        data = json.load(f)
    
    print(f"\n================ BARRON'S TEST {test_num} ================")
    for p_idx, (start_p, end_p) in enumerate(passages_pages):
        raw_text = ""
        for page_i in range(start_p, end_p + 1):
            raw_text += doc[page_i - 1].get_text() + "\n"
        
        cleaned = clean_barron_text(raw_text)
        blocks = [b.strip() for b in re.split(r'\n\s*\n', cleaned) if len(b.strip()) > 40]
        
        # Format paragraphs
        formatted_paras = []
        for b in blocks:
            # Single line paragraph text
            b_text = re.sub(r'\s+', ' ', b).strip()
            m = re.match(r'^([A-I])\s+(.*)', b_text)
            if m:
                formatted_paras.append({"label": m.group(1), "text": m.group(2)})
            else:
                formatted_paras.append({"text": b_text})
        
        if p_idx < len(data["reading"]):
            data["reading"][p_idx]["paragraphs"] = formatted_paras
            title = data["reading"][p_idx].get("title", f"Passage {p_idx+1}")
            print(f"Passage {p_idx+1} ('{title}'): {len(formatted_paras)} paragraphs extracted")

    with open(json_path, "w") as f:
        json.dump(data, f, indent=2)

print("\n🎉 Barron's tests updated!")
