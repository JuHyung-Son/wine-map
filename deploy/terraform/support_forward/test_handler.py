import contextlib
import io
import os
import pathlib
import unittest
from unittest import mock

import handler

RECIPIENT = "inbox@example.com"
ENV = {
    "FORWARD_TO": RECIPIENT,
    "SUPPORT_SENDER": "support@winegis.com",
    "INBOUND_BUCKET": "inbound-bucket",
    "INBOUND_PREFIX": "inbound/",
    "SEND_REGION": "ap-northeast-2",
}
RAW = (
    b"From: Alice <alice@example.org>\r\nSubject: Secret subject\r\n"
    b"Content-Type: text/plain\r\n\r\nprivate body text\r\n"
)


class FakeBody:
    def __init__(self, data):
        self.data = data

    def read(self):
        return self.data


class FakeS3:
    def __init__(self, data=RAW):
        self.data = data
        self.keys = []

    def get_object(self, Bucket, Key):
        self.keys.append((Bucket, Key))
        return {"Body": FakeBody(self.data)}


class FakeSES:
    def __init__(self, fail=False):
        self.sent = []
        self.fail = fail

    def send_raw_email(self, **kwargs):
        if self.fail:
            raise RuntimeError("boom")
        self.sent.append(kwargs)
        return {"MessageId": "x"}


def event(message_id="abc123", spam="PASS", virus="PASS"):
    return {
        "Records": [
            {
                "eventSource": "aws:ses",
                "ses": {
                    "mail": {"messageId": message_id, "source": "alice@example.org"},
                    "receipt": {
                        "recipients": ["support@winegis.com"],
                        "spamVerdict": {"status": spam},
                        "virusVerdict": {"status": virus},
                    },
                },
            }
        ]
    }


class HandlerTest(unittest.TestCase):
    def run_handler(self, evt, s3=None, ses=None, env=None):
        s3 = s3 or FakeS3()
        ses = ses or FakeSES()
        out = io.StringIO()
        with mock.patch.dict(os.environ, {**ENV, **(env or {})}, clear=False), mock.patch.object(
            handler, "_clients", return_value=(s3, ses)
        ), contextlib.redirect_stdout(out):
            try:
                handler.handler(evt, None)
                error = None
            except handler.ForwardError as exc:
                error = exc
        return s3, ses, out.getvalue(), error

    def assert_log_is_clean(self, log):
        for secret in (RECIPIENT, "alice@example.org", "Secret subject", "private body text", "@"):
            self.assertNotIn(secret, log)

    def test_forwards_from_s3_key(self):
        s3, ses, log, error = self.run_handler(event())
        self.assertIsNone(error)
        self.assertEqual(s3.keys, [("inbound-bucket", "inbound/abc123")])
        self.assertEqual(len(ses.sent), 1)
        self.assertEqual(ses.sent[0]["Source"], "support@winegis.com")
        self.assertEqual(ses.sent[0]["Destinations"], [RECIPIENT])
        data = ses.sent[0]["RawMessage"]["Data"]
        self.assertIn(b"private body text", data)
        self.assertIn(b"\r\nTo: support@winegis.com\r\n", data)
        self.assertNotIn(RECIPIENT.encode(), data)
        self.assertEqual(log.strip(), "forwarded message_id=abc123")
        self.assert_log_is_clean(log)

    def test_operator_address_in_the_original_stays_out_of_headers(self):
        raw = b"From: Owner <INBOX@example.com>\r\nSubject: test from inbox@example.com\r\n\r\nhello\r\n"
        _, ses, log, error = self.run_handler(event(), s3=FakeS3(raw))
        self.assertIsNone(error)
        self.assertEqual(ses.sent[0]["Destinations"], [RECIPIENT])
        head = ses.sent[0]["RawMessage"]["Data"].split(b"\r\n\r\n", 1)[0]
        self.assertNotIn(RECIPIENT.encode(), head.lower())
        self.assert_log_is_clean(log)

    def test_spam_or_virus_fail_is_dropped(self):
        for spam, virus in (("FAIL", "PASS"), ("PASS", "FAIL")):
            s3, ses, log, error = self.run_handler(event(spam=spam, virus=virus))
            self.assertIsNone(error)
            self.assertEqual(ses.sent, [])
            self.assertEqual(s3.keys, [])
            self.assertEqual(log.strip(), "drop verdict=FAIL message_id=abc123")

    def test_unrecognized_message_id_is_not_read(self):
        s3, ses, log, _ = self.run_handler(event(message_id="../contact/x"))
        self.assertEqual(s3.keys, [])
        self.assertEqual(ses.sent, [])
        self.assertNotIn("contact", log)

    def test_oversize_sends_notice(self):
        big = RAW + (b"z" * 76 + b"\r\n") * 200
        real = handler.build_forward
        with mock.patch.object(handler, "build_forward", lambda raw, **kw: real(raw, limit=4000, **kw)):
            _, ses, log, error = self.run_handler(event(), s3=FakeS3(big))
        self.assertIsNone(error)
        self.assertEqual(log.strip(), "notice message_id=abc123")
        self.assertIn(b"s3://inbound-bucket/inbound/abc123", ses.sent[0]["RawMessage"]["Data"])
        self.assert_log_is_clean(log)

    def test_send_failure_raises_without_details(self):
        _, _, log, error = self.run_handler(event(), ses=FakeSES(fail=True))
        self.assertIsNotNone(error)
        self.assertEqual(log.strip(), "forward failed message_id=abc123 error=RuntimeError")
        self.assert_log_is_clean(log)

    def test_missing_configuration(self):
        _, ses, log, error = self.run_handler(event(), env={"FORWARD_TO": ""})
        self.assertIsNotNone(error)
        self.assertEqual(ses.sent, [])
        self.assertEqual(log.strip(), "forward failed error=MissingConfiguration")

    def test_print_lines_do_not_name_addresses_or_content(self):
        source = pathlib.Path(__file__).with_name("handler.py").read_text(encoding="utf-8")
        prints = [line.strip() for line in source.splitlines() if "print(" in line]
        self.assertGreaterEqual(len(prints), 6)
        for line in prints:
            for word in ("@", "recipient", "sender", "FORWARD_TO", "raw", "subject", "body", "key="):
                self.assertNotIn(word, line)


if __name__ == "__main__":
    unittest.main()
