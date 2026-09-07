import os
import re
import json
import glob
import subprocess
from pathlib import Path

ROOT = Path("/Users/avazbek/Desktop/get9")

# Regex pattern for guide contamination strings to strip entirely or clean up
CONTAMINATION_PATTERNS = [
    r"(?i)You should spend about 20 minutes on Questions\s+\d+-\d+\s*which are based on Reading Passage \d+ below\.?",
    r"(?i)You should spend about 20 minutes on Questions\s+\d+-\d+\.?",
    r"(?i)on Questions\s+\d+-\d+,\s*which are based on Reading",
    r"(?i)which are based on Reading Passage\s+\d+\.?",
    r"(?i)Reading Passage\s+\d+",
    r"(?i)PASSAGE\s+\d+",
    r"(?i)Test\s+\d+\s+READING MODULE",
    r"(?i)READING MODULE",
    r"(?i)Test\s+\d+",
    r"(?i)IELTS\s+Test",
    r"(?i)write your answers in boxes.*on your answer sheet",
    r"(?i)Questions?\s+\d+\s*[-–—]\s*\d+",
    r"(?i)complete the summary below",
    r"(?i)Edit by:\s*IELTS.*",
    r"===== PAGE p-\d+ =====",
    r"---COL---"
]

def clean_paragraph_text(text):
    # Split text into lines to process line-by-line
    lines = text.split('\n')
    cleaned_lines = []
    
    for line in lines:
        line_str = line.strip()
        if not line_str:
            continue
            
        # Clean leading weird prefixes (OCR colons, pipes, etc.)
        line_str = re.sub(r'^[|:\\\/\s\-\—\=•]+', '', line_str)
        # Clean trailing layout noise
        line_str = re.sub(r'\s*FEAMI.*|\s*FLFAM.*|\s*bbs\.i.*|\s*bs\.i.*|\s*www\.i.*', '', line_str, flags=re.I)
        
        # Strip exact match layout page markers
        if re.match(r'^(IELTS\s+Test|Test\s+\d|READING\s+PASSAGE|PASSAGE|SECTION|Questions?\s+\d|Choose|Write|Complete|Do the following)', line_str, re.I):
            continue
            
        # Apply standard contamination regexes
        for pat in CONTAMINATION_PATTERNS:
            line_str = re.sub(pat, "", line_str).strip()
            
        if line_str:
            cleaned_lines.append(line_str)
            
    # Join with space, clean up spaces
    res = " ".join(cleaned_lines)
    res = re.sub(r'\s+', ' ', res)
    # Final strip of any stray colons or pipes
    res = re.sub(r'^[|:\\\/\s\-\—\=•]+', '', res)
    return res.strip()

def clean_json_file(file_path):
    with open(file_path, "r", encoding="utf-8") as f:
        try:
            data = json.load(f)
        except Exception as e:
            print(f"Error parsing {file_path}: {e}")
            return
            
    modified = False
    
    # Process reading passages
    if "reading" in data and isinstance(data["reading"], list):
        for passage in data["reading"]:
            if "paragraphs" in passage and isinstance(passage["paragraphs"], list):
                new_paragraphs = []
                for p in passage["paragraphs"]:
                    if isinstance(p, dict) and "text" in p:
                        orig = p["text"]
                        cleaned = clean_paragraph_text(orig)
                        if cleaned != orig:
                            p["text"] = cleaned
                            modified = True
                        if len(cleaned) > 20: # keep non-empty paragraphs
                            new_paragraphs.append(p)
                    elif isinstance(p, str):
                        cleaned = clean_paragraph_text(p)
                        if cleaned != p:
                            modified = True
                        if len(cleaned) > 20:
                            new_paragraphs.append({"text": cleaned})
                passage["paragraphs"] = new_paragraphs

    if modified:
        with open(file_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"Cleaned passages in {file_path.relative_to(ROOT)}")
        
        # Run normalization on the file
        subprocess.run(["node", "scripts/cambridge/cli.mjs", "normalize", f"--book={data['bookId']}", f"--test={data['testNumber']}", "--write"], cwd=ROOT)

def main():
    # Clean all test JSON files
    test_files = glob.glob(str(ROOT / "src" / "data" / "cambridge" / "books" / "cambridge-*" / "test-*.json"))
    for tf in sorted(test_files):
        clean_json_file(Path(tf))

if __name__ == "__main__":
    main()
