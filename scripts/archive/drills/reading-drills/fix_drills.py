import json, os

files = ["rd-mf-galaxies", "rd-mf-volcanoes", "rd-mf-ocean-currents", "rd-mf-clouds"]

for f in files:
    path = f"src/data/reading-drills/{f}.json"
    with open(path, "r") as file:
        data = json.load(file)
    
    new_paragraphs = []
    labels = ["A", "B", "C", "D", "E"]
    for i, p in enumerate(data["data"]["passage"]["paragraphs"]):
        if isinstance(p, str):
            new_paragraphs.append({
                "label": labels[i],
                "text": p
            })
        else:
            new_paragraphs.append(p)
            
    data["data"]["passage"]["paragraphs"] = new_paragraphs
    
    with open(path, "w") as file:
        json.dump(data, file, indent=2)

