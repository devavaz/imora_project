import json
import re
import subprocess
from pathlib import Path

ROOT = Path("/Users/avazbek/Desktop/get9")
C3_TXT = Path("/Users/avazbek/ocr-work/text/c3.txt")

def clean_paragraphs(lines):
    text = "\n".join(lines)
    text = re.sub(r'\r\n', '\n', text)
    blocks = text.split('\n\n')
    paras = []
    for b in blocks:
        clean_b = re.sub(r'\s+', ' ', b).strip()
        if clean_b:
            if re.match(r'^\d+$', clean_b) or clean_b == "Reading" or clean_b.startswith("Test"):
                continue
            paras.append({"text": clean_b})
    return paras

def fix_c3_reading():
    with open(C3_TXT, 'r', encoding='utf-8') as f:
        c3_lines = f.readlines()

    ranges = {
        1: {
            1: (629, 714),
            2: (801, 875),
            3: (1033, 1104)
        },
        2: {
            1: (1451, 1527),
            2: (1642, 1736),
            3: (1830, 1904)
        },
        4: {
            1: (3085, 3151),
            2: (3247, 3379),
            3: (3480, 3550)
        }
    }

    titles = {
        1: {
            1: "THE ROCKET - FROM EAST TO WEST",
            2: "The Risks of Cigarette Smoke",
            3: "THE SCIENTIFIC METHOD"
        },
        2: {
            1: "A Remarkable Beetle",
            2: "The role of governments in environmental management",
            3: "Role set and Role definition"
        },
        4: {
            1: "Air pollution",
            2: "The suffragette movement",
            3: "Measuring Organisational Performance"
        }
    }

    for test_num, test_passages in ranges.items():
        json_path = ROOT / f"src/data/cambridge/books/cambridge-3/test-{test_num}.json"
        with open(json_path, 'r', encoding='utf-8') as f:
            data = json.load(f)

        for p_idx, (start, end) in test_passages.items():
            slice_lines = c3_lines[start-1:end]
            paras = clean_paragraphs(slice_lines)
            
            passage = data["reading"][p_idx-1]
            passage["title"] = titles[test_num][p_idx]
            passage["paragraphs"] = paras
            print(f"Updated C3 T{test_num} P{p_idx} with {len(paras)} paras.")

        with open(json_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)

def fix_c3_test1_details():
    json_path = ROOT / "src/data/cambridge/books/cambridge-3/test-1.json"
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    data["listening"][1]["questionRange"] = [11, 20]
    data["listening"][2]["questionRange"] = [21, 30]
    data["reading"][0]["questionRange"] = [1, 14]

    p3_group1 = data["reading"][2]["groups"][0]
    p3_group1["instructions"] = "Choose the correct heading i-x for each paragraph."
    p3_group1["choices"] = [
        {"label": "i", "text": "The Crick and Watson approach to research"},
        {"label": "ii", "text": "Antidotes to bacterial infection"},
        {"label": "iii", "text": "The testing of hypotheses"},
        {"label": "iv", "text": "Explaining the inductive method"},
        {"label": "v", "text": "Anticipating results before data is collected"},
        {"label": "vi", "text": "How research is done and how it is reported"},
        {"label": "vii", "text": "The role of hypotheses in scientific research"},
        {"label": "viii", "text": "Deducing the consequences of hypotheses"},
        {"label": "ix", "text": "Karl Popper’s claim that the scientific method is hypothetico-deductive"},
        {"label": "x", "text": "The unbiased researcher"}
    ]
    p3_group1["items"] = [
        {"number": 29, "prompt": "Paragraph C"},
        {"number": 30, "prompt": "Paragraph D"},
        {"number": 31, "prompt": "Paragraph E"},
        {"number": 32, "prompt": "Paragraph F"},
        {"number": 33, "prompt": "Paragraph G"}
    ]

    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print("Fixed C3 Test 1 detail ranges and headings.")

def fix_c3_test3_p3_groups():
    json_path = ROOT / "src/data/cambridge/books/cambridge-3/test-3.json"
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    p3 = data["reading"][2]
    p3["questionRange"] = [29, 40]
    p3["groups"] = [
        {
            "range": [29, 34],
            "type": "true_false_not_given",
            "instructions": "Do the following statements agree with the information in Reading Passage 3? Write TRUE, FALSE or NOT GIVEN.",
            "items": [
                {"number": 29, "prompt": "Seasonal Affective Disorder is disrupting children’s education in Russia."},
                {"number": 30, "prompt": "Serotonin is an essential cause of human aggression."},
                {"number": 31, "prompt": "Scientific evidence links ‘happy associations with weather’ to human mood."},
                {"number": 32, "prompt": "A link between depression and the time of year has been established."},
                {"number": 33, "prompt": "Melatonin levels increase at certain times of the year."},
                {"number": 34, "prompt": "Positively charged ions can influence eating habits."}
            ]
        },
        {
            "range": [35, 37],
            "type": "multiple_choice_multi",
            "instructions": "According to the text which THREE of the following conditions have been scientifically proved to have a psychological effect on humans? Choose THREE letters A-G.",
            "choices": [
                {"label": "A", "text": "lack of negative ions"},
                {"label": "B", "text": "rainy weather"},
                {"label": "C", "text": "food consumption"},
                {"label": "D", "text": "high serotonin levels"},
                {"label": "E", "text": "sunny weather"},
                {"label": "F", "text": "freedom from worry"},
                {"label": "G", "text": "lack of counselling facilities"}
            ],
            "items": [
                {"number": 35, "prompt": "Which condition has been scientifically proved to have a psychological effect? (first)"},
                {"number": 36, "prompt": "Which condition has been scientifically proved to have a psychological effect? (second)"},
                {"number": 37, "prompt": "Which condition has been scientifically proved to have a psychological effect? (third)"}
            ]
        },
        {
            "range": [38, 40],
            "type": "matching_sentence_endings",
            "instructions": "Complete each of the following statements with the best ending from the box below. Write the appropriate letters A-G.",
            "choices": [
                {"label": "A", "text": "daylight"},
                {"label": "B", "text": "hot weather"},
                {"label": "C", "text": "melatonin"},
                {"label": "D", "text": "moderate temperatures"},
                {"label": "E", "text": "poor co-ordination"},
                {"label": "F", "text": "time cues"},
                {"label": "G", "text": "impaired performance"}
            ],
            "items": [
                {"number": 38, "prompt": "It has been established that social tension increases significantly in the United States during ..."},
                {"number": 39, "prompt": "Research has shown that a hamster’s bodyweight increases according to its exposure to ..."},
                {"number": 40, "prompt": "Animals cope with changing weather and food availability because they are influenced by..."}
            ]
        }
    ]

    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    print("Fixed C3 Test 3 Passage 3 reading groups.")

def run_parser_scripts():
    tests = [
        ("cambridge-5", 1, "~/ocr-work/c5-t1r/all.txt"),
        ("cambridge-5", 2, "~/ocr-work/c5-t2r/all.txt"),
        ("cambridge-5", 3, "~/ocr-work/c5-t3r/all.txt"),
        ("cambridge-5", 4, "~/ocr-work/c5-t4r/all.txt"),
        ("cambridge-6", 2, "~/ocr-work/c6-t2/all.txt"),
        ("cambridge-6", 4, "~/ocr-work/c6-t4/all.txt"),
        ("cambridge-8", 3, "~/ocr-work/c8-t3r/all.txt"),
    ]
    for book, test, ocr in tests:
        # 1. Backup existing listening section
        json_path = ROOT / f"src/data/cambridge/books/{book}/test-{test}.json"
        with open(json_path, 'r', encoding='utf-8') as f:
            existing = json.load(f)
        
        listening_backup = existing.get("listening")
        speaking_backup = existing.get("speaking")
        
        # 2. Run the parser script
        cmd = f"python3 scripts/cambridge/parse-ocr-to-test.py --book {book} --test {test} --ocr {ocr}"
        print(f"Running: {cmd}")
        subprocess.run(cmd, shell=True, check=True)
        
        # 3. Restore clean listening and speaking sections to avoid noisy overrides
        with open(json_path, 'r', encoding='utf-8') as f:
            updated = json.load(f)
            
        if listening_backup:
            updated["listening"] = listening_backup
        if speaking_backup:
            updated["speaking"] = speaking_backup
            
        with open(json_path, 'w', encoding='utf-8') as f:
            json.dump(updated, f, indent=2, ensure_ascii=False)

if __name__ == "__main__":
    run_parser_scripts()
    fix_c3_reading()
    fix_c3_test1_details()
    fix_c3_test3_p3_groups()
