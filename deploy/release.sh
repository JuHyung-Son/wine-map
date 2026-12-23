#!/bin/bash
# Build and deploy the code (server + web + content) at the current commit.
#   deploy/release.sh            build, upload, switch on the server
# Refuses anything other than a clean master checkout.
# GitHub Actions runs this only from the manual deploy workflow, and only
# after that workflow has checked the ref and the CI result for this commit.
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/lib.sh

[ "$(git branch --show-current)" = master ] || { echo "deploy only from master" >&2; exit 1; }

sha=$(git rev-parse --short=12 HEAD 2>/dev/null || true)
dirty=$(git status --porcelain 2>/dev/null || true)
if [ -z "$sha" ] || [ -n "$dirty" ]; then
  echo "commit changes before deploying" >&2
  exit 1
fi
commit=$(git rev-parse HEAD)
built_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/pkg"

GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -X winemap/internal/server.Commit=$commit -X winemap/internal/server.BuiltAt=$built_at" -o "$out/pkg/server" ./cmd/server
(cd web && npm ci --no-audit --no-fund && npm run build)
cp -R web/dist "$out/pkg/web"
cp -R content "$out/pkg/content"
mkdir -p "$out/pkg/tools" && cp deploy/warm_ign.py "$out/pkg/tools/"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$out/release.tgz" -C "$out/pkg" .
echo "release $sha"

aws s3 cp --only-show-errors "$out/release.tgz" "s3://$WINEMAP_BUCKET/releases/$sha.tar.gz"
# Record previous/new code and data only after the server health check succeeds.
on_server "previous=\$(readlink -f /srv/winemap/current); previous_data=\$(readlink -f /srv/winemap/data/current); /usr/local/bin/winemap-deploy $sha && echo $built_at \$previous $commit \$previous_data \$(readlink -f /srv/winemap/data/current) >> /srv/winemap/releases/deployments.log"
# HTML entry points (the server's handleStatic routes) and the API, whose code
# ships here and whose responses can live a day at the edges (/api/us-vineyards
# up to 8 with stale-while-revalidate). Tiles and /data/* stay cached: /assets/*
# is hashed and /data/*.geojson revalidates after 5 minutes. By hand, only when
# a release changes them under the same URL: "/fonts/*" (immutable, not hashed),
# "/ign/*" (map provider, up to 30 days), "/tiles/*" (tile rendering, 1 day).
# Exact paths where possible: CloudFront rate-limits wildcard invalidations.
html=(/ '/?*' /index.html /about /guide /privacy /terms /refund /contact /releases /business
  '/fr/*' '/it/*' '/es/*' '/en/*' '/ja/*' '/ko/*' '/s/*' /p/demo /w/demo /demo/singlefile)
invalidate_cdn "${html[@]}" '/api/*'
