#!/bin/bash
# Upload the PMTiles archives and the elevation grid (dem/*.bin, for slope and
# aspect) of .data/build to Cloudflare R2, where the tile Worker
# (deploy/cloudflare-tiles) reads them. Nothing is deleted, and files that
# are already there are skipped, so an interrupted run can simply be repeated.
#
#   deploy/upload-r2.sh [--dry-run] [--method s3|wrangler] [version]
#
# With a version (use the one given to upload-data.sh) the archives go to
# v/<version>/ and are served under https://<host>/v/<version>/tiles/... as
# immutable, so never reuse a version for different data. Without one they
# replace the archives behind https://<host>/tiles/..., cached for a day.
#
# Environment:
#   R2_ACCOUNT_ID, R2_BUCKET                  always
#   R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY    s3: an R2 API token (or the usual
#                                             AWS_* variables / AWS_PROFILE)
#   CLOUDFLARE_API_TOKEN                      wrangler: optional after `wrangler login`
#   WINEMAP_BUILD_DIR                         default .data/build
set -euo pipefail
cd "$(dirname "$0")/.."

usage() { sed -n '2,/^set -euo/{/^#/s/^# \{0,1\}//p;}' "$0"; }
die() { echo "$*" >&2; exit 2; }

dry_run=
method=s3
version=
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) dry_run=1 ;;
    --method) method="${2:-}"; shift ;;
    --method=*) method="${1#*=}" ;;
    -h | --help) usage; exit 0 ;;
    -*) die "unknown option: $1" ;;
    *) [ -z "$version" ] || die "more than one version given"; version="$1" ;;
  esac
  [ $# -gt 0 ] && shift
done

[ "$method" = s3 ] || [ "$method" = wrangler ] || die "bad --method: '$method' (s3 or wrangler)"
[ -z "$version" ] || [[ "$version" =~ ^[A-Za-z0-9._-]{1,64}$ && ! "$version" =~ ^\.+$ ]] || die "bad version: $version"
: "${R2_ACCOUNT_ID:?set R2_ACCOUNT_ID (Cloudflare account id)}"
: "${R2_BUCKET:?set R2_BUCKET (bucket_name in deploy/cloudflare-tiles/wrangler.toml)}"
[[ "$R2_ACCOUNT_ID" =~ ^[0-9a-f]{32}$ ]] || die "R2_ACCOUNT_ID must be 32 hex digits"
[[ "$R2_BUCKET" =~ ^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$ ]] || die "bad R2_BUCKET: $R2_BUCKET"

build="${WINEMAP_BUILD_DIR:-.data/build}"
[ -f "$build/climats.pmtiles" ] || die "$build/climats.pmtiles is missing; run the pipeline first"

# Archives can be symlinks into another checkout.
files=()
while IFS= read -r f; do files+=("${f#"$build"/}"); done < <(find -L "$build" -type f -name '*.pmtiles' | LC_ALL=C sort)
grid=()
while IFS= read -r f; do grid+=("${f#"$build"/}"); done < <(find -L "$build/dem" -type f -name '*.bin' 2>/dev/null | LC_ALL=C sort)

prefix="${version:+v/$version/}"
endpoint="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"
echo "${#files[@]} archives, $method -> r2://$R2_BUCKET/$prefix"
for f in "${files[@]}"; do
  printf '  %6d MB  %s%s\n' "$(($(wc -c <"$build/$f") / 1000000))" "$prefix" "$f"
done
if [ "${#grid[@]}" -gt 0 ]; then
  echo "${#grid[@]} elevation files of 2 MB -> r2://$R2_BUCKET/${prefix}dem/"
else
  echo "warning: no $build/dem/*.bin, so the Worker answers 503 for slope and aspect" >&2
fi

if [ -z "$dry_run" ]; then
  # Same rule as release.sh and upload-data.sh.
  [ "$(git branch --show-current)" = master ] || { echo "upload only from master" >&2; exit 1; }
  [ -z "$(git status --porcelain)" ] || { echo "commit changes before uploading" >&2; exit 1; }
fi

if [ "$method" = s3 ]; then
  sync=(aws s3 sync "$build/" "s3://$R2_BUCKET/$prefix" --endpoint-url "$endpoint" --region auto --no-progress --exclude '*')
  archives=(--include '*.pmtiles' --content-type application/vnd.pmtiles)
  elevation=(--include 'dem/*.bin' --content-type application/octet-stream)
  if [ -n "$dry_run" ]; then
    echo "dry run, nothing sent: ${sync[*]} ${archives[*]}"
    [ "${#grid[@]}" -eq 0 ] || echo "dry run, nothing sent: ${sync[*]} ${elevation[*]}"
    exit 0
  fi
  command -v aws >/dev/null || die "aws CLI not found (or use --method wrangler)"
  if [ -n "${R2_ACCESS_KEY_ID:-}" ] && [ -n "${R2_SECRET_ACCESS_KEY:-}" ]; then
    # Do not let the site's AWS profile or session take precedence.
    unset AWS_PROFILE AWS_SESSION_TOKEN
    export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
  elif [ -z "${AWS_PROFILE:-}" ] && { [ -z "${AWS_ACCESS_KEY_ID:-}" ] || [ -z "${AWS_SECRET_ACCESS_KEY:-}" ]; }; then
    die "set R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY (R2 API token with Object Read & Write)"
  fi
  # Skip checksum trailers newer than some S3-compatible endpoints accept.
  export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
  "${sync[@]}" "${archives[@]}"
  [ "${#grid[@]}" -eq 0 ] || "${sync[@]}" "${elevation[@]}"
else
  # `wrangler r2 object put` takes one file of at most 315 MB, and always sends it.
  wrangler=deploy/cloudflare-tiles/node_modules/.bin/wrangler
  large=()
  for f in "${files[@]}"; do
    [ "$(wc -c <"$build/$f")" -le 315000000 ] || large+=("$f")
  done
  if [ "${#large[@]}" -gt 0 ]; then
    echo "over wrangler's 315 MB limit, use --method s3: ${large[*]}" >&2
    [ -n "$dry_run" ] || exit 1
  fi
  [ -n "$dry_run" ] || [ -x "$wrangler" ] || die "run npm ci in deploy/cloudflare-tiles first"
  export CLOUDFLARE_ACCOUNT_ID="$R2_ACCOUNT_ID"
  for f in "${files[@]}" ${grid[@]+"${grid[@]}"}; do
    type=application/vnd.pmtiles
    [[ "$f" != *.bin ]] || type=application/octet-stream
    put=("$wrangler" r2 object put "$R2_BUCKET/$prefix$f" "--file=$build/$f" "--content-type=$type" --remote)
    if [ -n "$dry_run" ]; then echo "dry run: ${put[*]}"; else "${put[@]}"; fi
  done
fi
[ -n "$dry_run" ] || echo "uploaded to r2://$R2_BUCKET/$prefix"
