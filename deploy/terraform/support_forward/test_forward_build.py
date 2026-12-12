import base64
import unittest
from email import policy
from email.parser import BytesParser

from forward_build import (
    ForwardError,
    build_forward,
    one_line,
    safe_message_id,
    verdict_failed,
)

SENDER = "support@winegis.com"
RECIPIENT = "inbox@example.com"
LOCATION = "s3://bucket/inbound/abc123"


def raw_mail(headers: str, body: str = "Hello from the visitor.\r\n") -> bytes:
    return (headers.strip("\r\n").replace("\n", "\r\n") + "\r\n\r\n" + body).encode("utf-8")


SIMPLE = raw_mail(
    """Return-Path: <bounce@mailer.example.org>
Received: from mx.example.org by inbound-smtp.us-east-1.amazonaws.com
DKIM-Signature: v=1; a=rsa-sha256; d=example.org; s=s1; b=abc
Sender: list@example.org
Message-ID: <orig-1@example.org>
From: Alice Martin <alice@example.org>
To: support@winegis.com
Date: Fri, 11 Dec 2026 05:20:00 +0000
Subject: Question about Musigny
MIME-Version: 1.0
Content-Type: text/plain; charset=utf-8
"""
)


def forward(raw: bytes, **kw):
    kw.setdefault("sender", SENDER)
    kw.setdefault("hidden", (RECIPIENT,))
    kw.setdefault("location", LOCATION)
    return build_forward(raw, **kw)


def parse(data: bytes):
    return BytesParser(policy=policy.default).parsebytes(data)


def forward_headers(data: bytes) -> list[str]:
    """Every header of the forward and of its own parts, decoded and raw.

    The attached original (message/rfc822) is content, not a header of the
    forward, so the walk stops there.
    """
    found = []
    pending = [parse(data)]
    while pending:
        part = pending.pop()
        for name, value in part.items():
            found.append(f"{name}: {value}")
        for name, value in part.raw_items():
            found.append(f"{name}: {value}")
        if part.get_content_maintype() == "multipart":
            pending.extend(part.iter_parts())
    return found


class HeaderRewriteTest(unittest.TestCase):
    def test_from_to_subject(self):
        out = parse(forward(SIMPLE).raw)
        self.assertEqual(out["From"].addresses[0].addr_spec, SENDER)
        self.assertEqual(out["From"].addresses[0].display_name, "Alice Martin via WineGIS")
        self.assertEqual(str(out["To"]), SENDER)
        self.assertEqual(str(out["Subject"]), "Question about Musigny")
        self.assertIsNotNone(out["Date"])

    def test_original_signing_and_routing_headers_are_not_top_level(self):
        data = forward(SIMPLE).raw
        head = data.split(b"\r\n\r\n", 1)[0].lower()
        for name in (b"dkim-signature:", b"return-path:", b"sender:", b"message-id:", b"received:"):
            self.assertNotIn(b"\r\n" + name, b"\r\n" + head, name)

    def test_original_is_attached_unchanged(self):
        out = parse(forward(SIMPLE).raw)
        self.assertEqual(out.get_content_type(), "multipart/mixed")
        attached = [p for p in out.iter_attachments() if p.get_content_type() == "message/rfc822"]
        self.assertEqual(len(attached), 1)
        self.assertEqual(attached[0].get_filename(), "original.eml")
        self.assertIn(SIMPLE, forward(SIMPLE).raw)

    def test_body_is_copied_with_a_preface(self):
        out = parse(forward(SIMPLE).raw)
        text = out.get_body(preferencelist=("plain",)).get_content()
        self.assertIn("Forwarded by WineGIS from support@winegis.com.", text)
        self.assertIn("From: Alice Martin <alice@example.org>", text)
        self.assertIn("Hello from the visitor.", text)

    def test_html_and_attachments_survive(self):
        raw = raw_mail(
            """From: =?utf-8?q?Jos=C3=A9?= <jose@example.org>
Subject: =?utf-8?b?7JWI64WV?=
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="outer"
""",
            "--outer\r\n"
            'Content-Type: multipart/alternative; boundary="alt"\r\n\r\n'
            "--alt\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nplain body\r\n"
            "--alt\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>html body</p>\r\n"
            "--alt--\r\n"
            "--outer\r\nContent-Type: application/pdf\r\n"
            'Content-Disposition: attachment; filename="map.pdf"\r\n'
            "Content-Transfer-Encoding: base64\r\n\r\n"
            + base64.b64encode(b"%PDF-1.4 test").decode()
            + "\r\n--outer--\r\n",
        )
        out = parse(forward(raw).raw)
        self.assertEqual(out["From"].addresses[0].display_name, "José via WineGIS")
        self.assertEqual(str(out["Subject"]), "안녕")
        self.assertIn("html body", out.get_body(preferencelist=("html",)).get_content())
        self.assertIn("plain body", out.get_body(preferencelist=("plain",)).get_content())
        original = next(p for p in out.iter_attachments() if p.get_content_type() == "message/rfc822")
        inner = original.get_content()
        pdf = next(p for p in inner.iter_attachments() if p.get_filename() == "map.pdf")
        self.assertEqual(pdf.get_content(), b"%PDF-1.4 test")

    def test_eight_bit_original_passes_through(self):
        raw = raw_mail(
            "From: a@example.org\nSubject: 8bit\nContent-Type: text/plain; charset=utf-8\n"
            "Content-Transfer-Encoding: 8bit\n",
            "Bonjour, café et vin.\r\n",
        )
        data = forward(raw).raw
        self.assertIn(raw, data)
        self.assertIn(b"Content-Transfer-Encoding: 8bit", data)

    def test_long_lines_fall_back_to_a_base64_file(self):
        raw = raw_mail("From: a@example.org\nSubject: long\n", "x" * 2000 + "\r\n")
        out = parse(forward(raw).raw)
        original = next(p for p in out.iter_attachments() if p.get_filename() == "original.eml")
        self.assertEqual(original.get_content_type(), "application/octet-stream")
        self.assertEqual(original["Content-Transfer-Encoding"], "base64")
        self.assertEqual(original.get_content(), raw)
        data = forward(raw).raw
        self.assertTrue(all(len(line) <= 998 for line in data.split(b"\r\n")))
        self.assertNotIn(b"\n", data.replace(b"\r\n", b""))

    def test_no_from_header(self):
        raw = raw_mail("Subject: anonymous\n")
        out = parse(forward(raw).raw)
        self.assertEqual(out["From"].addresses[0].display_name, "Unknown sender via WineGIS")
        self.assertIsNone(out["Reply-To"])

    def test_bad_addresses_are_rejected(self):
        with self.assertRaises(ForwardError):
            forward(SIMPLE, hidden=("inbox@example.com\r\nBcc: evil@example.com",))
        with self.assertRaises(ForwardError):
            forward(SIMPLE, sender="Support <support@winegis.com>")
        with self.assertRaises(ForwardError):
            forward(b"")

    def test_private_address_is_nowhere_in_the_forward(self):
        data = forward(SIMPLE).raw
        self.assertNotIn(RECIPIENT.encode(), data.lower())
        self.assertIn(b"\r\nTo: support@winegis.com\r\n", data)
        headers = forward_headers(data)
        self.assertGreater(len(headers), 10)
        for line in headers:
            self.assertNotIn(RECIPIENT, line.lower())


class HiddenAddressTest(unittest.TestCase):
    """The operator writing to support@ from the private inbox."""

    def assert_hidden(self, data: bytes):
        for line in forward_headers(data):
            self.assertNotIn(RECIPIENT, line.lower(), line)
        head = data.split(b"\r\n\r\n", 1)[0].lower()
        self.assertNotIn(RECIPIENT.encode(), head)

    def test_from_reply_to_and_subject(self):
        raw = raw_mail(
            "From: Owner <inbox@example.com>\nReply-To: INBOX@Example.com, desk@example.org\n"
            "Subject: mail for Inbox@Example.com\n"
        )
        data = forward(raw).raw
        self.assert_hidden(data)
        out = parse(data)
        self.assertEqual(out["From"].addresses[0].display_name, "Owner via WineGIS")
        self.assertEqual([a.addr_spec for a in out["Reply-To"].addresses], ["desk@example.org"])
        self.assertEqual(str(out["Subject"]), "mail for [hidden]")

    def test_bare_address_and_encoded_words(self):
        name = base64.b64encode("inbox@example.com".encode()).decode()
        subject = base64.b64encode("re: inbox@example.com 확인".encode()).decode()
        raw = raw_mail(
            f"From: =?utf-8?b?{name}?= <inbox@example.com>\nSubject: =?utf-8?b?{subject}?=\n"
        )
        data = forward(raw).raw
        self.assert_hidden(data)
        out = parse(data)
        self.assertEqual(out["From"].addresses[0].display_name, "[hidden] via WineGIS")
        self.assertEqual(str(out["Subject"]), "re: [hidden] 확인")
        self.assertIsNone(out["Reply-To"])

    def test_display_name_of_another_reply_to(self):
        raw = raw_mail("From: a@example.org\nReply-To: \"inbox@example.com\" <desk@example.org>\nSubject: x\n")
        data = forward(raw).raw
        self.assert_hidden(data)
        self.assertEqual(parse(data)["Reply-To"].addresses[1].addr_spec, "desk@example.org")

    def test_oversize_notice(self):
        raw = raw_mail(
            "From: Owner <inbox@example.com>\nSubject: big from inbox@example.com\n",
            ("y" * 76 + "\r\n") * 2000,
        )
        fwd = forward(raw, limit=50_000)
        self.assertTrue(fwd.oversized)
        self.assert_hidden(fwd.raw)


class ReplyToTest(unittest.TestCase):
    def reply(self, headers: str):
        out = parse(forward(raw_mail(headers)).raw)
        header = out["Reply-To"]
        return [a.addr_spec for a in header.addresses] if header is not None else []

    def test_from_only(self):
        self.assertEqual(self.reply("From: Alice <alice@example.org>\nSubject: x\n"), ["alice@example.org"])

    def test_from_and_reply_to(self):
        got = self.reply(
            "From: Alice <alice@example.org>\nReply-To: Desk <desk@example.org>, alice@example.org\nSubject: x\n"
        )
        self.assertEqual(got, ["alice@example.org", "desk@example.org"])

    def test_display_name_is_kept(self):
        out = parse(forward(raw_mail("From: Alice Martin <alice@example.org>\nSubject: x\n")).raw)
        self.assertEqual(out["Reply-To"].addresses[0].display_name, "Alice Martin")

    def test_invalid_addresses_are_dropped(self):
        self.assertEqual(self.reply("From: not an address\nSubject: x\n"), [])
        self.assertEqual(
            self.reply("From: Alice <alice@example.org>\nReply-To: broken@@example\nSubject: x\n"),
            ["alice@example.org"],
        )


class CrLfTest(unittest.TestCase):
    def test_encoded_newlines_in_subject_stay_on_one_line(self):
        encoded = base64.b64encode("hi\r\nBcc: evil@example.com".encode()).decode()
        raw = raw_mail(f"From: a@example.org\nSubject: =?utf-8?b?{encoded}?=\n")
        data = forward(raw).raw
        out = parse(data)
        self.assertEqual(str(out["Subject"]), "hi Bcc: evil@example.com")
        self.assertIsNone(out["Bcc"])
        head = data.split(b"\r\n\r\n", 1)[0]
        self.assertNotIn(b"\r\nBcc:", head)

    def test_encoded_newlines_in_display_name(self):
        encoded = base64.b64encode("Eve\r\nBcc: evil@example.com".encode()).decode()
        raw = raw_mail(f"From: =?utf-8?b?{encoded}?= <eve@example.org>\nSubject: x\n")
        data = forward(raw).raw
        out = parse(data)
        self.assertIsNone(out["Bcc"])
        self.assertNotRegex(out["From"].addresses[0].display_name, r"[\r\n]")
        self.assertTrue(out["From"].addresses[0].display_name.endswith(" via WineGIS"))

    def test_folded_subject_is_unfolded(self):
        raw = raw_mail("From: a@example.org\nSubject: first part\n second part\n")
        self.assertEqual(str(parse(forward(raw).raw)["Subject"]), "first part second part")

    def test_one_line(self):
        self.assertEqual(one_line("a\r\nb\tc\x00d\x85e"), "a b c d e")
        self.assertEqual(one_line(None), "")
        self.assertEqual(one_line("abcdef", 3), "abc")

    def test_missing_subject(self):
        self.assertEqual(str(parse(forward(raw_mail("From: a@example.org\n")).raw)["Subject"]), "(no subject)")


class VerdictTest(unittest.TestCase):
    def test_fail_drops(self):
        self.assertTrue(verdict_failed({"spamVerdict": {"status": "FAIL"}, "virusVerdict": {"status": "PASS"}}))
        self.assertTrue(verdict_failed({"spamVerdict": {"status": "PASS"}, "virusVerdict": {"status": "FAIL"}}))

    def test_other_statuses_forward(self):
        for status in ("PASS", "GRAY", "PROCESSING_FAILED", None):
            receipt = {"spamVerdict": {"status": status}, "virusVerdict": {"status": status}}
            self.assertFalse(verdict_failed(receipt), status)
        self.assertFalse(verdict_failed(None))
        self.assertFalse(verdict_failed({}))

    def test_message_id(self):
        self.assertEqual(safe_message_id("o3vrnil0e2ic28trm7dfhrc2v0clambda4nbp0g81"), "o3vrnil0e2ic28trm7dfhrc2v0clambda4nbp0g81")
        for bad in ("../x", "a/b", "", None, "a" * 129, "id\n"):
            self.assertIsNone(safe_message_id(bad), bad)


class OversizeTest(unittest.TestCase):
    def big(self, size: int) -> bytes:
        return raw_mail(
            "From: Alice <alice@example.org>\nSubject: big\nContent-Type: text/plain\n",
            "short text\r\n" + ("y" * 76 + "\r\n") * (size // 78),
        )

    def test_under_limit_is_forwarded(self):
        fwd = forward(self.big(10_000), limit=100_000)
        self.assertFalse(fwd.oversized)

    def test_raw_over_limit_sends_notice(self):
        raw = self.big(200_000)
        fwd = forward(raw, limit=100_000)
        self.assertTrue(fwd.oversized)
        self.assertLessEqual(len(fwd.raw), 100_000)
        out = parse(fwd.raw)
        self.assertEqual(out.get_content_type(), "text/plain")
        text = out.get_content()
        self.assertIn(LOCATION, text)
        self.assertIn(f"({len(raw)} bytes received)", text)
        self.assertIn("[truncated]", text)
        self.assertEqual(out["Reply-To"].addresses[0].addr_spec, "alice@example.org")
        self.assertEqual(str(out["To"]), SENDER)
        self.assertNotIn(RECIPIENT.encode(), fwd.raw)

    def test_forward_over_limit_after_copying_bodies_sends_notice(self):
        raw = self.big(60_000)
        fwd = forward(raw, limit=len(raw) + 1000)
        self.assertTrue(fwd.oversized)
        self.assertIn(LOCATION, parse(fwd.raw).get_content())

    def test_notice_drops_the_text_when_it_does_not_fit(self):
        fwd = forward(self.big(200_000), limit=3000)
        self.assertTrue(fwd.oversized)
        self.assertLessEqual(len(fwd.raw), 3000)
        text = parse(fwd.raw).get_content()
        self.assertIn(LOCATION, text)
        self.assertNotIn("Text part:", text)

    def test_default_limit_is_below_ses_10mb(self):
        from forward_build import MAX_RAW

        self.assertLess(MAX_RAW, 10 * 1024 * 1024)


if __name__ == "__main__":
    unittest.main()
