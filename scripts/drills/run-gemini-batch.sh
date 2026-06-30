#!/usr/bin/env bash
# Temporary driver: generate reading drills across ALL question types via Gemini CLI.
# Sequential so we don't hammer the Gemini API / web rate limits. Logs per type.
set -u
cd "$(dirname "$0")/../.." || exit 1

# Gemini CLI's OAuth "Code Assist for individuals" free tier was discontinued
# (IneligibleTierError: UNSUPPORTED_CLIENT). Force the API-key auth path by
# exporting GEMINI_API_KEY from .env so the CLI uses the Generative Language API.
if [ -z "${GEMINI_API_KEY:-}" ] && [ -f .env ]; then
  GEMINI_API_KEY=$(grep -E '^GEMINI_API_KEY=' .env | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'")
  export GEMINI_API_KEY
fi
if [ -z "${GEMINI_API_KEY:-}" ]; then
  echo "FATAL: GEMINI_API_KEY not set and not found in .env — cannot authenticate." >&2
  exit 1
fi

LIB="src/data/drills/library"
LOGDIR="/tmp/gemini-drills"
mkdir -p "$LOGDIR"

# type:count:mix  — 6 drills per type, even level mix (2 easy / 2 medium / 2 hard).
JOBS=(
  "true_false_not_given:6:2 easy, 2 medium, 2 hard"
  "yes_no_not_given:6:2 easy, 2 medium, 2 hard"
  "matching_headings:6:2 easy, 2 medium, 2 hard"
  "matching_information:6:2 easy, 2 medium, 2 hard"
  "matching_features:6:2 easy, 2 medium, 2 hard"
  "matching_sentence_endings:6:2 easy, 2 medium, 2 hard"
  "multiple_choice:6:2 easy, 2 medium, 2 hard"
  "multiple_choice_multi:6:2 easy, 2 medium, 2 hard"
  "sentence_completion:6:2 easy, 2 medium, 2 hard"
  "summary_completion:6:2 easy, 2 medium, 2 hard"
  "note_completion:6:2 easy, 2 medium, 2 hard"
  "table_completion:6:2 easy, 2 medium, 2 hard"
  "flow_chart_completion:6:2 easy, 2 medium, 2 hard"
  "diagram_labeling:6:2 easy, 2 medium, 2 hard"
  "short_answer:6:2 easy, 2 medium, 2 hard"
)

echo "=== Gemini drill batch starting: $(date) ==="
for job in "${JOBS[@]}"; do
  type="${job%%:*}"; rest="${job#*:}"; count="${rest%%:*}"; mix="${rest#*:}"
  before=$(ls "$LIB/$type"/*.json 2>/dev/null | wc -l | tr -d ' ')
  prompt="read scripts/drills/AGENT.md, generate $count $type drills on varied topics, $mix"
  echo ">>> $type ($count drills; had $before) — $(date +%H:%M:%S)"
  gemini --approval-mode yolo --skip-trust -p "$prompt" > "$LOGDIR/$type.log" 2>&1
  after=$(ls "$LIB/$type"/*.json 2>/dev/null | wc -l | tr -d ' ')
  echo "<<< $type done: $before -> $after files (+$((after-before)))"
done
echo "=== Gemini drill batch finished: $(date) ==="
