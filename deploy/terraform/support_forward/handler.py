"""Forward one email received for support@ (SES receipt rule, Lambda action).

The S3 action runs first and stores the raw message at INBOUND_PREFIX +
message id. FORWARD_TO is only the SES envelope destination; the forward's
To header is support@. Do not log that value, an address, a subject, or a
body: log lines carry only the SES message id and an outcome.
"""

from __future__ import annotations

import os

from forward_build import ForwardError, bare_email, build_forward, safe_message_id, verdict_failed

_s3 = None
_ses = None


def _clients():
    global _s3, _ses
    if _s3 is None:
        import boto3

        _s3 = boto3.client("s3")
        _ses = boto3.client("ses", region_name=os.environ.get("SEND_REGION", "ap-northeast-2"))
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


def _records(event: object) -> list:
    records = event.get("Records") if isinstance(event, dict) else None
    return records if isinstance(records, list) else []


def handler(event, _context):
    recipient = os.environ.get("FORWARD_TO", "")
    sender = os.environ.get("SUPPORT_SENDER", "")
    bucket = os.environ.get("INBOUND_BUCKET", "")
    prefix = os.environ.get("INBOUND_PREFIX", "inbound/")
    if bare_email(recipient) is None or bare_email(sender) is None or not bucket:
        print("forward failed error=MissingConfiguration")
        raise ForwardError("forward failed")
    records = _records(event)
    if not records:
        print("forward failed error=BadEvent")
        raise ForwardError("forward failed")
    s3, ses = _clients()
    for record in records:
        ses_event = record.get("ses") if isinstance(record, dict) else None
        if not isinstance(ses_event, dict):
            print("skip unexpected record")
            continue
        mail = ses_event.get("mail")
        message_id = safe_message_id(mail.get("messageId") if isinstance(mail, dict) else None)
        if message_id is None:
            print("skip unrecognized message id")
            continue
        if verdict_failed(ses_event.get("receipt")):
            print(f"drop verdict=FAIL message_id={message_id}")
            continue
        key = prefix + message_id
        try:
            raw = s3.get_object(Bucket=bucket, Key=key)["Body"].read()
        except Exception as exc:
            print(f"forward failed message_id={message_id} error={_error_code(exc)}")
            raise ForwardError("forward failed") from None
        try:
            fwd = build_forward(raw, sender=sender, location=f"s3://{bucket}/{key}", hidden=(recipient,))
            ses.send_raw_email(Source=sender, Destinations=[recipient], RawMessage={"Data": fwd.raw})
        except ForwardError:
            print(f"forward failed message_id={message_id} error=Unforwardable")
            raise
        except Exception as exc:
            print(f"forward failed message_id={message_id} error={_error_code(exc)}")
            raise ForwardError("forward failed") from None
        outcome = "notice" if fwd.oversized else "forwarded"
        print(f"{outcome} message_id={message_id}")
    return {"ok": True}
