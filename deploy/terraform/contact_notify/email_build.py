"""Plain-text email for one spooled message: a contact form or onboarding mail.

No AWS calls. The operator address is not an argument and is never written
into the subject, body, or Reply-To.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

SUBJECT_KIND_LIMIT = 40
SUBJECT_PREVIEW = 60
SUBJECT_WELCOME_LIMIT = 200
_KST = timezone(timedelta(hours=9))
_LOCAL = r"[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*"
_DOMAIN = r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+"
_EMAIL = re.compile(rf"^{_LOCAL}@{_DOMAIN}$")
_SPOOL_KEY = re.compile(r"contact/[0-9]{8}T[0-9]{6}Z-[0-9a-f]{12}\.json\Z")
_TIME = re.compile(
    r"^(?P<head>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(?P<frac>\d+))?(?P<tz>Z|[+-]\d{2}:\d{2})$"
)


class NotifyError(Exception):
    """Generic failure. The message must not include an address or a body."""


@dataclass(frozen=True)
class OutboundEmail:
    source: str
    subject: str
    body: str
    reply_to: str | None


def bare_email(value: object) -> str | None:
    """One address, with no display name and no header breaks, or None."""
    if not isinstance(value, str):
        return None
    if value != value.strip() or any(ord(ch) < 33 or ord(ch) == 127 for ch in value):
        return None
    if len(value) > 254 or not _EMAIL.fullmatch(value):
        return None
    return value


def one_line(value: object, limit: int | None = None) -> str:
    """Collapse control characters so a value cannot break an email header."""
    if not isinstance(value, str):
        return ""
    cleaned = "".join(" " if ord(ch) < 32 or ord(ch) == 127 else ch for ch in value)
    text = " ".join(cleaned.split())
    if limit is not None:
        return text[:limit]
    return text


def log_label(key: str) -> str:
    """Spool names are safe to log. Anything else might be an address or text."""
    if isinstance(key, str) and _SPOOL_KEY.fullmatch(key):
        return key
    return "unrecognized-key"


def _parse_time(value: object) -> datetime | None:
    if not isinstance(value, str):
        return None
    match = _TIME.fullmatch(value.strip())
    if not match:
        return None
    frac = match.group("frac") or ""
    tz = match.group("tz")
    if tz == "Z":
        tz = "+00:00"
    text = match.group("head")
    if frac:
        text += "." + frac[:6]
    text += tz
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return None
    return parsed


def build_email(payload: object, *, sender: str) -> OutboundEmail:
    if bare_email(sender) is None:
        raise NotifyError("unsafe sender")
    if not isinstance(payload, dict):
        payload = {}
    kind = one_line(payload.get("kind"), SUBJECT_KIND_LIMIT) or "none"
    preview = one_line(payload.get("message"), SUBJECT_PREVIEW)
    subject = f"[WineGIS 문의][{kind}] {preview}".rstrip()
    reply = bare_email(payload.get("reply"))
    raw_reply = payload.get("reply")
    if reply:
        reply_line = reply
    elif isinstance(raw_reply, str) and raw_reply.strip():
        reply_line = "(omitted: not a valid email)"
    else:
        reply_line = "(none)"
    when = _parse_time(payload.get("time"))
    if when is None:
        utc_line = one_line(payload.get("time"), 80) or "(unknown)"
        kst_line = "(unknown)"
    else:
        utc_line = when.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        kst_line = when.astimezone(_KST).strftime("%Y-%m-%d %H:%M:%S KST")
    page = one_line(payload.get("page"), 300) or "(none)"
    region = one_line(payload.get("region"), 40)
    message = payload.get("message")
    if not isinstance(message, str):
        message = ""
    elif len(message) > 100_000:
        message = message[:100_000] + "\n[truncated]"
    lines = [f"Kind: {kind}", f"Page: {page}"]
    if region:
        lines.append(f"Region: {region}")
    lines.extend([f"Time: {utc_line}", f"Time (KST): {kst_line}", f"Reply: {reply_line}", "", message])
    body = "\n".join(lines)
    return OutboundEmail(source=sender, subject=subject, body=body, reply_to=reply)


def build_welcome(payload: dict, *, sender: str, support: str) -> tuple[OutboundEmail, str]:
    """The mail to a new customer, as the server wrote it, and its recipient."""
    recipient = bare_email(payload.get("to"))
    subject = one_line(payload.get("subject"), SUBJECT_WELCOME_LIMIT)
    body = payload.get("message")
    if recipient is None or bare_email(support) is None or not subject or not isinstance(body, str) or not body:
        raise NotifyError("incomplete welcome mail")
    return OutboundEmail(source=sender, subject=subject, body=body, reply_to=support), recipient


def send_email_args(mail: OutboundEmail, recipient: str) -> dict:
    """SES SendEmail arguments. ReplyToAddresses is omitted unless it is safe."""
    if bare_email(recipient) is None or bare_email(mail.source) is None:
        raise NotifyError("unsafe address")
    if mail.reply_to is not None and bare_email(mail.reply_to) is None:
        raise NotifyError("unsafe address")
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in mail.subject):
        raise NotifyError("unsafe subject")
    args: dict = {
        "Source": mail.source,
        "Destination": {"ToAddresses": [recipient]},
        "Message": {
            "Subject": {"Data": mail.subject, "Charset": "UTF-8"},
            "Body": {"Text": {"Data": mail.body, "Charset": "UTF-8"}},
        },
    }
    if mail.reply_to:
        args["ReplyToAddresses"] = [mail.reply_to]
    return args
