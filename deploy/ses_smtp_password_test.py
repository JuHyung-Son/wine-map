import base64
import contextlib
import io
import json
import os
import stat
import tempfile
import unittest

from ses_smtp_password import main, smtp_password

SECRET = "test-only-secret-not-a-real-key"
KEY_ID = "AKIATESTONLY0000TEST"


class SmtpPasswordTest(unittest.TestCase):
    # Expected values were computed separately with openssl HMAC-SHA256.
    def test_known_values(self):
        self.assertEqual(smtp_password(SECRET, "ap-northeast-2"), "BNug2djw1peWOEZWE3U2lvcaKVW3E/R1hBhR7zQUkl8U")
        self.assertEqual(smtp_password(SECRET, "us-east-1"), "BGzug6Uh3Ih0YyNZsNwPLeoqJzXXBO5qaitTsMm8wp8c")

    def test_shape(self):
        raw = base64.b64decode(smtp_password(SECRET, "ap-northeast-2"))
        self.assertEqual(len(raw), 33)
        self.assertEqual(raw[0], 0x04)

    def test_rejects_bad_input(self):
        with self.assertRaises(ValueError):
            smtp_password("", "ap-northeast-2")
        with self.assertRaises(ValueError):
            smtp_password(SECRET, "ap-northeast-2\n")


class MainTest(unittest.TestCase):
    def run_main(self, payload, out):
        stdout, stderr = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
            code = main(
                ["--region", "ap-northeast-2", "--user", "wine-map-ses-smtp", "--out", out],
                stdin=io.StringIO(payload),
            )
        return code, stdout.getvalue() + stderr.getvalue()

    def payload(self):
        return json.dumps({"AccessKey": {"AccessKeyId": KEY_ID, "SecretAccessKey": SECRET, "Status": "Active"}})

    def test_writes_private_file_without_printing_secrets(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "ses-smtp.txt")
            code, printed = self.run_main(self.payload(), out)
            self.assertEqual(code, 0)
            self.assertEqual(stat.S_IMODE(os.stat(out).st_mode), 0o600)
            text = open(out, encoding="utf-8").read()
            password = smtp_password(SECRET, "ap-northeast-2")
            self.assertIn("host=email-smtp.ap-northeast-2.amazonaws.com\n", text)
            self.assertIn("port=587\n", text)
            self.assertIn(f"username={KEY_ID}\n", text)
            self.assertIn(f"password={password}\n", text)
            self.assertNotIn(SECRET, text)
            self.assertNotIn(SECRET, printed)
            self.assertNotIn(password, printed)

    def test_never_overwrites(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "ses-smtp.txt")
            open(out, "w").write("old")
            code, printed = self.run_main(self.payload(), out)
            self.assertEqual(code, 1)
            self.assertEqual(open(out).read(), "old")
            self.assertIn(f"--access-key-id {KEY_ID}", printed)
            self.assertNotIn(SECRET, printed)

    def test_bad_input(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = os.path.join(tmp, "ses-smtp.txt")
            code, printed = self.run_main("not json", out)
            self.assertEqual(code, 1)
            self.assertFalse(os.path.exists(out))
            self.assertNotIn("delete-access-key", printed)


if __name__ == "__main__":
    unittest.main()
