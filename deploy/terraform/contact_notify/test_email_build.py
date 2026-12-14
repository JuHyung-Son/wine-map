import pathlib
import unittest

from email_build import NotifyError, build_email, log_label, send_email_args

SENDER = "no-reply@winegis.com"
RECIPIENT = "inbox@example.com"


def payload(**overrides):
    base = {
        "time": "2026-12-11T05:20:00Z",
        "kind": "data",
        "message": "The boundary looks wrong.",
        "reply": "visitor@example.com",
        "page": "/?c=musigny",
    }
    base.update(overrides)
    return base


class EmailBuildTest(unittest.TestCase):
    def test_subject_shape_and_kst(self):
        mail = build_email(payload(kind="other", message="x" * 10), sender=SENDER)
        self.assertEqual(mail.subject, "[WineGIS 문의][other] " + ("x" * 10))
        self.assertEqual(mail.source, SENDER)
        self.assertEqual(mail.reply_to, "visitor@example.com")
        self.assertIn("Kind: other", mail.body)
        self.assertIn("Page: /?c=musigny", mail.body)
        self.assertIn("Time: 2026-12-11 05:20:00 UTC", mail.body)
        self.assertIn("Time (KST): 2026-12-11 14:20:00 KST", mail.body)
        self.assertIn("Reply: visitor@example.com", mail.body)
        self.assertIn("x" * 10, mail.body)

    def test_nanosecond_timestamp_shows_kst(self):
        mail = build_email(payload(time="2026-12-11T05:20:00.123456789Z"), sender=SENDER)
        self.assertIn("Time: 2026-12-11 05:20:00 UTC", mail.body)
        self.assertIn("Time (KST): 2026-12-11 14:20:00 KST", mail.body)

    def test_header_injection_stays_on_one_subject_line(self):
        mail = build_email(
            payload(
                kind="data\r\nBcc: evil@example.com",
                message="hello\r\nSubject: injected\nworld",
            ),
            sender=SENDER,
        )
        self.assertEqual(
            mail.subject,
            "[WineGIS 문의][data Bcc: evil@example.com] hello Subject: injected world",
        )
        self.assertNotRegex(mail.subject, r"[\r\n\x00]")
        self.assertNotRegex(mail.source, r"[\r\n]")
        self.assertNotRegex(mail.reply_to or "", r"[\r\n]")
        self.assertIn("hello\r\nSubject: injected\nworld", mail.body)

    def test_newline_inside_the_preview_is_not_a_header(self):
        message = "hello\r\nBcc: evil@example.com"
        mail = build_email(payload(message=message), sender=SENDER)
        self.assertEqual(mail.subject, "[WineGIS 문의][data] hello Bcc: evil@example.com")
        self.assertNotRegex(mail.subject, r"[\r\n]")
        self.assertIn(message, mail.body)

    def test_invalid_reply_is_omitted(self):
        invalid = [
            "not-an-email",
            "visitor@example.com\r\nBcc: evil@example.com",
            "Bob <visitor@example.com>",
            "visitor@example.com, other@example.com",
            "visitor@example.com\n",
            "a@b",
            " visitor@example.com",
            "",
            None,
        ]
        for reply in invalid:
            mail = build_email(payload(reply=reply), sender=SENDER)
            self.assertIsNone(mail.reply_to, reply)
            args = send_email_args(mail, RECIPIENT)
            self.assertNotIn("ReplyToAddresses", args, reply)
            rendered = mail.subject + "\n" + mail.body
            self.assertNotIn("\r", mail.subject)
            self.assertNotIn("\n", mail.subject)
            if isinstance(reply, str) and reply.strip():
                self.assertIn("Reply: (omitted: not a valid email)", mail.body)
                self.assertNotIn(reply, rendered)
            else:
                self.assertIn("Reply: (none)", mail.body)

    def test_visit_region_stays_on_one_line(self):
        mail = build_email(payload(kind="visit", region="chianti-classico", reply=None, message="ready"), sender=SENDER)
        self.assertIn("Kind: visit", mail.body)
        self.assertIn("Region: chianti-classico", mail.body)
        self.assertIsNone(mail.reply_to)
        self.assertIn("Reply: (none)", mail.body)
        injected = build_email(payload(region="barolo\r\nBcc: evil@example.com"), sender=SENDER)
        region_line = next(line for line in injected.body.splitlines() if line.startswith("Region:"))
        self.assertEqual(region_line, "Region: barolo Bcc: evil@example.com")
        self.assertNotRegex(region_line, r"[\r\n]")

    def test_missing_reply(self):
        message = payload()
        del message["reply"]
        mail = build_email(message, sender=SENDER)
        self.assertIsNone(mail.reply_to)
        self.assertIn("Reply: (none)", mail.body)
        self.assertNotIn("ReplyToAddresses", send_email_args(mail, RECIPIENT))

    def test_valid_reply_is_reply_to_only(self):
        mail = build_email(payload(reply="visitor+tag@example.co.uk"), sender=SENDER)
        args = send_email_args(mail, RECIPIENT)
        self.assertEqual(args["ReplyToAddresses"], ["visitor+tag@example.co.uk"])
        self.assertEqual(args["Source"], SENDER)
        self.assertEqual(args["Destination"]["ToAddresses"], [RECIPIENT])
        self.assertNotIn(RECIPIENT, mail.subject)
        self.assertNotIn(RECIPIENT, mail.body)
        self.assertNotIn(RECIPIENT, mail.reply_to or "")

    def test_long_message_subject_is_sixty_characters(self):
        message = ("가" * 500) + "\r\nBcc: evil@example.com"
        mail = build_email(payload(kind="suggest", message=message), sender=SENDER)
        prefix = "[WineGIS 문의][suggest] "
        self.assertTrue(mail.subject.startswith(prefix))
        preview = mail.subject[len(prefix) :]
        self.assertEqual(preview, "가" * 60)
        self.assertEqual(len(preview), 60)
        self.assertNotIn("가" * 61, mail.subject)
        self.assertNotRegex(mail.subject, r"[\r\n]")
        self.assertNotIn("Bcc:", mail.subject)
        self.assertIn(message, mail.body)
        self.assertEqual(mail.reply_to, "visitor@example.com")

    def test_recipient_newline_rejected(self):
        mail = build_email(payload(), sender=SENDER)
        with self.assertRaises(NotifyError):
            send_email_args(mail, "visitor@example.com\r\nBcc: evil@example.com")

    def test_log_label_hides_unexpected_keys(self):
        spool = "contact/20261211T052000Z-ab12cd34ef56.json"
        self.assertEqual(log_label(spool), spool)
        leaked = "contact/person@example.com.json"
        self.assertEqual(log_label(leaked), "unrecognized-key")
        self.assertNotIn("example.com", log_label(leaked))

    def test_handler_logs_do_not_include_addresses_or_bodies(self):
        source = pathlib.Path(__file__).with_name("handler.py").read_text(encoding="utf-8")
        prints = [line.strip() for line in source.splitlines() if "print(" in line]
        self.assertGreaterEqual(len(prints), 4)
        for line in prints:
            self.assertNotIn("@", line)
            self.assertNotIn("CONTACT_NOTIFY_EMAIL", line)
            self.assertNotIn("recipient", line)
            self.assertNotIn("payload", line)
            lowered = line.lower()
            self.assertNotIn("message", lowered)
            self.assertNotIn("body", lowered)


if __name__ == "__main__":
    unittest.main()
