"""Turn a new IAM access key into SES SMTP settings for Gmail "Send mail as".

Reads `aws iam create-access-key --output json` on stdin and writes the SMTP
host, user name, and password to --out (created with mode 600, never
overwritten). Nothing secret is printed. Run through
deploy/ses-smtp-credentials.sh.

SMTP password: AWS SigV4-style derivation from the secret access key
(https://docs.aws.amazon.com/ses/latest/dg/smtp-credentials.html).
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import os
import re
import sys
from datetime import datetime, timezone

_DATE = "11111111"
_SERVICE = "ses"
_MESSAGE = "SendRawEmail"
_TERMINAL = "aws4_request"
_VERSION = 0x04
_REGION = re.compile(r"[a-z]{2}(-[a-z]+)+-[0-9]\Z")
_KEY_ID = re.compile(r"[A-Z0-9]{16,128}\Z")


def _sign(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def smtp_password(secret_access_key: str, region: str) -> str:
    if not secret_access_key:
        raise ValueError("empty secret")
    if not _REGION.fullmatch(region):
        raise ValueError("bad region")
    sig = _sign(("AWS4" + secret_access_key).encode("utf-8"), _DATE)
    for part in (region, _SERVICE, _TERMINAL, _MESSAGE):
        sig = _sign(sig, part)
    return base64.b64encode(bytes([_VERSION]) + sig).decode("ascii")


def render(key_id: str, password: str, region: str, user: str, created: str) -> str:
    return "\n".join(
        [
            '# WineGIS: Gmail "Send mail as" support@winegis.com through Amazon SES',
            "# Secret. Do not copy into the repository, chat, or logs.",
            f"host=email-smtp.{region}.amazonaws.com",
            "port=587",
            "security=STARTTLS (Gmail: Secured connection using TLS)",
            f"username={key_id}",
            f"password={password}",
            f"iam_user={user}",
            f"created={created}",
            "",
        ]
    )


def write_secret_file(path: str, text: str) -> None:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)
    os.chmod(path, 0o600)


def main(argv: list[str] | None = None, stdin=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--region", required=True)
    parser.add_argument("--user", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args(argv)
    stdin = stdin or sys.stdin
    key_id = ""
    try:
        data = json.load(stdin)
        key = data["AccessKey"]
        key_id = key["AccessKeyId"]
        secret = key["SecretAccessKey"]
        if not isinstance(key_id, str) or not _KEY_ID.fullmatch(key_id):
            key_id = ""
            raise ValueError("bad access key id")
        if not isinstance(secret, str):
            raise ValueError("bad secret")
        created = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        text = render(key_id, smtp_password(secret, args.region), args.region, args.user, created)
        write_secret_file(args.out, text)
    except Exception as exc:
        reason = type(exc).__name__
        print(f"failed: {reason}. Nothing secret was printed.", file=sys.stderr)
        if key_id:
            print(
                f"An access key may have been created without being saved: delete it with\n"
                f"  aws iam delete-access-key --user-name {args.user} --access-key-id {key_id}",
                file=sys.stderr,
            )
        return 1
    print(f"wrote {args.out} (mode 600)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
