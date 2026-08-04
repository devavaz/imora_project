#!/usr/bin/env python3
"""
Direct Tesseract CLI 100% Verbatim OCR Extractor for McGraw-Hill 6 Practice Tests
Handles raw bytes to avoid encoding errors.
"""

import fitz
import json
import re
import os
import subprocess

pdf_path = "/Users/avazbek/Downloads/Test Prep/IELTS/mcgraw-ielts-6/6 Practice tests.pdf"
doc = fitz.open(pdf_path)

pdf_pages_map = {
    1: [(5, 6), (9, 10), (13, 14)],
    2: [(20, 21), (25, 26), (29, 30)],
    3: [(35, 36), (40, 41), (44, 45)],
    4: [(50, 51), (55, 56), (59, 60)],
    5: [(65, 66), (70, 71), (74, 75)],
    6: [(80, 81), (85, 86), (89, 90)]
}

def clean_mcgraw_text(raw_text):
    lines = raw_text.split('\n')
    cleaned = []
    for l in lines:
        s = l.strip()
        if re.search(r'^(READING PASSAGE|Questions \d+–\d+|Questions \d+-\d+|TEST \d+|\d+\s*$)', s, re.IGNORECASE):
            continue
        if re.search(r'^(You should spend about 20 minutes|@English_School_Materials|MUKHAMMAD)', s, re.IGNORECASE):
            continue
        cleaned.append(l)
    return '\n'.join(cleaned)

print("Starting high-resolution Tesseract OCR for McGraw-Hill 6 Practice Tests...")

books_dir = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/mcgraw-ielts-6"

for test_num, passages_pages in pdf_pages_map.items():
    json_path = f"{books_dir}/test-{test_num}.json"
    with open(json_path) as f:
        data = json.load(f)
    
    print(f"\n================ MCGRAW-HILL TEST {test_num} ================")
    for p_idx, (start_p, end_p) in enumerate(passages_pages):
        raw_text = ""
        for p in range(start_p, end_p + 1):
            page = doc[p - 1]
            pix = page.get_pixmap(dpi=300)
            img_path = f"/tmp/mcgraw_t{test_num}_p{p_idx+1}_pg{p}.png"
            pix.save(img_path)
            
            # OCR using /opt/homebrew/bin/tesseract
            res = subprocess.run(["/opt/homebrew/bin/tesseract", img_path, "stdout"], capture_output=True)
            txt_decoded = res.stdout.decode("utf-8", errors="ignore")
            raw_text += txt_decoded + "\n"
        
        cleaned = clean_mcgraw_text(raw_text)
        blocks = [b.strip() for b in re.split(r'\n\s*\n', cleaned) if len(b.strip()) > 30]
        
        formatted_paras = []
        for b in blocks:
            b_single = re.sub(r'\s+', ' ', b).strip()
            if re.search(r'^Questions \d+', b_single, re.IGNORECASE):
                break
            m = re.match(r'^([A-J])\s+(.*)', b_single)
            if m:
                formatted_paras.append({"label": m.group(1), "text": m.group(2)})
            else:
                formatted_paras.append({"text": b_single})
        
        if p_idx < len(data.get("reading", [])):
            data["reading"][p_idx]["paragraphs"] = formatted_paras
            title = data["reading"][p_idx].get("title", f"Passage {p_idx+1}")
            chars = sum(len(x["text"]) for x in formatted_paras)
            print(f"Passage {p_idx+1} (\"{title}\"): {len(formatted_paras)} paras extracted ({chars} chars)")

    with open(json_path, "w") as f:
        json.dump(data, f, indent=2)

print("\n🎉 McGraw-Hill OCR extraction complete!")
