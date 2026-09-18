import json
import re

with open("wiki_data.json", "r") as f:
    data = json.load(f)

pages = data["query"]["pages"]
for page_id, page_data in pages.items():
    title = page_data["title"]
    extract = page_data["extract"]
    print(f"Title: {title}")
    paragraphs = [p for p in extract.split("\n\n") if len(p.split()) > 10]
    for i, p in enumerate(paragraphs[:4]):
        print(f"Para {i+1}: {len(p.split())} words")
    print("-----")
