import contextlib
import io
import json
import os
import unittest
from unittest import mock

import handler

SUPPORT = "support@winegis.com"
ENV = {"CONTACT_NOTIFY_EMAIL": "inbox@example.com", "SES_SENDER": "no-reply@winegis.com", "SUPPORT_EMAIL": SUPPORT}
KEY = "contact/20260110T090000Z-ab12cd34ef56.json"
LINK = "https://winegis.com/business/onboarding?token=private-token"


class FakeS3:
    def __init__(self, payload):
        self.data = json.dumps(payload).encode()

    def get_object(self, Bucket, Key):
        return {"Body": io.BytesIO(self.data)}


class FakeSES:
    def __init__(self, fail=False):
        self.sent = []
        self.fail = fail

    def send_email(self, **kwargs):
        if self.fail:
            raise RuntimeError("customer@valmont.example refused")
        self.sent.append(kwargs)


def operator(kind):
    return {
        "time": "2026-01-10T09:00:00Z",
        "kind": kind,
        "message": "Domaine Valmont\n" + LINK,
        "reply": "customer@valmont.example",
        "page": "/w/domaine-valmont",
    }


def welcome(**overrides):
    return {
        "time": "2026-01-10T09:00:00Z",
        "kind": "onboarding_welcome",
        "to": "customer@valmont.example",
        "subject": "Your WineGIS map is live: Domaine Valmont",
        "message": "Hello,\n" + LINK + "\n",
        **overrides,
    }


class HandlerTest(unittest.TestCase):
    def deliver(self, payload, env=None, fail=False):
        ses = FakeSES(fail)
        out = io.StringIO()
        event = {"Records": [{"s3": {"bucket": {"name": "artifacts"}, "object": {"key": KEY}}}]}
        error = None
        with mock.patch.dict(os.environ, {**ENV, **(env or {})}), mock.patch.object(
            handler, "_clients", return_value=(FakeS3(payload), ses)
        ), contextlib.redirect_stdout(out):
            try:
                handler.handler(event, None)
            except handler.NotifyError as exc:
                error = exc
        for private in ("@", "private-token", "Valmont", "Hello"):
            self.assertNotIn(private, out.getvalue() + str(error))
        return ses.sent, out.getvalue().strip(), error

    def test_recipient_and_reply_to_by_kind(self):
        for payload, to, reply_to in [
            (operator("onboarding"), SUPPORT, "customer@valmont.example"),
            (operator("onboarding_edit"), SUPPORT, "customer@valmont.example"),
            (operator("subscription"), SUPPORT, "customer@valmont.example"),
            (welcome(), "customer@valmont.example", SUPPORT),
            (operator("data"), "inbox@example.com", "customer@valmont.example"),
            (operator("onboarding_unknown"), "inbox@example.com", "customer@valmont.example"),
            (operator(["onboarding"]), "inbox@example.com", "customer@valmont.example"),
            # A contact message cannot choose its recipient.
            ({**operator("other"), "to": "victim@example.org"}, "inbox@example.com", "customer@valmont.example"),
        ]:
            sent, log, error = self.deliver(payload)
            self.assertIsNone(error)
            self.assertEqual(log, f"sent key={KEY}")
            self.assertEqual(len(sent), 1)
            self.assertEqual(sent[0]["Source"], "no-reply@winegis.com")
            self.assertEqual(sent[0]["Destination"], {"ToAddresses": [to]}, payload["kind"])
            self.assertEqual(sent[0]["ReplyToAddresses"], [reply_to], payload["kind"])

    def test_welcome_is_sent_as_written(self):
        sent, _, _ = self.deliver(welcome(subject="Live:\r\nBcc: evil@example.org"))
        self.assertEqual(sent[0]["Message"]["Subject"]["Data"], "Live: Bcc: evil@example.org")
        self.assertEqual(sent[0]["Message"]["Body"]["Text"]["Data"], "Hello,\n" + LINK + "\n")

    def test_operator_mail_carries_the_whole_text(self):
        sent, _, _ = self.deliver(operator("onboarding"))
        self.assertEqual(sent[0]["Message"]["Subject"]["Data"][:30], "[WineGIS 문의][onboarding] Domai")
        self.assertIn(LINK, sent[0]["Message"]["Body"]["Text"]["Data"])
        self.assertIn("Page: /w/domaine-valmont", sent[0]["Message"]["Body"]["Text"]["Data"])

    def test_unusable_welcome_is_not_sent(self):
        for broken in ({"to": "a@b.example\r\nBcc: c@d.example"}, {"to": None}, {"subject": ""}, {"message": None}):
            sent, log, error = self.deliver(welcome(**broken))
            self.assertEqual(sent, [])
            self.assertIsNotNone(error)
            self.assertEqual(log, f"send failed key={KEY} error=UnsafeContent")

    def test_without_support_address_only_onboarding_fails(self):
        for payload, count in ((operator("data"), 1), (operator("onboarding"), 0), (welcome(), 0)):
            sent, _, error = self.deliver(payload, env={"SUPPORT_EMAIL": ""})
            self.assertEqual(len(sent), count)
            self.assertEqual(error is None, count == 1)

    def test_send_failure_is_retried_without_details(self):
        sent, log, error = self.deliver(welcome(), fail=True)
        self.assertEqual(sent, [])
        self.assertIsNotNone(error)
        self.assertEqual(log, f"send failed key={KEY} error=RuntimeError")


if __name__ == "__main__":
    unittest.main()
