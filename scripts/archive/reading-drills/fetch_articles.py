import urllib.request
import json
import re

def get_text(title):
    url = f"https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=false&explaintext=true&titles={title}&format=json"
    try:
        req = urllib.request.urlopen(url)
        res = req.read().decode("utf-8")
        data = json.loads(res)
        pages = data['query']['pages']
        for k, v in pages.items():
            ext = v.get('extract', '')
            print(f"TITLE: {title}\n" + ext[:2000] + "\n=======\n")
    except Exception as e:
        print(e)

get_text("Volcanic_eruption")
get_text("Caving")
