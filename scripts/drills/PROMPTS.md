# Gemini prompts — copy-paste cheat sheet

Open Gemini CLI in the repo root, copy one line, paste, hit enter. Every
line starts by pointing Gemini at `AGENT.md` so it loads the full
generation protocol (rubric, JSON shape, word-count rules).

Default batch size = **6 drills** with an even level mix (2 easy / 2
medium / 2 hard). Topics are suggestions — swap them, or drop the topic
clause entirely to let Gemini rotate.

After Gemini finishes, push to the DB:

```bash
npm run drills:seed
```

---

## Reading question types

### `matching_headings`

```
read scripts/drills/AGENT.md, generate 6 matching_headings drills on varied science topics, 2 easy, 2 medium, 2 hard, from theconversation.com
```

### `true_false_not_given`

```
read scripts/drills/AGENT.md, generate 6 true_false_not_given drills on environmental science or biology, 2 easy, 2 medium, 2 hard
```

### `yes_no_not_given`

```
read scripts/drills/AGENT.md, generate 6 yes_no_not_given drills on behavioural economics or social policy (opinion passages), 2 easy, 2 medium, 2 hard, from theconversation.com
```

### `matching_information`

```
read scripts/drills/AGENT.md, generate 6 matching_information drills on history of science or archaeology, 2 easy, 2 medium, 2 hard
```

### `matching_features`

```
read scripts/drills/AGENT.md, generate 6 matching_features drills on comparing species or competing theories, 2 easy, 2 medium, 2 hard
```

### `matching_sentence_endings`

```
read scripts/drills/AGENT.md, generate 6 matching_sentence_endings drills on cause-and-effect topics (climate, technology), 2 easy, 2 medium, 2 hard
```

### `multiple_choice`

```
read scripts/drills/AGENT.md, generate 6 multiple_choice drills on archaeology or cultural anthropology, 2 easy, 2 medium, 2 hard
```

### `multiple_choice_multi`

```
read scripts/drills/AGENT.md, generate 6 multiple_choice_multi drills on health science or psychology, 2 easy, 2 medium, 2 hard
```

### `sentence_completion`

```
read scripts/drills/AGENT.md, generate 6 sentence_completion drills on environmental science, 2 easy, 2 medium, 2 hard
```

### `summary_completion`

```
read scripts/drills/AGENT.md, generate 6 summary_completion drills on biological processes or manufacturing, 2 easy, 2 medium, 2 hard
```

### `note_completion`

```
read scripts/drills/AGENT.md, generate 6 note_completion drills on ecology or urban planning, 2 easy, 2 medium, 2 hard
```

### `table_completion`

```
read scripts/drills/AGENT.md, generate 6 table_completion drills comparing species traits or country statistics, 2 easy, 2 medium, 2 hard
```

### `flow_chart_completion`

```
read scripts/drills/AGENT.md, generate 6 flow_chart_completion drills on industrial or biological step-by-step processes, 2 easy, 2 medium, 2 hard
```

### `diagram_labeling`

```
read scripts/drills/AGENT.md, generate 6 diagram_labeling drills on anatomy, botany, or machine parts, 2 easy, 2 medium, 2 hard
```

### `short_answer`

```
read scripts/drills/AGENT.md, generate 6 short_answer drills on inventors, explorers, or historical events, 2 easy, 2 medium, 2 hard
```

---

## Quick variants

**Just one level** (e.g. you only need hard drills):

```
read scripts/drills/AGENT.md, generate 4 hard matching_headings drills on physics or astronomy
```

**Small batch** (3 drills, one per level):

```
read scripts/drills/AGENT.md, generate 3 sentence_completion drills, 1 easy, 1 medium, 1 hard
```

**Topic-driven** (let level mix default to even):

```
read scripts/drills/AGENT.md, generate 6 matching_headings drills on Antarctic research
```

**Source-pinned** (Wikipedia for encyclopedic topics):

```
read scripts/drills/AGENT.md, generate 6 matching_information drills on world history from en.wikipedia.org
```

---

## After every run

```bash
npm run drills:seed
```

That pushes the new JSON files to the Firestore `drills` collection, so the
Daily tab on `/drills` shows them within a few minutes (content cache TTL).
