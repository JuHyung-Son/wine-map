#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .tmp
export TMPDIR="$PWD/.tmp"

node --test scripts/check-no-frame-render.test.mjs
npm --prefix web run check:no-frame-render

go vet ./...
go test ./...
scripts/staticcheck.sh ./...

python3 -m unittest discover -s deploy/terraform/contact_notify -p 'test_*.py'
python3 -m unittest discover -s deploy/terraform/support_forward -p 'test_*.py'
python3 -m unittest discover -s deploy/terraform/health_check -p 'test_*.py'
python3 -m unittest discover -s deploy -p 'ses_smtp_password_test.py'
python3 -m unittest discover -s deploy -p 'r2_current_test.py'

cd web
npm ci
npm run typecheck
npm test
npm run check:features
npm run build
