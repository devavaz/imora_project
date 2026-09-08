import os
import json
import glob
import re

def normalize_choices(options):
    if not options:
        return None
    choices = []
    for opt in options:
        if isinstance(opt, dict):
            # Already normalized or partially normalized
            choices.append(opt)
            continue
        # If it's a string, e.g. "A. Option text" or "A Option text"
        match = re.match(r'^([A-F])\b[\.\s-]*\s*(.*)$', str(opt).strip(), re.I)
        if match:
            choices.append({
                "label": match.group(1).upper(),
                "text": match.group(2).strip()
            })
        else:
            choices.append({
                "label": "",
                "text": str(opt).strip()
            })
    # Fill in labels if empty
    labels = ["A", "B", "C", "D", "E", "F", "G", "H"]
    for idx, choice in enumerate(choices):
        if not choice.get("label"):
            choice["label"] = labels[idx] if idx < len(labels) else str(idx)
    return choices

def normalize_group(g):
    # Normalize range: e.g. "1-3" -> [1, 3]
    if "range" in g:
        r = g["range"]
        if isinstance(r, str):
            parts = r.split("-")
            if len(parts) == 2:
                try:
                    g["range"] = [int(parts[0]), int(parts[1])]
                except ValueError:
                    pass
    
    # Normalize instruction -> instructions
    if "instruction" in g and "instructions" not in g:
        g["instructions"] = g.pop("instruction")
        
    # Normalize items
    if "items" in g:
        for item in g["items"]:
            if "id" in item and "number" not in item:
                item["number"] = item.pop("id")
            if "question" in item and "prompt" not in item:
                item["prompt"] = item.pop("question")
            if "options" in item:
                item["options"] = normalize_choices(item["options"])
    return g

def normalize_test_file(file_path):
    with open(file_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
        
    modified = False
    
    # Check if bookId / testNumber is missing
    if "bookId" not in data or "testNumber" not in data:
        # Infer from path
        # e.g., src/data/cambridge/books/cambridge-8/test-3.json
        parts = file_path.split(os.sep)
        book_id = parts[-2]
        test_name = parts[-1]
        test_num_match = re.search(r'test-(\d+)\.json', test_name)
        if "bookId" not in data:
            data["bookId"] = book_id
            modified = True
        if "testNumber" not in data and test_num_match:
            data["testNumber"] = int(test_num_match.group(1))
            modified = True

    # Normalize speaking if it's in the old structure
    if "speaking" in data and isinstance(data["speaking"], list):
        new_speaking = []
        for s in data["speaking"]:
            if "part" in s:
                part_num = s["part"]
                topic = s.get("title", "")
                cue_card = s.get("prompt", None)
                questions = []
                if "topics" in s:
                    for t in s["topics"]:
                        if "questions" in t:
                            questions.extend(t["questions"])
                
                # Check if it fits the SpeakingPart interface:
                # number, topic, cueCard, questions
                new_sp = {
                    "number": part_num,
                    "topic": topic,
                    "questions": questions
                }
                if cue_card:
                    new_sp["cueCard"] = cue_card
                new_speaking.append(new_sp)
            else:
                new_speaking.append(s)
        if len(new_speaking) > 0 and "part" in data["speaking"][0]:
            data["speaking"] = new_speaking
            modified = True

    # Normalize reading
    if "reading" in data:
        for p_idx, passage in enumerate(data["reading"]):
            if "passage" in passage and "number" not in passage:
                passage["number"] = passage.pop("passage")
                modified = True
            
            # Normalize groups
            if "groups" in passage:
                passage["groups"] = [normalize_group(g) for g in passage["groups"]]
                modified = True
                
            # If questionRange is missing or string, normalize
            if "questionRange" in passage:
                qr = passage["questionRange"]
                if isinstance(qr, str):
                    parts = qr.split("-")
                    if len(parts) == 2:
                        passage["questionRange"] = [int(parts[0]), int(parts[1])]
                        modified = True

    # Normalize listening
    if "listening" in data:
        for section in data["listening"]:
            if "section" in section and "number" not in section:
                section["number"] = section.pop("section")
                modified = True
            if "groups" in section:
                section["groups"] = [normalize_group(g) for g in section["groups"]]
                modified = True
            if "questionRange" in section:
                qr = section["questionRange"]
                if isinstance(qr, str):
                    parts = qr.split("-")
                    if len(parts) == 2:
                        section["questionRange"] = [int(parts[0]), int(parts[1])]
                        modified = True

    # Save if modified
    with open(file_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print(f"Normalized {file_path}")

def main():
    books_dir = "/Users/avazbek/Desktop/get9/src/data/cambridge/books"
    test_files = glob.glob(os.path.join(books_dir, "**/test-*.json"), recursive=True)
    for tf in test_files:
        normalize_test_file(tf)

if __name__ == "__main__":
    main()
