#!/usr/bin/env python3
"""Fix Cambridge 1 reading passage paragraphs — extracts from text-layer PDF."""
import pymupdf, re, json, sys

PDF = '/Users/avazbek/Desktop/tests/1/Cambridge IELTS 01.pdf'
DATA = '/Users/avazbek/Desktop/get9/src/data/cambridge/books/cambridge-1'

doc = pymupdf.open(PDF)

PASSAGE_PAGES = {
    (1,1): (25, 26), (1,2): (29, 30), (1,3): (33, 34),
    (2,1): (45, 46), (2,2): (49, 50), (2,3): (53, 54),
    (3,1): (65, 66), (3,2): (69, 70), (3,3): (73, 74),
    (4,1): (85, 86), (4,2): (89, 90), (4,3): (92, 93),
}

JUNK_RE = re.compile('|'.join([
    r'^Practice Test', r'^READING', r'^You should spend', r'^Reading$',
    r'^Rreading$', r'^\d+$', r'^www\.', r'^Complete the', r'^Answer the',
    r'^Look at the', r'^Choose your', r'^NB There are', r'^Write ONE WORD',
    r'^Write NO MORE', r'^List of Words', r'^List of Headings',
    r'^List of Phrases', r'^Types of Match', r'^NOTES$', r'^Example',
    r'^[A-H]$', r'has \d+ paragraphs', r'^\d+\s+Paragraph [A-H]',
    r'^Do the following', r'^YES if the', r'^NO if the', r'^NOT GIVEN if',
    r'^[ivx]+\s+[A-Z].+[ivx]+\s+[A-Z]', r'^WRITING', r'^SPEAKING',
    r'^CANDIDATES', r'^INTERVIEWERS', r'^\d+\s+[A-H]\s',
    r'Questions \d+-\d+', r'^Questions \d',
    r'^[-%%\d,\s]{4,}$',
    r'\.\.\.\s*\(\d+\)\s*\.\.\.',
    r'^These questions are based',
    r'^In paragraphs [A-H] to [A-H]',
    r'^Adapted from', r'^Hives for Hire', r'^National Geographic',
    r'^\d+\s+[A-Z][a-z].{10,}[A-Z][a-z]',
    r'^Ruth Coleman',
    r'^THAN THREE WORDS',
    r'^\d+s\s+[-–]',  # timeline lines like "1980s - ..."
    r'^Reprinted with permission',
]), re.IGNORECASE)

QSTART_RE = re.compile('|'.join([
    r'Passage\s+\d+\s+has\s+\d+\s+paragraph',
    r'^\d+\s+Paragraph\s+[A-H]',
    r'^[ivx]+\s+The\s', r'^i\s+[A-Z].*ii\s+[A-Z]',
    r'^List of Headings', r'^Do the following statements',
    r'^YES if the statement',
]), re.IGNORECASE)

def clean(t):
    t = re.sub(r'\b([A-Za-z] ){3,}[A-Za-z]\b', lambda m: m.group(0).replace(' ',''), t)
    t = re.sub(r'\s+', ' ', t).strip()
    return t

def is_junk(t):
    t = t.strip()
    return len(t) < 3 or bool(JUNK_RE.search(t))

def is_qstart(t):
    return bool(QSTART_RE.search(t.strip()))

def is_label(t):
    return bool(re.match(r'^([A-H])\s{1,4}[A-Z]', t.strip()))

def extract_block_paragraphs(block_dict):
    """Split a single PDF block into paragraphs using line-gap detection.

    In Cambridge 1 two-column layout: lines within a paragraph OVERLAP
    (y0_next < y1_prev → gap < 0). Between paragraphs there is a small
    positive gap (y0_next - y1_prev > 0). So: any positive gap = new paragraph.
    """
    lines = block_dict.get('lines', [])
    if not lines:
        return []

    paras = []
    current = []
    prev_y1 = None
    for line in lines:
        y0 = line['bbox'][1]
        y1 = line['bbox'][3]
        text = clean(''.join(s['text'] for s in line.get('spans', [])).strip())
        text = re.sub(r'[^\x20-\x7e]', '', text).strip()
        if not text:
            prev_y1 = y1
            continue
        # Any positive gap between this line top and previous line bottom = para break
        if prev_y1 is not None and (y0 - prev_y1) > 0:
            if current:
                paras.append(' '.join(current))
                current = []
        current.append(text)
        prev_y1 = y1
    if current:
        paras.append(' '.join(current))
    return paras

def get_passage_paragraphs(test_num, pass_num):
    start_pg, end_pg = PASSAGE_PAGES[(test_num, pass_num)]
    pg0 = doc[start_pg]
    mid = pg0.rect.width / 2

    # Collect ALL text block paragraphs in reading order:
    # sort blocks by (col, y0) within each page, left col → right col
    raw_blocks = []
    stop = False
    for pg_i in range(start_pg, end_pg + 1):
        if stop:
            break
        pg = doc[pg_i]
        d = pg.get_text('dict')
        page_blocks = []
        for block in d['blocks']:
            if block['type'] != 0:
                continue
            bx0 = block['bbox'][0]
            by0 = block['bbox'][1]
            col = 1 if bx0 >= mid else 0
            page_blocks.append((col, by0, block))
        page_blocks.sort(key=lambda x: (x[0], x[1]))
        for col, by0, block in page_blocks:
            raw_blocks.append((col, by0, block, pg_i))

    # Extract paragraphs from each block; filter junk
    all_chunks = []  # list of (text, is_para_start)
    stop = False
    for col, by0, block, pg_i in raw_blocks:
        if stop:
            break
        block_paras = extract_block_paragraphs(block)
        filtered = []
        for p in block_paras:
            if is_qstart(p):
                stop = True
                break
            if not is_junk(p) and len(p) > 5:
                filtered.append(p)
        if stop:
            break
        all_chunks.extend(filtered)

    return all_chunks

def chunks_to_paragraphs(chunks):
    if not chunks:
        return []

    chunks = list(chunks)

    # Detect labeled passages
    label_count = sum(1 for c in chunks if is_label(c))
    is_labeled = label_count >= 3

    # Remove ALL-CAPS section title chunk (e.g., "ARCHITECTURE Reaching for the Sky")
    # If stripping leaves ≤15c fragment, drop the whole chunk; otherwise keep the remainder
    if not is_labeled and chunks and re.match(r'^[A-Z]{4,}', chunks[0]):
        cleaned = re.sub(
            r'^[A-Z]{4,}(?:\s+\w+){0,4}\s+(?=[A-Z][a-z])',
            '',
            chunks[0]
        ).strip()
        if len(cleaned) > 15:
            chunks[0] = cleaned
        else:
            chunks = chunks[1:]  # title was its own chunk; remove it

    paragraphs = []

    if is_labeled:
        current = ''
        for c in chunks:
            if is_label(c):
                if current.strip():
                    paragraphs.append(current.strip())
                current = c
            else:
                if current:
                    current += ' ' + c
                else:
                    current = c
        if current.strip():
            paragraphs.append(current.strip())
    else:
        # Each chunk is already a paragraph (from line-gap detection within blocks)
        # Merge cross-block continuations: always merge if chunk starts lowercase
        # (PDF often splits one paragraph across two blocks mid-sentence)
        current = ''
        for c in chunks:
            if not current:
                current = c
            elif c[0].islower() or (not re.search(r'[.!?]\s*$', current) and len(c) < 80):
                current += ' ' + c
            else:
                paragraphs.append(current.strip())
                current = c
        if current.strip():
            paragraphs.append(current.strip())

    # Filter: skip title (first short chunk without period), junk paras
    result = []
    skipped = False
    for p in paragraphs:
        if not skipped:
            has_allcaps = bool(re.search(r'\b[A-Z]{5,}\b', p))
            if (len(p) < 150 and not re.search(r'[.!?]', p)) or \
               (len(p) < 160 and has_allcaps) or \
               re.match(r'^[A-Z\s\-:,\.]{10,}$', p):
                skipped = True
                continue
        if len(p) < 65:
            continue
        if re.match(r'^(Adapted from|Hives for Hire|National Geographic|Reprinted with|Rreading|3 below\.)', p, re.IGNORECASE):
            continue
        result.append(p)
    return result

if '--preview' in sys.argv or '-p' in sys.argv:
    for test_num in range(1, 5):
        for pass_num in range(1, 4):
            chunks = get_passage_paragraphs(test_num, pass_num)
            paras = chunks_to_paragraphs(chunks)
            total_c = sum(len(p) for p in paras)
            print(f'T{test_num}P{pass_num}: {len(paras)} paras, {total_c}c')
            for i, p in enumerate(paras):
                print(f'  [{i}] ({len(p)}c) {repr(p[:90])}')
            print()
    sys.exit(0)

for test_num in range(1, 5):
    path = f'{DATA}/test-{test_num}.json'
    with open(path) as f:
        data = json.load(f)

    changed = False
    for pass_idx in range(3):
        pass_num = pass_idx + 1
        passage = data['reading'][pass_idx]
        chunks = get_passage_paragraphs(test_num, pass_num)
        paras = chunks_to_paragraphs(chunks)
        if not paras:
            print(f'WARNING: T{test_num}P{pass_num} extracted 0 paragraphs, skipping')
            continue
        total_c = sum(len(p) for p in paras)
        old_total = sum(len(x if isinstance(x,str) else x.get('text',''))
                        for x in passage.get('paragraphs', []))
        passage['paragraphs'] = paras
        changed = True
        print(f'T{test_num}P{pass_num}: {len(paras)} paras, {total_c}c (was {old_total}c)')

    if changed:
        with open(path, 'w') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        print(f'  → saved test-{test_num}.json')
    print()
