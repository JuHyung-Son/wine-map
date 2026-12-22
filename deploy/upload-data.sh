#!/bin/bash
# Upload the pipeline output (.data/build, ~2.3 GB) as a new data version
# and switch the server to it. Run locally after `go run ./cmd/pipeline ...`;
# the raw sources live only on this machine.
#   AWS_PROFILE=sonju0427 deploy/upload-data.sh [version]
set -euo pipefail
cd "$(dirname "$0")/.."
[ "$(git branch --show-current)" = master ] || { echo "deploy only from master" >&2; exit 1; }

sha=$(git rev-parse --short=12 HEAD 2>/dev/null || true)
dirty=$(git status --porcelain)
if [ -z "$sha" ] || [ -n "$dirty" ]; then
  echo "commit changes before deploying" >&2
  exit 1
fi

. deploy/lib.sh

ver="${1:-$(date -u +%Y%m%d-%H%M)}"
[[ "$ver" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "bad version: $ver" >&2; exit 2; }
[ -f .data/build/climats.json ] || { echo ".data/build is missing; run the pipeline first" >&2; exit 1; }

aws s3 sync --only-show-errors .data/build "s3://$WINEMAP_BUCKET/data/$ver/"
on_server "/usr/local/bin/winemap-data $ver"
# The pipeline output is served at the same URLs in every version, as tiles and
# through the API. /data/*.geojson ships with the web build but is included so a
# data switch never mixes versions. /ign/* does not come from this data set.
invalidate_cdn '/tiles/*' '/api/*' '/data/*'
echo "data version $ver"
