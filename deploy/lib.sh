#!/bin/bash
# Shared helpers: run a command on the server through SSM and wait for it.
# Needs WINEMAP_BUCKET, WINEMAP_INSTANCE (terraform outputs) and AWS
# credentials (local: AWS_PROFILE=sonju0427; CI: OIDC role).
set -euo pipefail

: "${WINEMAP_BUCKET:?set WINEMAP_BUCKET (terraform output artifact_bucket)}"
: "${WINEMAP_INSTANCE:?set WINEMAP_INSTANCE (terraform output instance_id)}"
export AWS_REGION="${AWS_REGION:-ap-northeast-2}"

# on_server <command line>: prints the command output, fails if it failed.
on_server() {
  local id status
  id=$(aws ssm send-command \
    --instance-ids "$WINEMAP_INSTANCE" \
    --document-name AWS-RunShellScript \
    --parameters "commands=[\"$1\"]" \
    --timeout-seconds 900 \
    --query Command.CommandId --output text)
  for _ in $(seq 1 180); do
    sleep 5
    status=$(aws ssm get-command-invocation --command-id "$id" --instance-id "$WINEMAP_INSTANCE" --query Status --output text 2>/dev/null || echo Pending)
    case "$status" in
      Pending | InProgress | Delayed) continue ;;
      *) break ;;
    esac
  done
  aws ssm get-command-invocation --command-id "$id" --instance-id "$WINEMAP_INSTANCE" \
    --query '[StandardOutputContent,StandardErrorContent]' --output text
  [ "$status" = Success ]
}

# invalidate_cdn <path>...: drop the cached responses under these paths at
# CloudFront. Name only what changed: "/*" would also empty the tile caches of
# every edge. Each path counts once, wildcard or not; the first 1,000 a month
# are free.
invalidate_cdn() {
  : "${WINEMAP_DISTRIBUTION:?set WINEMAP_DISTRIBUTION (terraform output distribution_id)}"
  [ $# -gt 0 ] || { echo "invalidate_cdn: no paths given" >&2; return 2; }
  local id
  id=$(aws cloudfront create-invalidation --distribution-id "$WINEMAP_DISTRIBUTION" \
    --paths "$@" --query Invalidation.Id --output text)
  echo "CloudFront invalidation $id started for $* (takes a minute or two)"
}
