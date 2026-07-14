import os
import re
import glob
from pathlib import Path

def clean_column_file(filepath):
    if not os.path.exists(filepath):
        return ""
    with open(filepath, "r", encoding="utf-8", errors="replace") as f:
        lines = f.readlines()
    
    cleaned_lines = []
    for line in lines:
        line_str = line.strip()
        if not line_str:
            continue
        # Remove typical OCR noise/prefixes: leading colons, pipes, slashes, or weird characters
        line_str = re.sub(r'^[|:\\\/\s\-\—\=•]+', '', line_str)
        # Remove typical footer/header noise
        if re.search(r'www\.iyuce\.com|IELTS\s+Test|READING\s+MODULE|bbs\.iyuce|Edit by:', line_str, re.I):
            continue
        if line_str:
            cleaned_lines.append(line_str)
            
    # Join lines with spaces, keeping double newlines/paragraphs if any (though col files are usually line-by-line)
    # Let's join them into paragraphs. We can detect paragraph breaks if a line ends with a period and the next starts with a capital,
    # or just join everything and let sentence tokenization handle it, or join with space.
    # Joining with space is safe, then we clean extra spaces.
    text = " ".join(cleaned_lines)
    text = re.sub(r'\s+', ' ', text)
    return text

def deinterleave_folder(folder_path):
    folder = Path(folder_path)
    # Find all page numbers
    page_files = glob.glob(os.path.join(folder, "p-*-L.txt"))
    page_nums = sorted(list(set(int(re.search(r'p-(\d+)-L\.txt', f).group(1)) for f in page_files)))
    
    full_text = []
    for page in page_nums:
        left_file = folder / f"p-{page:03d}-L.txt"
        right_file = folder / f"p-{page:03d}-R.txt"
        
        left_text = clean_column_file(left_file)
        right_text = clean_column_file(right_file)
        
        page_text = f"===== PAGE p-{page:03d} =====\n"
        if left_text:
            page_text += left_text + "\n\n"
        if right_text:
            page_text += right_text + "\n\n"
            
        full_text.append(page_text)
        
    out_path = folder / "all_deinterleaved.txt"
    with open(out_path, "w", encoding="utf-8") as f:
        f.write("\n".join(full_text))
    print(f"Wrote deinterleaved text to {out_path}")
    return out_path

if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:
        deinterleave_folder(sys.argv[1])
    else:
        # Deinterleave all c11 and c12 folders
        for folder in glob.glob("/Users/avazbek/ocr-work/c11-t*-full") + glob.glob("/Users/avazbek/ocr-work/c12-t*-full"):
            deinterleave_folder(folder)
