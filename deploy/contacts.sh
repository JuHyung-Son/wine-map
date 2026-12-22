#!/bin/bash
# Download contact-form and onboarding messages from S3 and print the ones not seen yet.
#   AWS_PROFILE=sonju0427 WINEMAP_BUCKET=... deploy/contacts.sh
# S3 remains the record. When contact_notify_email is set, new contact/*.json
# objects are also emailed to the operator; this script is the backup reader.
# Messages are kept in .data/contact-inbox (gitignored) and expire in S3
# after a year. The token of a customer's private edit link is hidden in the
# output; the downloaded file has it. The operator address is not stored in this repository.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${WINEMAP_BUCKET:?set WINEMAP_BUCKET (terraform output artifact_bucket)}"
export AWS_REGION="${AWS_REGION:-ap-northeast-2}"

inbox=.data/contact-inbox
mkdir -p "$inbox"
before=$(find "$inbox" -name '*.json' | sort)
aws s3 sync --only-show-errors "s3://$WINEMAP_BUCKET/contact/" "$inbox/"
after=$(find "$inbox" -name '*.json' | sort)
new=$(comm -13 <(printf '%s\n' "$before") <(printf '%s\n' "$after") | sed '/^$/d')
if [ -z "$new" ]; then
  echo "새 문의 없음 (전체 $(printf '%s\n' "$after" | sed '/^$/d' | wc -l | tr -d ' ')건)"
  exit 0
fi
while IFS= read -r f; do
  echo "── $(basename "$f" .json)"
  python3 -c '
import json, re, sys
m = json.load(open(sys.argv[1], encoding="utf-8"))
print("[%s] %s %s %s" % (m["kind"], m.get("region") or "-", m.get("reply") or "(답장 주소 없음)", m.get("page") or ""))
print(re.sub(r"token=[\w-]+", "token=(숨김)", m["message"]))
' "$f"
done <<<"$new"
