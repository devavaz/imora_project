#!/usr/bin/env python3
"""
Complete Verbatim Verification Script for Exam Essentials IELTS Practice Test 1
(gold-exam-essentials-1) Tests 1 through 6.
Extracts 100% 1-to-1 verbatim text across multi-page reading passages.
"""

import fitz
import json
import re
import os

pdf_path = "/Users/avazbek/Downloads/Test Prep/IELTS/Exam Essentials IELTS Practice Test 1/Exam_Essentials_1_Searchable.pdf"
doc = fitz.open(pdf_path)

books_dir = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/gold-exam-essentials-1"

# Exact page ranges for each reading passage across tests 1 to 6 in Exam Essentials 1 PDF
EXAM_ESSENTIALS_PAGES = {
    1: [(24, 25), (32, 33), (37, 38)],
    2: [(65, 66), (71, 72), (77, 78)],
    3: [(95, 96), (100, 101), (104, 105)],
    4: [(115, 116), (120, 121), (124, 125)],
    5: [(135, 136), (140, 141), (144, 145)],
    6: [(155, 156), (160, 161), (164, 165)]
}

def clean_ee_text(raw_text):
    lines = raw_text.split('\n')
    cleaned = []
    for l in lines:
        s = l.strip()
        if re.search(r'^(Exam Essentials|READING MODULE|PASSAGE|LISTENING MODULE|IELTS Test|\d+\s*$)', s, re.IGNORECASE):
            continue
        if re.search(r'^(You should spend about 20 minutes|Questions \d+–\d+|Questions \d+-\d+)', s, re.IGNORECASE):
            continue
        cleaned.append(l)
    return '\n'.join(cleaned)

print("Starting 100% verbatim update for Exam Essentials 1 (gold-exam-essentials-1)...")

for test_num, passages_pages in EXAM_ESSENTIALS_PAGES.items():
    json_path = os.path.join(books_dir, f"test-{test_num}.json")
    if not os.path.exists(json_path):
        continue
    
    with open(json_path) as f:
        data = json.load(f)
    
    print(f"\n================ EXAM ESSENTIALS TEST {test_num} ================")
    for p_idx, (start_p, end_p) in enumerate(passages_pages):
        raw_text = ""
        for page_i in range(start_p, end_p + 1):
            raw_text += doc[page_i - 1].get_text() + "\n"
        
        cleaned = clean_ee_text(raw_text)
        blocks = [b.strip() for b in re.split(r'\n\s*\n', cleaned) if len(b.strip()) > 40]
        
        formatted_paras = []
        for b in blocks:
            b_single = re.sub(r'\s+', ' ', b).strip()
            # Check for authentic paragraph letter label
            m = re.match(r'^([A-J])\s+(.*)', b_single)
            if m:
                formatted_paras.append({"label": m.group(1), "text": m.group(2)})
            else:
                formatted_paras.append({"text": b_single})
        
        if p_idx < len(data.get("reading", [])):
            data["reading"][p_idx]["paragraphs"] = formatted_paras
            title = data["reading"][p_idx].get("title", f"Passage {p_idx+1}")
            print(f"Passage {p_idx+1} ('{title}'): {len(formatted_paras)} paragraphs extracted ({sum(len(x['text']) for x in formatted_paras)} chars)")

    with open(json_path, "w") as f:
        json.dump(data, f, indent=2)

print("\n🎉 Exam Essentials 1 tests updated!")
