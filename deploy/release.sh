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
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$out/release.tgz" -C "$out/pkg" .
echo "release $sha"

aws s3 cp --only-show-errors "$out/release.tgz" "s3://$WINEMAP_BUCKET/releases/$sha.tar.gz"
# Record previous/new code and data only after the server health check succeeds.
on_server "previous=\$(readlink -f /srv/winemap/current); previous_data=\$(readlink -f /srv/winemap/data/current); /usr/local/bin/winemap-deploy $sha && echo $built_at \$previous $commit \$previous_data \$(readlink -f /srv/winemap/data/current) >> /srv/winemap/releases/deployments.log"
# One path per deploy: the first 1,000 invalidation paths a month are free.
# Only the API needs it. Its code ships here and its responses can live a day at
# the edges (/api/us-vineyards up to 8 with stale-while-revalidate). HTML is
# no-cache, so the edges check it with the server on every request, and
# /data/*.geojson expires after 5 minutes.
# Not "/*": it costs the same, but the server has only the current release's
# /assets/*, and tabs opened before the deploy still load the previous release's
# lazy chunks from the edges.
# By hand, only when a release changes them under the same URL: "/fonts/*"
# (immutable, not hashed), "/tiles/*" (tile rendering, 1 day).
invalidate_cdn '/api/*'
