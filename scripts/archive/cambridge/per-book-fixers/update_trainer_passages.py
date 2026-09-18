#!/usr/bin/env python3
import fitz
import json
import re
import os

pdf_path = "/Users/avazbek/Downloads/Test Prep/IELTS/IELTS Trainer (Cambridge)/IELTS_Trainer_Searchable.pdf"
doc = fitz.open(pdf_path)
books_dir = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/real-ielts-trainer"

PASSAGE_PAGES = {
    1: {1: (25, 25), 2: (30, 31), 3: (36, 37)},
    2: {1: (70, 71), 2: (74, 75), 3: (79, 80)},
    3: {1: (104, 105), 2: (107, 108), 3: (111, 112)},
    4: {1: (123, 125), 2: (127, 129), 3: (131, 132)},
    5: {1: (141, 142), 2: (144, 145), 3: (148, 150)},
    6: {1: (160, 161), 2: (163, 164), 3: (167, 168)}
}

PEDAGOGICAL_PATTERNS = [
    r'Action plan',
    r'Tip!',
    r'What is Reading Passage',
    r'What does it test\?',
    r'Questions \d+–\d+',
    r'Questions \d+-\d+',
    r'You should spend about \d+ minutes',
    r'Write the correct',
    r'boxes \d+–\d+ on your answer sheet',
    r'boxes \d+-\d+ on your answer sheet',
    r'Look at the',
    r'Do the following statements agree',
    r'TRUE\s+if the statement',
    r'FALSE\s+if the statement',
    r'NOT GIVEN\s+if there is no'
]

def clean_paragraph_text(text):
    for pat in PEDAGOGICAL_PATTERNS:
        text = re.sub(pat, '', text, flags=re.IGNORECASE)
    return text.strip()

for test_num in range(1, 7):
    json_path = os.path.join(books_dir, f"test-{test_num}.json")
    if not os.path.exists(json_path):
        continue
    
    with open(json_path) as f:
        data = json.load(f)
        
    for p_idx, passage in enumerate(data.get('reading', [])):
        start_p, end_p = PASSAGE_PAGES[test_num][p_idx + 1]
        
        # Get raw text for passage
        raw_lines = []
        for page_i in range(start_p, end_p + 1):
            txt = doc[page_i - 1].get_text()
            for l in txt.split('\n'):
                l_str = l.strip()
                if not l_str:
                    continue
                # Skip page headers / footers / guides
                if re.search(r'^(Clune|Test \d|Reading Passage|Exam practice|Paper 1 Reading|\d+\s*\||\|\s*\d+)', l_str, re.IGNORECASE):
                    continue
                if any(re.search(pat, l_str, re.IGNORECASE) for pat in PEDAGOGICAL_PATTERNS):
                    continue
                raw_lines.append(l)
        
        full_text = '\n'.join(raw_lines)
        
        # Split into natural paragraphs by looking at indents or double breaks or A-I paragraph headers
        # Split on line breaks followed by capital letters or paragraph labels
        paras_raw = re.split(r'\n(?=[A-Z])', full_text)
        
        cleaned_paras = []
        current_label = None
        
        for p in paras_raw:
            p_clean = clean_paragraph_text(p)
            # Remove linebreaks within paragraph
            p_single_line = re.sub(r'\s+', ' ', p_clean).strip()
            
            if len(p_single_line) < 30: # skip remaining tiny headers or instructions
                continue
                
            m = re.match(r'^([A-I])\s+(.*)', p_single_line)
            if m:
                label = m.group(1)
                p_text = m.group(2)
                cleaned_paras.append({"label": label, "text": p_text})
            else:
                cleaned_paras.append({"text": p_single_line})
                
        # If no paragraphs were split cleanly, split long text every ~1000-1500 chars at sentence boundary
        final_paras = []
        for p in cleaned_paras:
            text = p['text']
            if len(text) > 2500:
                sentences = re.split(r'(?<=[.!?])\s+', text)
                chunk = []
                chunk_len = 0
                for s in sentences:
                    chunk.append(s)
                    chunk_len += len(s)
                    if chunk_len > 1200:
                        para_obj = {"text": ' '.join(chunk)}
                        if 'label' in p:
                            para_obj['label'] = p['label']
                        final_paras.append(para_obj)
                        chunk = []
                        chunk_len = 0
                if chunk:
                    para_obj = {"text": ' '.join(chunk)}
                    if 'label' in p:
                        para_obj['label'] = p['label']
                    final_paras.append(para_obj)
            else:
                final_paras.append(p)
                
        passage['paragraphs'] = final_paras

    with open(json_path, 'w') as f:
        json.dump(data, f, indent=2)

print("Finished cleaning contamination and splitting mega paragraphs.")
