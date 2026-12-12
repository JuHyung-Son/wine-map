#!/bin/bash
# Create an access key for the SES SMTP IAM user and save the Gmail
# "Send mail as" settings for support@winegis.com to ~/.winegis/ses-smtp.txt
# (mode 600). The secret key and SMTP password are never printed.
#   AWS_PROFILE=sonju0427 deploy/ses-smtp-credentials.sh
# The user is terraform output ses_smtp_user (support_mail.tf), so apply that
# first. To rotate: move the old file away, run this, update Gmail, then delete
# the old key with aws iam delete-access-key.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${AWS_PROFILE:?set AWS_PROFILE (sonju0427, or sjh when SSO has expired)}"
export AWS_PAGER=""
user="${SES_SMTP_USER:-wine-map-ses-smtp}"
region=ap-northeast-2
dir="$HOME/.winegis"
out="$dir/ses-smtp.txt"

if [ -e "$out" ]; then
  echo "$out already exists. Move it away before making a new key." >&2
  exit 1
fi
keys=$(aws iam list-access-keys --user-name "$user" --query 'length(AccessKeyMetadata)' --output text)
if [ "$keys" -ge 2 ]; then
  echo "$user already has $keys access keys (IAM allows 2). Delete an unused one first." >&2
  exit 1
fi

umask 077
mkdir -p "$dir"
chmod 700 "$dir"
aws iam create-access-key --user-name "$user" --output json |
  python3 deploy/ses_smtp_password.py --region "$region" --user "$user" --out "$out"
