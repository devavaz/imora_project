#!/usr/bin/env bash
# Synth every listening script that validates but is not yet in episodes.json.
# Usage:
#   ./scripts/tts/synth-pending.sh              # elevenlabs (default)
#   ./scripts/tts/synth-pending.sh gemini
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
PROVIDER="${1:-elevenlabs}"

mapfile -t PENDING < <(node -e '
const fs=require("fs");const path=require("path");
const eps=new Set(JSON.parse(fs.readFileSync("src/data/tts/episodes.json","utf8")).map(e=>e.id));
const dir="src/data/tts/scripts";
for (const f of fs.readdirSync(dir).filter(x=>x.endsWith(".json")).sort()) {
  const id=f.replace(/\.json$/,"");
  if (!eps.has(id)) console.log(id);
}
')

if [[ ${#PENDING[@]} -eq 0 ]]; then
  echo "Nothing pending — all scripts are already in episodes.json"
  exit 0
fi

echo "Provider: $PROVIDER"
echo "Pending (${#PENDING[@]}): ${PENDING[*]}"
echo

for id in "${PENDING[@]}"; do
  echo "======== $id ========"
  npm run tts:synth -- --script="$id" --provider="$PROVIDER"
  echo
done

echo "Done. Live types:"
node -e '
const eps=require("./src/data/tts/episodes.json");
const c={};
for (const e of eps) {
  const t=e.drill?.questionType; if(!t) continue;
  const [a,b]=e.drill.group.range;
  c[t]=(c[t]||0)+(b-a+1);
}
console.log(c);
console.log("episodes:", eps.length);
'
