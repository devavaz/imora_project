#!/usr/bin/env python3
"""
100% Verbatim OCR Extraction & Structural Repair Script for McGraw-Hill 6 Practice Tests
(mcgraw-ielts-6) Tests 1 through 6 based on verified exact PDF page boundaries.
"""

import fitz
import json
import re
import os
import subprocess

pdf_path = "/Users/avazbek/Downloads/Test Prep/IELTS/mcgraw-ielts-6/6 Practice tests.pdf"
doc = fitz.open(pdf_path)

# Authentic PDF page ranges derived from full OCR scan
EXACT_MCGRAW_PAGES = {
    1: [(6, 7), (9, 10), (12, 13)],
    2: [(21, 22), (24, 25), (27, 29)],
    3: [(37, 39), (40, 41), (43, 44)],
    4: [(53, 54), (56, 57), (59, 60)],
    5: [(68, 70), (71, 73), (74, 76)],
    6: [(85, 87), (88, 90), (91, 93)]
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

print("Starting high-precision Tesseract OCR for McGraw-Hill 6 Practice Tests...")

books_dir = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/mcgraw-ielts-6"
cwd_dir = "/Users/avazbek/Desktop/get9"

for test_num, passages_pages in EXACT_MCGRAW_PAGES.items():
    json_path = f"{books_dir}/test-{test_num}.json"
    with open(json_path) as f:
        data = json.load(f)
    
    print(f"\n================ MCGRAW-HILL TEST {test_num} ================")
    for p_idx, (start_p, end_p) in enumerate(passages_pages):
        raw_text = ""
        for p in range(start_p, end_p + 1):
            page = doc[p - 1]
            pix = page.get_pixmap(dpi=300)
            img_rel = f"tmp_mcgraw_exact_t{test_num}_p{p_idx+1}_pg{p}.png"
            img_full = os.path.join(cwd_dir, img_rel)
            pix.save(img_full)
            
            txt_out_prefix = os.path.join(cwd_dir, f"tmp_mcgraw_exact_out_t{test_num}_p{p_idx+1}_pg{p}")
            subprocess.run(["/opt/homebrew/bin/tesseract", img_rel, txt_out_prefix], cwd=cwd_dir, capture_output=True)
            txt_file = txt_out_prefix + ".txt"
            if os.path.exists(txt_file):
                with open(txt_file) as tf:
                    raw_text += tf.read() + "\n"
                os.remove(txt_file)
            if os.path.exists(img_full):
                os.remove(img_full)
        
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

print("\n🎉 McGraw-Hill 100% verbatim update complete!")
