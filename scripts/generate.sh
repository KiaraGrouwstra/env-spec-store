# Write `<schemas>/<name>.env.schema` from each usage spec in <specs> that has
# environment variables. A file that `scripts/from-usage.mjs` did not make is
# not changed. A file that it made for a spec that has no environment
# variables now is removed.
# Usage: generate <specs> <schemas>
set -euo pipefail
specs=$1 schemas=$2
# shellcheck disable=SC2016 # The backticks are literal.
marker='^# Made by `scripts/from-usage.mjs`'
url=https://kiaragrouwstra.github.io/usage-store/specs
for spec in "$specs"/*.usage.kdl; do
  file=$(basename "$spec")
  name=${file%.usage.kdl}
  schema=$schemas/$name.env.schema
  json=$(usage generate json --file "$spec")
  if [ -e "$schema" ] && ! grep --quiet "$marker" "$schema"; then
    continue
  fi
  if jq --exit-status '[.. | objects | select(.env? or .envs?) ] | length > 0' <<<"$json" >/dev/null; then
    node "$FROM_USAGE" "$url/$file" <<<"$json" >"$schema.tmp"
    if grep --quiet '^[A-Z_a-z][A-Za-z0-9_]*=' "$schema.tmp"; then
      mv "$schema.tmp" "$schema"
      continue
    fi
    rm "$schema.tmp"
  fi
  if [ -e "$schema" ]; then rm "$schema"; fi
done
