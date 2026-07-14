import os
import json
import glob

def delete_passages():
    books_dir = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/101"
    test_files = glob.glob(os.path.join(books_dir, "test-*.json"))
    
    for tf in test_files:
        with open(tf, 'r', encoding='utf-8') as f:
            data = json.load(f)
            
        modified = False
        if "reading" in data:
            for passage in data["reading"]:
                if "paragraphs" in passage and len(passage["paragraphs"]) > 0:
                    passage["paragraphs"] = []
                    modified = True
                    
        if modified:
            with open(tf, 'w', encoding='utf-8') as f:
                json.dump(data, f, indent=2, ensure_ascii=False)
            print(f"Deleted reading passages from {os.path.basename(tf)}")

if __name__ == "__main__":
    delete_passages()
