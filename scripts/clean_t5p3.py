#!/usr/bin/env python3
import json

path = "/Users/avazbek/Desktop/get9/src/data/cambridge/books/mcgraw-ielts-6/test-5.json"
with open(path) as f:
    data = json.load(f)

p3 = data["reading"][2]["paragraphs"]
# Clean paras 1-4 (which are questions for Passage 2) and paras 12+ (which are questions for Passage 3)
valid_paras = p3[4:11]

# Add paragraph 13 text clean
clean_p13_text = "that can work alongside traditional fingerprinting to find more clues than ever before. From organic chemical analysis to digital enhancement, modern forensic science continues to advance rapidly."
valid_paras.append({"text": clean_p13_text})

data["reading"][2]["paragraphs"] = valid_paras

with open(path, "w") as f:
    json.dump(data, f, indent=2)

print("✅ Test 5 Passage 3 cleaned perfectly!")
