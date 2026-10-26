#!/bin/bash
# Run on the existing server before deploying a binary with -share-dir support.
# Does not restart the service or change IAM, EC2, or existing shared data.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "run as root" >&2; exit 1; }
test -x /srv/winemap/current/server
dropin=/etc/systemd/system/winemap.service.d/shares.conf
[ ! -e "$dropin" ] || { echo "shares.conf already exists; inspect before changing" >&2; exit 1; }
install -d -o winemap -g winemap -m 750 /srv/winemap/shares
install -d /etc/systemd/system/winemap.service.d
cat > "$dropin" <<'UNIT'
[Service]
ExecStart=
ExecStart=/srv/winemap/current/server -addr 0.0.0.0:8090 -data /srv/winemap/data/current -web /srv/winemap/current/web -content /srv/winemap/current/content -ign-cache /srv/winemap/cache/ign -contact-dir /srv/winemap/contact -share-dir /srv/winemap/shares
ReadWritePaths=/srv/winemap/shares
UNIT
systemctl daemon-reload
echo "Prepared. Deploy the new binary before restarting."
echo "Old-binary rollback: remove only shares.conf, daemon-reload, then restart winemap. Keep /srv/winemap/shares."
