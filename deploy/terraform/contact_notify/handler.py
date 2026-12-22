"""Deliver one spooled message by email.

_ROUTES picks the recipient by kind: SUPPORT_EMAIL for onboarding news, the
customer for the welcome mail, and CONTACT_NOTIFY_EMAIL for everything else.
Do not log an address or a message body. S3 stays the record when sending fails.
"""

from __future__ import annotations

import json
import os
import urllib.parse

from email_build import NotifyError, bare_email, build_email, build_welcome, log_label, send_email_args

_MAX_OBJECT = 256 * 1024
_s3 = None
_ses = None


def _clients():
    global _s3, _ses
    if _s3 is None:
        import boto3

        _s3 = boto3.client("s3")
        _ses = boto3.client("ses")
    return _s3, _ses


def _error_code(exc: Exception) -> str:
    response = getattr(exc, "response", None)
    if isinstance(response, dict):
        err = response.get("Error")
        if isinstance(err, dict) and isinstance(err.get("Code"), str):
            code = err["Code"]
            if code.isascii() and " " not in code and len(code) <= 64:
                return code
    name = type(exc).__name__
    if name.isascii() and name.isidentifier():
        return name
    return "Error"


def _object_key(record: object) -> str | None:
    if not isinstance(record, dict):
        return None
    s3 = record.get("s3")
    if not isinstance(s3, dict):
        return None
    bucket = s3.get("bucket")
    obj = s3.get("object")
    if not isinstance(bucket, dict) or not isinstance(obj, dict):
        return None
    key = obj.get("key")
    name = bucket.get("name")
    if not isinstance(key, str) or not isinstance(name, str) or not name:
        return None
    return urllib.parse.unquote_plus(key)


def _wanted(key: str) -> bool:
    return key.startswith("contact/") and key.endswith(".json") and "/." not in key


def _load(data: bytes) -> tuple[dict | None, str | None]:
    if len(data) > _MAX_OBJECT:
        return None, "oversized"
    try:
        payload = json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None, "malformed"
    if not isinstance(payload, dict):
        return None, "malformed"
    return payload, None


def _read(s3, bucket: str, key: str) -> tuple[dict | None, str | None]:
    obj = s3.get_object(Bucket=bucket, Key=key)
    return _load(obj["Body"].read(_MAX_OBJECT + 1))


def _to_contact(payload, sender):
    return build_email(payload, sender=sender), os.environ.get("CONTACT_NOTIFY_EMAIL", "")


def _to_support(payload, sender):
    return build_email(payload, sender=sender), os.environ.get("SUPPORT_EMAIL", "")


def _to_customer(payload, sender):
    return build_welcome(payload, sender=sender, support=os.environ.get("SUPPORT_EMAIL", ""))


# The kinds of internal/onboarding/mail.go. The contact form cannot produce them.
_ROUTES = {
    "onboarding": _to_support,
    "onboarding_edit": _to_support,
    "subscription": _to_support,
    "onboarding_welcome": _to_customer,
}


def _compose(payload, sender):
    """The mail and its recipient."""
    kind = payload.get("kind")
    route = _ROUTES.get(kind, _to_contact) if isinstance(kind, str) else _to_contact
    return route(payload, sender)


def handler(event, _context):
    recipient = os.environ.get("CONTACT_NOTIFY_EMAIL", "")
    sender = os.environ.get("SES_SENDER", "no-reply@winegis.com")
    if bare_email(recipient) is None or bare_email(sender) is None:
        print("send failed error=MissingConfiguration")
        raise NotifyError("send failed")
    s3, ses = _clients()
    records = event.get("Records") if isinstance(event, dict) else None
    if not isinstance(records, list):
        print("send failed error=BadEvent")
        raise NotifyError("send failed")
    for record in records:
        key = _object_key(record)
        if key is None or not _wanted(key):
            print("skip unexpected record")
            continue
        label = log_label(key)
        bucket = record["s3"]["bucket"]["name"]
        try:
            payload, problem = _read(s3, bucket, key)
        except Exception as exc:
            print(f"send failed key={label} error={_error_code(exc)}")
            raise NotifyError("send failed") from None
        if problem or payload is None:
            print(f"skip {problem or 'malformed'} key={label}")
            continue
        try:
            mail, to = _compose(payload, sender)
            ses.send_email(**send_email_args(mail, to))
        except NotifyError:
            print(f"send failed key={label} error=UnsafeContent")
            raise
        except Exception as exc:
            print(f"send failed key={label} error={_error_code(exc)}")
            raise NotifyError("send failed") from None
        print(f"sent key={label}")
    return {"ok": True}
