import os
import json
import urllib.request
import urllib.parse
from urllib.error import HTTPError

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY")

topics = [
    ("James_Webb_Space_Telescope", "rd-tc-100-1", "hard"),
    ("Great_Barrier_Reef", "rd-tc-100-2", "easy"),
    ("Mariana_Trench", "rd-tc-100-3", "medium"),
    ("History_of_the_battery", "rd-tc-100-4", "medium"),
    ("Coffee_production", "rd-tc-100-5", "easy"),
    ("Silk_Road", "rd-tc-100-6", "medium"),
    ("Antarctica", "rd-tc-100-7", "easy"),
    ("International_Space_Station", "rd-tc-100-8", "hard")
]

def get_wiki_extract(title):
    url = f"https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles={urllib.parse.quote(title)}&format=json"
    req = urllib.request.Request(url, headers={'User-Agent': 'Get9/1.0'})
    try:
        with urllib.request.urlopen(req) as response:
            data = json.loads(response.read().decode())
            pages = data['query']['pages']
            return list(pages.values())[0]['extract']
    except Exception as e:
        print(f"Error fetching {title}: {e}")
        return None

def generate_drill(title, extract, id_str, difficulty):
    prompt = f"""
    You are an expert IELTS test developer. Generate a reading drill for the question type 'table_completion'.
    Topic: {title.replace('_', ' ')}
    Source text (use this factual info, rewrite it into a 200-270 word passage of 3-4 paragraphs):
    {extract}

    Passage rules:
    - 3-4 paragraphs, 200-270 words total.
    - Rewrite the source into clean, engaging prose. No hedging. Write like a good journalist.
    - Do NOT invent facts.

    Question rules for table_completion:
    - Exactly 5 to 7 questions.
    - Answers must be verbatim from the passage and fit the word limit (e.g., NO MORE THAN TWO WORDS).
    - Provide the 'context' as a markdown table showing the blanks as "1_____", "2_____", etc.
    - The 'items' array should contain the prompt for each item in this format: "Col1 | Col2 | Col3" (with the blank).
    - Provide singular "group" object.

    Respond with ONLY a valid JSON object matching this schema exactly:
    {{
      "id": "{id_str}",
      "question_type": "table_completion",
      "difficulty": "{difficulty}",
      "topic": "{title.replace('_', ' ').lower()}",
      "source": "wikipedia/{title}",
      "data": {{
        "passage": {{
          "title": "A catchy title",
          "paragraphs": [
            {{ "text": "Paragraph 1 text..." }},
            {{ "text": "Paragraph 2 text..." }}
          ]
        }},
        "group": {{
          "range": [1, 5],
          "type": "table_completion",
          "instructions": "Complete the table below. Choose NO MORE THAN TWO WORDS from the passage for each answer.",
          "wordLimit": "NO MORE THAN TWO WORDS",
          "context": "Column 1 | Column 2\\n---|---\\nRow 1 | 1_____\\nRow 2 | 2_____",
          "items": [
            {{ "number": 1, "prompt": "Row 1 | _____" }},
            {{ "number": 2, "prompt": "Row 2 | _____" }}
          ]
        }},
        "answers": {{
          "1": "exact word",
          "2": "exact word"
        }}
      }}
    }}
    Ensure valid JSON (no markdown wrapping, no trailing commas).
    """

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={GEMINI_API_KEY}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.2, "response_mime_type": "application/json"}
    }
    req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'), headers={'Content-Type': 'application/json'})
    
    try:
        with urllib.request.urlopen(req) as response:
            res_data = json.loads(response.read().decode())
            text = res_data['candidates'][0]['content']['parts'][0]['text']
            return text
    except HTTPError as e:
        print(f"API Error for {title}: {e.read().decode()}")
        return None
    except Exception as e:
        print(f"Error for {title}: {e}")
        return None

if __name__ == "__main__":
    for title, id_str, difficulty in topics:
        print(f"Processing {title}...")
        extract = get_wiki_extract(title)
        if not extract:
            continue
        
        json_str = generate_drill(title, extract, id_str, difficulty)
        if json_str:
            out_path = f"src/data/reading-drills/{id_str}.json"
            os.makedirs(os.path.dirname(out_path), exist_ok=True)
            try:
                # To ensure it parses as JSON
                parsed = json.loads(json_str)
                with open(out_path, "w") as f:
                    json.dump(parsed, f, indent=2)
                print(f"Saved {out_path}")
            except Exception as e:
                print(f"Failed to parse JSON for {title}: {e}")
                print(json_str)
