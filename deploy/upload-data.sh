#!/bin/bash
# Upload the pipeline output (.data/build, ~2.3 GB) as a new data version
# and switch the server to it. Run locally after `go run ./cmd/pipeline ...`;
# the raw sources live only on this machine.
#   AWS_PROFILE=sonju0427 deploy/upload-data.sh [version]
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/lib.sh

ver="${1:-$(date -u +%Y%m%d-%H%M)}"
[[ "$ver" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "bad version: $ver" >&2; exit 2; }
[ -f .data/build/climats.json ] || { echo ".data/build is missing; run the pipeline first" >&2; exit 1; }

aws s3 sync --only-show-errors .data/build "s3://$WINEMAP_BUCKET/data/$ver/"
on_server "/usr/local/bin/winemap-data $ver"
invalidate_cdn
echo "data version $ver"
