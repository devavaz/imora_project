import os
import json
import glob

def check_test_file(file_path):
    issues = []
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
    except Exception as e:
        return [f"Invalid JSON: {e}"]

    # Basic structure
    book_id = data.get("bookId")
    test_num = data.get("testNumber")
    if not book_id:
        issues.append("Missing bookId")
    if not test_num:
        issues.append("Missing testNumber")

    # Reading passages check
    reading = data.get("reading", [])
    if len(reading) != 3:
        issues.append(f"Reading has {len(reading)} passages instead of 3")
    else:
        for idx, passage in enumerate(reading):
            p_num = passage.get("number")
            title = passage.get("title", "")
            paragraphs = passage.get("paragraphs", [])
            groups = passage.get("groups", [])
            
            if not title or title.strip() == "" or "MISSING" in title:
                issues.append(f"Reading Passage {idx+1}: missing or 'MISSING' title")
            if not paragraphs or len(paragraphs) == 0:
                issues.append(f"Reading Passage {idx+1}: has 0 paragraphs")
            else:
                empty_paras = sum(1 for p in paragraphs if not p.get("text") or p.get("text").strip() == "")
                if empty_paras > 0:
                    issues.append(f"Reading Passage {idx+1}: has {empty_paras} empty paragraphs")
            
            # Check groups and items
            total_items = 0
            for g_idx, group in enumerate(groups):
                items = group.get("items", [])
                total_items += len(items)
                for item_idx, item in enumerate(items):
                    prompt = item.get("prompt", "")
                    if not prompt or prompt.strip() == "" or "MISSING" in prompt:
                        issues.append(f"Reading Passage {idx+1} Group {g_idx+1} Question {item.get('number')}: empty or 'MISSING' prompt")
            
            # Check range
            range_val = passage.get("questionRange", [0, 0])
            expected_count = range_val[1] - range_val[0] + 1
            if total_items != expected_count:
                issues.append(f"Reading Passage {idx+1}: question items count ({total_items}) does not match question range {range_val} (expected {expected_count})")

    # Listening sections check
    listening = data.get("listening", [])
    if len(listening) != 4:
        issues.append(f"Listening has {len(listening)} sections instead of 4")
    else:
        for idx, section in enumerate(listening):
            s_num = section.get("number")
            audio_url = section.get("audioUrl", "")
            transcript = section.get("transcript", "")
            groups = section.get("groups", [])
            
            if not audio_url or audio_url.strip() == "" or "MISSING" in audio_url:
                issues.append(f"Listening Section {idx+1}: missing or 'MISSING' audioUrl")
            elif audio_url.startswith("/"):
                # Check if the public file exists
                public_path = os.path.join("/Users/avazbek/Desktop/get9/public", audio_url.lstrip("/"))
                if not os.path.exists(public_path):
                    issues.append(f"Listening Section {idx+1}: audio file not found at {public_path}")

            if not transcript or transcript.strip() == "" or "MISSING" in transcript or transcript.strip() == "TODO":
                issues.append(f"Listening Section {idx+1}: empty, 'TODO' or 'MISSING' transcript")
            
            total_items = 0
            for g_idx, group in enumerate(groups):
                items = group.get("items", [])
                total_items += len(items)
                for item in items:
                    prompt = item.get("prompt", "")
                    if not prompt or prompt.strip() == "" or "MISSING" in prompt:
                        issues.append(f"Listening Section {idx+1} Group {g_idx+1} Question {item.get('number')}: empty or 'MISSING' prompt")
            
            range_val = section.get("questionRange", [0, 0])
            expected_count = range_val[1] - range_val[0] + 1
            if total_items != expected_count:
                issues.append(f"Listening Section {idx+1}: question items count ({total_items}) does not match question range {range_val} (expected {expected_count})")

    # Writing tasks check
    writing = data.get("writing", [])
    if len(writing) != 2:
        issues.append(f"Writing has {len(writing)} tasks instead of 2")
    else:
        for idx, task in enumerate(writing):
            prompt = task.get("prompt", "")
            image_url = task.get("imageUrl", "")
            if not prompt or prompt.strip() == "" or "MISSING" in prompt:
                issues.append(f"Writing Task {idx+1}: empty or 'MISSING' prompt")
            if image_url and image_url.startswith("/"):
                public_path = os.path.join("/Users/avazbek/Desktop/get9/public", image_url.lstrip("/"))
                if not os.path.exists(public_path):
                    issues.append(f"Writing Task {idx+1}: image file not found at {public_path}")

    # Speaking check
    speaking = data.get("speaking", [])
    if len(speaking) != 3:
        issues.append(f"Speaking has {len(speaking)} parts instead of 3")
    else:
        for idx, part in enumerate(speaking):
            questions = part.get("questions", [])
            if idx == 1: # Part 2 has cue card
                cue_card = part.get("cueCard", "")
                if not cue_card or cue_card.strip() == "" or "MISSING" in cue_card:
                    issues.append(f"Speaking Part 2: missing or 'MISSING' cueCard")
            else:
                if not questions or len(questions) == 0:
                    issues.append(f"Speaking Part {idx+1}: has 0 questions")

    # Answer keys check
    answer_key = data.get("answerKey", {})
    reading_answers = answer_key.get("reading", {})
    listening_answers = answer_key.get("listening", {})
    
    if len(reading_answers) != 40:
        issues.append(f"Answer Key: Reading has {len(reading_answers)} answers instead of 40")
    if len(listening_answers) != 40:
        issues.append(f"Answer Key: Listening has {len(listening_answers)} answers instead of 40")

    # Check for placeholder strings in the whole JSON
    raw_str = json.dumps(data)
    if "MISSING" in raw_str:
        issues.append("JSON contains the literal string 'MISSING'")
    if "TODO" in raw_str:
        issues.append("JSON contains the literal string 'TODO'")
    if "[UNCLEAR" in raw_str:
        issues.append("JSON contains the literal string '[UNCLEAR'")

    return issues

def main():
    books_dir = "/Users/avazbek/Desktop/get9/src/data/cambridge/books"
    folders = sorted(glob.glob(os.path.join(books_dir, "*")))
    
    total_issues = 0
    for folder in folders:
        if not os.path.isdir(folder):
            continue
        book_id = os.path.basename(folder)
        test_files = sorted(glob.glob(os.path.join(folder, "test-*.json")))
        if not test_files:
            continue
            
        print(f"\n--- Checking Book: {book_id} ({len(test_files)} tests found) ---")
        book_json_path = os.path.join(folder, "book.json")
        if not os.path.exists(book_json_path):
            print(f"  [Error] book.json missing")
            total_issues += 1
            
        for test_file in test_files:
            issues = check_test_file(test_file)
            test_name = os.path.basename(test_file)
            if issues:
                print(f"  {test_name}: {len(issues)} issues found")
                for issue in issues[:10]:
                    print(f"    - {issue}")
                if len(issues) > 10:
                    print(f"    - ... and {len(issues) - 10} more")
                total_issues += len(issues)
            else:
                print(f"  {test_name}: OK")
                
    print(f"\nTotal issues found across all books: {total_issues}")

if __name__ == "__main__":
    main()
