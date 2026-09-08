#!/usr/bin/env bash
# Synth every listening script that validates but has no episode file yet.
# Usage:
#   ./scripts/tts/synth-pending.sh              # elevenlabs (default)
#   ./scripts/tts/synth-pending.sh gemini
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
PROVIDER="${1:-elevenlabs}"

mapfile -t PENDING < <(node -e '
const fs=require("fs");
import("./scripts/lib/tts-episodes.mjs").then(({ loadEpisodes }) => {
  const eps=new Set(loadEpisodes().map(e=>e.id));
  const dir="src/data/tts/scripts";
  for (const f of fs.readdirSync(dir).filter(x=>x.endsWith(".json")).sort()) {
    const id=f.replace(/\.json$/,"");
    if (!eps.has(id)) console.log(id);
  }
});
')

if [[ ${#PENDING[@]} -eq 0 ]]; then
  echo "Nothing pending — every script already has an episode file"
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
import("./scripts/lib/tts-episodes.mjs").then(({ loadEpisodes }) => {
  const eps=loadEpisodes();
  const c={};
  for (const e of eps) {
    const t=e.drill?.questionType; if(!t) continue;
    const [a,b]=e.drill.group.range;
    c[t]=(c[t]||0)+(b-a+1);
  }
  console.log(c);
  console.log("episodes:", eps.length);
});
'
