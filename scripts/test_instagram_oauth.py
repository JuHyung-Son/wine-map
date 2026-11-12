import argparse
import json
import io
from urllib.error import HTTPError
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
import instagram_oauth as oauth


class OAuthTests(unittest.TestCase):
    def test_login_uses_unified_flow(self):
        query = parse_qs(urlsplit(oauth.login_url('app', 'config', 'https://example.com' + oauth.CALLBACK, 'random')).query)
        self.assertEqual(query['prompt'], ['login'])
        self.assertEqual(query['config_id'], ['config'])
        self.assertEqual(query['state'], ['random'])
        self.assertNotIn('client_secret', query)

    def test_api_errors_redact_credentials(self):
        body = io.BytesIO(json.dumps({'error': {'code': 190, 'error_subcode': 460,
            'message': 'private'}}).encode())
        error = HTTPError('https://example.com/?secret=private', 400, 'private', {}, body)
        with patch.object(oauth, 'build_opener') as opener:
            opener.return_value.open.side_effect = error
            with self.assertRaises(oauth.ConnectionFailure) as caught:
                oauth.graph_get('/oauth/access_token', {'client_secret': 'private'})
        self.assertEqual(str(caught.exception), '/oauth/access_token: HTTP 400 code=190 error_subcode=460 message=[REDACTED]')

    def test_error_message_preserves_reason_not_secrets(self):
        result = oauth.safe_error_message('Invalid client secret: sample-secret-value. https://example.com/?code=hidden', {'client_secret': 'sample-secret-value'})
        self.assertIn('Invalid client secret', result)
        self.assertNotIn('sample-secret-value', result)
        self.assertNotIn('hidden', result)

    def test_callback_validation(self):
        self.assertEqual(oauth.callback_code(oauth.CALLBACK + '?state=s&code=c', 's'), 'c')
        for query in ['?state=bad&code=c', '?code=c', '?state=s&code=a&code=b', '?state=s&error=access_denied']:
            with self.assertRaises(ValueError):
                oauth.callback_code(oauth.CALLBACK + query, 's')
        with self.assertRaises(ValueError):
            oauth.callback_code('/other?state=s&code=c', 's')

    def test_redirect_validation(self):
        good = 'https://example.com' + oauth.CALLBACK
        self.assertEqual(oauth.validate_redirect(good), good)
        for bad in [good.replace('https:', 'http:'), good + '?x=y', good + '#x', 'https://user@example.com' + oauth.CALLBACK]:
            with self.assertRaises(ValueError):
                oauth.validate_redirect(bad)

    def test_private_output_no_overwrite(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'token.json'
            oauth.save_credentials(path, {'access_token': 'test-only'})
            self.assertEqual(os.stat(path).st_mode & 0o777, 0o600)
            with self.assertRaises(FileExistsError):
                oauth.save_credentials(path, {'access_token': 'replacement'})
            self.assertEqual(json.loads(path.read_text())['access_token'], 'test-only')
        with self.assertRaises(ValueError):
            oauth.credential_path(oauth.REPO / '.tmp/token.json')

    def test_explicit_account_still_checks_access_and_username(self):
        with tempfile.TemporaryDirectory() as folder:
            args = argparse.Namespace(app_id='app', config_id='config',
                redirect_uri='https://example.com'+oauth.CALLBACK, username='wine.gis',
                instagram_account_id='123', output=Path(folder)/'token.json')
            with patch.object(oauth, 'graph_get', side_effect=[{'access_token':'fake'},
                    {'id':'123','username':'other'}]):
                with self.assertRaises(oauth.ConnectionFailure):
                    oauth.connect(args, 'secret', 'code')
            self.assertFalse(args.output.exists())
            with patch.object(oauth, 'graph_get', side_effect=[{'access_token':'fake'},
                    {'id':'123','username':'wine.gis'}, {'client_business_id':'biz'}]) as request:
                oauth.connect(args, 'secret', 'code')
                self.assertEqual(request.call_args_list[1].args[0], '/123')
            self.assertEqual(json.loads(args.output.read_text())['instagram_account_id'], '123')

    def test_connection_verifies_expected_account(self):
        with tempfile.TemporaryDirectory() as folder:
            args = argparse.Namespace(app_id='app', config_id='config', redirect_uri='https://example.com'+oauth.CALLBACK,
                                      username='wine.gis', output=Path(folder)/'token.json')
            with patch.object(oauth, 'graph_get', side_effect=[{'access_token':'fake'}, {'data':[{'id':'1','username':'other'}]}]):
                with self.assertRaisesRegex(oauth.ConnectionFailure, 'API returned 1 account.*other'):
                    oauth.connect(args, 'secret', 'code')
            self.assertFalse(args.output.exists())
            with patch.object(oauth, 'graph_get', side_effect=[{'access_token':'fake'}, {'data':[{'id':'1','username':'wine.gis'}]}, {'client_business_id':'biz'}]) as request:
                oauth.connect(args, 'secret', 'code')
                self.assertEqual(request.call_args_list[0].args[1]['redirect_uri'], args.redirect_uri)
            self.assertEqual(json.loads(args.output.read_text())['instagram_account_id'], '1')


if __name__ == '__main__':
    unittest.main()
