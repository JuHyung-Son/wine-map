#!/bin/bash
# Build and deploy the code (server + web + content) at the current commit.
#   deploy/release.sh            build, upload, switch on the server
# CI runs the same script on every push to main.
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/lib.sh

sha=$(git rev-parse --short=12 HEAD 2>/dev/null || true)
dirty=$(git status --porcelain 2>/dev/null || true)
if [ -z "$sha" ] || [ -n "$dirty" ]; then
  if [ "${ALLOW_UNCOMMITTED:-}" != 1 ]; then
    echo "uncommitted changes; commit first, or ALLOW_UNCOMMITTED=1 to release by content hash" >&2
    exit 1
  fi
  sha="" # set from the tarball below
fi

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/pkg"

GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o "$out/pkg/server" ./cmd/server
(cd web && npm ci --no-audit --no-fund && npm run build)
cp -R web/dist "$out/pkg/web"
cp -R content "$out/pkg/content"
mkdir -p "$out/pkg/tools" && cp deploy/warm_ign.py "$out/pkg/tools/"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$out/release.tgz" -C "$out/pkg" .
# uncommitted release: named by its content (still hex, as winemap-deploy expects)
[ -n "$sha" ] || sha=$(shasum -a 256 "$out/release.tgz" | cut -c1-12)
echo "release $sha"

aws s3 cp --only-show-errors "$out/release.tgz" "s3://$WINEMAP_BUCKET/releases/$sha.tar.gz"
on_server "/usr/local/bin/winemap-deploy $sha"
invalidate_cdn
