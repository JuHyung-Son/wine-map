import contextlib
import http.client
import io
import os
import sys
import unittest
from unittest import mock

# boto3 comes with the Lambda runtime and is not installed in CI.
with mock.patch.dict(sys.modules, {"boto3": mock.MagicMock()}):
    import handler

ENV = {"SITE_HOST": "site.example", "METRIC_NAMESPACE": "Test/Health"}
SECRET = "private-body-text"
HEALTHY = {
    "/api/version": (200, b'{"commit":"abc"}'),
    "/business": (200, b"<!doctype html>"),
    "/api/billing/config": (200, b'{"enabled":true}'),
}


class FakeCloudWatch:
    def __init__(self, error=None):
        self.calls = []
        self.error = error

    def put_metric_data(self, **kwargs):
        if self.error:
            raise self.error
        self.calls.append(kwargs)


class FakeSite:
    """Stands in for HTTPSConnection. A reply is (status, body) or an exception."""

    def __init__(self, replies):
        self.replies = replies
        self.requests = []

    def connect(self, host, **_kwargs):
        site = self

        class Connection:
            def request(self, method, path, headers=None):
                site.requests.append((method, host, path, (headers or {}).get("User-Agent")))
                self.reply = site.replies[path]

            def getresponse(self):
                if isinstance(self.reply, Exception):
                    raise self.reply
                status, body = self.reply
                return mock.Mock(status=status, read=lambda: body)

            def close(self):
                pass

        return Connection()


class HandlerTest(unittest.TestCase):
    def run_handler(self, replies=None, cloudwatch=None):
        site = FakeSite({**HEALTHY, **(replies or {})})
        cloudwatch = cloudwatch or FakeCloudWatch()
        out = io.StringIO()
        with mock.patch.dict(os.environ, ENV), mock.patch.object(
            http.client, "HTTPSConnection", site.connect
        ), mock.patch.object(handler, "_cloudwatch", cloudwatch), contextlib.redirect_stdout(out):
            handler.handler({}, None)
        return site, cloudwatch, out.getvalue()

    def assert_published(self, cloudwatch, failures):
        self.assertEqual(
            cloudwatch.calls,
            [
                {
                    "Namespace": "Test/Health",
                    "MetricData": [{"MetricName": "Failures", "Value": failures, "Unit": "Count"}],
                }
            ],
        )

    def test_healthy_site_publishes_zero(self):
        site, cloudwatch, log = self.run_handler()
        self.assert_published(cloudwatch, 0)
        self.assertEqual(log, "")
        self.assertCountEqual(
            site.requests,
            [("GET", "site.example", path, "winegis-health-check/1.0") for path in HEALTHY],
        )

    def test_each_kind_of_failure_counts_once_and_names_its_reason(self):
        cases = [
            ("/business", (503, b""), "status=503"),
            ("/business", (301, b""), "status=301"),
            ("/business", TimeoutError(), "error=TimeoutError"),
            ("/api/version", (200, b"<html>"), "error=JSONDecodeError"),
            ("/api/billing/config", (200, b"<html>"), "error=JSONDecodeError"),
            ("/api/billing/config", (200, b'{"enabled":false}'), "error=BillingDisabled"),
            ("/api/billing/config", (200, b'{"enabled":"true"}'), "error=BillingDisabled"),
            ("/api/billing/config", (200, b'{"enabled":1}'), "error=BillingDisabled"),
            ("/api/billing/config", (200, b"{}"), "error=BillingDisabled"),
            ("/api/billing/config", (200, b"[true]"), "error=BillingDisabled"),
        ]
        for path, reply, reason in cases:
            with self.subTest(path=path, reply=reply):
                _, cloudwatch, log = self.run_handler({path: reply})
                self.assert_published(cloudwatch, 1)
                self.assertEqual(log, f"check failed path={path} {reason}\n")

    def test_one_failure_does_not_hide_the_others(self):
        _, cloudwatch, log = self.run_handler(
            {"/api/version": TimeoutError(), "/business": (500, b""), "/api/billing/config": (200, b"{}")}
        )
        self.assert_published(cloudwatch, 3)
        self.assertEqual(len(log.splitlines()), 3)

    def test_metric_error_propagates(self):
        with self.assertRaises(ConnectionError):
            self.run_handler(cloudwatch=FakeCloudWatch(error=ConnectionError("boom")))

    def test_response_body_is_not_logged(self):
        body = SECRET.encode()
        _, cloudwatch, log = self.run_handler(
            {
                "/api/version": (200, body),
                "/business": (500, body),
                "/api/billing/config": (200, b'{"enabled":false,"clientToken":"' + body + b'"}'),
            }
        )
        self.assert_published(cloudwatch, 3)
        self.assertNotIn(SECRET, log)


if __name__ == "__main__":
    unittest.main()
