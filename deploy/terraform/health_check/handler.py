"""Probe the public site and publish how many checks failed.

Runs every five minutes. The alarm on the metric also fires when no metric
arrives, so an error outside a single check is left to propagate. Log lines
carry only the path and the reason, never a response body.
"""

from __future__ import annotations

import http.client
import json
import os
import ssl
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing

import boto3

TIMEOUT_SECONDS = 4
HEADERS = {"User-Agent": "winegis-health-check/1.0"}

# Built at import: Lambda gives the init phase far more CPU than a 128 MB
# handler gets, and both are slow to create.
_cloudwatch = boto3.client("cloudwatch")
_tls = ssl.create_default_context()


class BillingDisabled(Exception):
    pass


def _any_body(_body: bytes) -> None:
    pass


def _valid_json(body: bytes) -> None:
    json.loads(body)


def _billing_enabled(body: bytes) -> None:
    config = json.loads(body)
    if not isinstance(config, dict) or config.get("enabled") is not True:
        raise BillingDisabled


# path -> validator of the 200 body; a validator raises when the body is wrong.
CHECKS = {
    "/api/version": _valid_json,
    "/business": _any_body,
    "/api/billing/config": _billing_enabled,
}


def _probe(host: str, path: str) -> str | None:
    """Return why the check failed, or None when it passed."""
    try:
        with closing(http.client.HTTPSConnection(host, timeout=TIMEOUT_SECONDS, context=_tls)) as conn:
            conn.request("GET", path, headers=HEADERS)
            response = conn.getresponse()
            if response.status != 200:
                return f"status={response.status}"
            CHECKS[path](response.read())
    except Exception as exc:
        return f"error={type(exc).__name__}"
    return None


def handler(_event, _context):
    host = os.environ["SITE_HOST"]
    with ThreadPoolExecutor(max_workers=len(CHECKS)) as pool:
        reasons = list(pool.map(lambda path: _probe(host, path), CHECKS))
    failures = 0
    for path, reason in zip(CHECKS, reasons):
        if reason is not None:
            failures += 1
            print(f"check failed path={path} {reason}")
    _cloudwatch.put_metric_data(
        Namespace=os.environ["METRIC_NAMESPACE"],
        MetricData=[{"MetricName": "Failures", "Value": failures, "Unit": "Count"}],
    )
    return {"failures": failures}
