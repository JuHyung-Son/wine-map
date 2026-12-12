"""Build the message that forwards one email received for support@.

No AWS calls. The forward is a new message from support@, addressed (To) to
support@ as well: the operator is only the SES envelope destination, and
Gmail sees the forward as sent to support@ and replies from it. The handler
passes the operator address as `hidden` only so that values copied from the
original (From name, Reply-To, Subject) cannot carry it into a header.

The original text/HTML bodies are copied for reading, and the original is
attached unchanged as message/rfc822 (all attachments, inline images, and
headers stay in it; a file attachment when its lines are not SMTP-safe).
None of the original top-level headers are reused, so DKIM-Signature,
Return-Path, Sender, and Message-ID cannot break SPF/DMARC for the forward.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass
from email import policy
from email.generator import BytesGenerator
from email.headerregistry import Address
from email.message import EmailMessage, MIMEPart
from email.parser import BytesParser
from email.utils import formatdate

# SES v1 SendRawEmail accepts 10 MB per message. Headroom for the headers SES
# adds (DKIM-Signature, Message-ID, Feedback-ID).
MAX_RAW = 10 * 1024 * 1024 - 64 * 1024
NOTICE_TEXT_LIMIT = 64 * 1024
SUBJECT_LIMIT = 250
NAME_LIMIT = 64
VIA = " via WineGIS"
HIDDEN_MARK = "[hidden]"

_LOCAL = r"[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*"
_DOMAIN = r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+"
_EMAIL = re.compile(rf"^{_LOCAL}@{_DOMAIN}$")
_MESSAGE_ID = re.compile(r"[A-Za-z0-9]{1,128}\Z")
_PARSE = policy.default
# Parts written here are 7-bit; only an 8-bit original is carried as 8bit.
_SMTP = policy.SMTP.clone(cte_type="7bit")


class ForwardError(Exception):
    """Generic failure. The message must not include an address or a body."""


@dataclass(frozen=True)
class Forward:
    raw: bytes
    oversized: bool


class _Generator(BytesGenerator):
    # The stock generator encodes message/rfc822 payloads as strict ASCII.
    # Surrogate escapes carry the original 8-bit bytes through unchanged.
    def _encode(self, s):
        return s.encode("ascii", "surrogateescape")


def bare_email(value: object) -> str | None:
    """One plain address, with no display name and no header breaks, or None."""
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
    cleaned = "".join(" " if ord(ch) < 32 or 127 <= ord(ch) < 160 else ch for ch in value)
    text = " ".join(cleaned.split())
    if limit is not None:
        return text[:limit].rstrip()
    return text


def safe_message_id(value: object) -> str | None:
    """SES message ids are alphanumeric. Anything else is not logged or used as a key."""
    if isinstance(value, str) and _MESSAGE_ID.fullmatch(value):
        return value
    return None


def verdict_failed(receipt: object) -> bool:
    """True when SES marked the message as spam or as carrying a virus."""
    if not isinstance(receipt, dict):
        return False
    for name in ("spamVerdict", "virusVerdict"):
        verdict = receipt.get(name)
        if isinstance(verdict, dict) and verdict.get("status") == "FAIL":
            return True
    return False


def _header(msg: EmailMessage, name: str) -> str:
    try:
        value = msg.get(name)
    except Exception:
        return ""
    return str(value) if value is not None else ""


def _addresses(msg: EmailMessage, name: str) -> list[Address]:
    """Valid plain addresses from one header, with cleaned display names."""
    try:
        value = msg.get(name)
        found = list(getattr(value, "addresses", ()) or ())
    except Exception:
        return []
    out: list[Address] = []
    for addr in found:
        try:
            spec = bare_email(addr.addr_spec)
        except Exception:
            continue
        if spec is None:
            continue
        out.append(Address(display_name=one_line(addr.display_name, NAME_LIMIT), addr_spec=spec))
    return out


def _reply_to(msg: EmailMessage) -> list[Address]:
    seen: set[str] = set()
    out: list[Address] = []
    for addr in _addresses(msg, "From")[:1] + _addresses(msg, "Reply-To"):
        key = addr.addr_spec.lower()
        if key not in seen:
            seen.add(key)
            out.append(addr)
    return out


def _sender_label(msg: EmailMessage) -> str:
    found = _addresses(msg, "From")
    if found:
        return found[0].display_name or found[0].addr_spec
    return one_line(_header(msg, "From"), NAME_LIMIT) or "Unknown sender"


def _text(part: MIMEPart | None) -> str | None:
    if part is None:
        return None
    try:
        content = part.get_content()
    except Exception:
        data = part.get_payload(decode=True) or b""
        content = data.decode("utf-8", "replace")
    if isinstance(content, bytes):
        content = content.decode("utf-8", "replace")
    return content if isinstance(content, str) else None


def _bodies(msg: EmailMessage) -> tuple[str | None, str | None]:
    try:
        plain = _text(msg.get_body(preferencelist=("plain",)))
        html = _text(msg.get_body(preferencelist=("html",)))
    except Exception:
        return None, None
    return plain, html


def _preface(msg: EmailMessage, sender: str) -> str:
    origin = _addresses(msg, "From")
    lines = [
        f"Forwarded by WineGIS from {sender}.",
        f"From: {origin[0] if origin else one_line(_header(msg, 'From'), 200) or '(none)'}",
        f"Date: {one_line(_header(msg, 'Date'), 100) or '(none)'}",
        f"Subject: {one_line(_header(msg, 'Subject'), SUBJECT_LIMIT) or '(none)'}",
    ]
    return "\n".join(lines)


def _original_part(raw: bytes) -> MIMEPart:
    part = MIMEPart(policy=_SMTP)
    data = re.sub(rb"\r?\n", b"\r\n", raw)
    lines_ok = all(len(line) <= 998 for line in data.split(b"\r\n"))
    if lines_ok and b"\r" not in data.replace(b"\r\n", b"") and b"\x00" not in data:
        part.set_content(
            data,
            maintype="message",
            subtype="rfc822",
            cte="7bit" if data.isascii() else "8bit",
            disposition="attachment",
            filename="original.eml",
        )
    else:
        # message/rfc822 may not be base64 (RFC 2046), and SMTP lines stop at
        # 998 bytes, so such an original goes as a plain file.
        part.set_content(raw, maintype="application", subtype="octet-stream", filename="original.eml")
    return part


def _mask(text: str, hidden: tuple[str, ...]) -> str:
    for addr in hidden:
        text = re.sub(re.escape(addr), HIDDEN_MARK, text, flags=re.IGNORECASE)
    return text


def _envelope(msg: EmailMessage, *, sender: str, hidden: tuple[str, ...]) -> EmailMessage:
    out = EmailMessage(policy=_SMTP)
    label = _mask(_sender_label(msg), hidden)
    out["From"] = Address(display_name=one_line(label + VIA, NAME_LIMIT + len(VIA)), addr_spec=sender)
    out["To"] = sender
    reply = [
        Address(display_name=_mask(a.display_name, hidden), addr_spec=a.addr_spec)
        for a in _reply_to(msg)
        if a.addr_spec.lower() not in hidden
    ]
    if reply:
        out["Reply-To"] = reply
    out["Subject"] = _mask(one_line(_header(msg, "Subject"), SUBJECT_LIMIT), hidden) or "(no subject)"
    out["Date"] = formatdate(usegmt=True)
    return out


def _render(msg: EmailMessage) -> bytes:
    buf = io.BytesIO()
    _Generator(buf, policy=_SMTP).flatten(msg)
    return buf.getvalue()


def build_forward(
    raw: bytes, *, sender: str, location: str, hidden: tuple[str, ...] = (), limit: int = MAX_RAW
) -> Forward:
    """The forward, or a short notice pointing at `location` when it is too large.

    No header of the result contains an address in `hidden`.
    """
    if bare_email(sender) is None or any(bare_email(addr) is None for addr in hidden):
        raise ForwardError("unsafe address")
    hidden = tuple(addr.lower() for addr in hidden)
    if not isinstance(raw, (bytes, bytearray)) or not raw:
        raise ForwardError("empty message")
    raw = bytes(raw)
    original = BytesParser(policy=_PARSE).parsebytes(raw)
    plain, html = _bodies(original)
    preface = _preface(original, sender)

    if len(raw) < limit:
        out = _envelope(original, sender=sender, hidden=hidden)
        if plain is None and html is None:
            plain = "(No text part. Open the attached original.eml.)"
        out.set_content(preface + "\n\n" + (plain if plain is not None else "(See the HTML part.)"))
        if html is not None:
            out.add_alternative(html, subtype="html")
        out.make_mixed()
        out.attach(_original_part(raw))
        data = _render(out)
        if len(data) <= limit:
            return Forward(raw=data, oversized=False)

    text = plain or ""
    if len(text) > NOTICE_TEXT_LIMIT:
        text = text[:NOTICE_TEXT_LIMIT] + "\n[truncated]"
    notice = (
        f"{preface}\n\n"
        f"This message was too large to forward ({len(raw)} bytes received).\n"
        f"The original is kept for 365 days at {location}\n"
    )
    for body in (notice + "\nText part:\n\n" + text if text else notice, notice):
        out = _envelope(original, sender=sender, hidden=hidden)
        out.set_content(body)
        data = _render(out)
        if len(data) <= limit:
            return Forward(raw=data, oversized=True)
    raise ForwardError("notice too large")
