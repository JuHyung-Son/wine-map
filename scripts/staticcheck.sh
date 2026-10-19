#!/bin/sh
# Pinned local tool; do not replace the developer's global Go tools.
set -eu
cd "$(dirname "$0")/.."
mkdir -p .tmp/tools
export TMPDIR="$PWD/.tmp"
version=v0.8.2
if [ ! -x .tmp/tools/staticcheck ] || ! .tmp/tools/staticcheck -version | grep -q '(0.8.2)$'; then
  GOBIN="$PWD/.tmp/tools" go install "honnef.co/go/tools/cmd/staticcheck@$version"
fi
exec .tmp/tools/staticcheck "$@"
