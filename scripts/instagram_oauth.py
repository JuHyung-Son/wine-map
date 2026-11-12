"""One-shot local Unified Login callback. Never publishes content.
Expose only this listener through an explicitly approved HTTPS tunnel.
"""
import argparse
import getpass
import json
import os
import re
from pathlib import Path
import secrets
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

REPO = Path(__file__).resolve().parents[1]
GRAPH = 'https://graph.facebook.com/v27.0'
CALLBACK = '/oauth/instagram/callback'


class ConnectionFailure(RuntimeError):
    """Credential-redacted connection diagnostics."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def safe_error_message(message, params=None, token=None):
    if not isinstance(message, str):
        return ''
    for value in [token, *(params or {}).values()]:
        if isinstance(value, str) and value:
            message = message.replace(value, '[REDACTED]')
    message = re.sub(r'https?://\S+', '[URL REDACTED]', message)
    message = re.sub(r'[A-Za-z0-9_%+/=-]{20,}', '[REDACTED]', message)
    return ' '.join(message.split())[:500]


def graph_get(path, params=None, token=None):
    headers = {'Authorization': 'Bearer ' + token} if token else {}
    url = GRAPH + path + ('?' + urlencode(params) if params else '')
    try:
        with build_opener(NoRedirect).open(Request(url, headers=headers), timeout=30) as response:
            return json.load(response)
    except HTTPError as exc:
        # Redact request values and credential-shaped strings from Meta errors.
        details = ''
        try:
            error = json.load(exc).get('error', {})
            for key in ('code', 'error_subcode'):
                if type(error.get(key)) is int:
                    details += f' {key}={error[key]}'
            message = safe_error_message(error.get('message'), params, token)
            if message:
                details += ' message=' + message
        except (ValueError, AttributeError, OSError):
            pass
        raise ConnectionFailure(f'{path}: HTTP {exc.code}{details}') from None
    except (URLError, ValueError, TimeoutError):
        raise ConnectionFailure(f'{path}: network or response error; no credentials logged.') from None


def validate_redirect(value):
    url = urlsplit(value)
    if (url.scheme != 'https' or not url.hostname or url.username or url.password
            or url.path != CALLBACK or url.query or url.fragment):
        raise ValueError('Use an HTTPS URL ending in ' + CALLBACK + ', without query or fragment.')
    return value


def login_url(app_id, config_id, redirect, state):
    return 'https://www.facebook.com/dialog/oauth?' + urlencode({
        'client_id': app_id, 'config_id': config_id, 'redirect_uri': redirect,
        'response_type': 'code', 'override_default_response_type': 'true',
        'prompt': 'login', 'state': state,
    })


def callback_code(path, state):
    url = urlsplit(path)
    if url.path != CALLBACK:
        raise ValueError('Not found')
    params = parse_qs(url.query)
    if len(params.get('state', [])) != 1 or not secrets.compare_digest(params['state'][0], state):
        raise ValueError('Invalid OAuth state')
    if 'error' in params:
        raise ValueError('Authorization was declined or failed')
    if len(params.get('code', [])) != 1:
        raise ValueError('Missing authorization code')
    return params['code'][0]


def credential_path(value):
    path = Path(value).expanduser().resolve()
    if path.is_relative_to(REPO):
        raise ValueError('Credentials must be stored outside the repository.')
    if path.exists():
        raise ValueError('Output already exists; choose a new private output file.')
    return path


def save_credentials(path, data):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'w') as output:
        json.dump(data, output)
        output.write('\n')


def connect(args, secret, code):
    result = graph_get('/oauth/access_token', {
        'client_id': args.app_id, 'client_secret': secret, 'code': code,
        'redirect_uri': args.redirect_uri,
    })
    token = result.get('access_token')
    if not isinstance(token, str) or not token:
        raise ConnectionFailure('Meta did not return an access token.')
    account_id = getattr(args, 'instagram_account_id', None)
    if account_id:
        # Explicit ID verified in Business Suite; still validate token access and username.
        accounts = [graph_get('/' + account_id, {'fields': 'id,username'}, token)]
    else:
        accounts = []
        params = {'fields': 'id,username'}
        while True:
            page = graph_get('/me/assigned_instagram_accounts', params, token)
            accounts.extend(page.get('data', []))
            paging = page.get('paging', {})
            after = paging.get('cursors', {}).get('after')
            if not paging.get('next'):
                break
            if not after or params.get('after') == after:
                raise ConnectionFailure('Invalid account pagination.')
            params['after'] = after
    matches = [a for a in accounts if a.get('username', '').lower() == args.username.lower()]
    if len(matches) != 1 or not matches[0].get('id'):
        names = [a.get('username') for a in accounts]
        safe_names = [n if isinstance(n, str) and re.fullmatch(r'[A-Za-z0-9_.]{1,30}', n)
                      else '<username missing>' for n in names]
        raise ConnectionFailure(
            f'Expected @{args.username}; API returned {len(accounts)} account(s): '
            f'{", ".join(safe_names) or "none"}; matching={len(matches)}. Token not saved.')
    business = graph_get('/me', {'fields': 'client_business_id'}, token)
    if not business.get('client_business_id'):
        raise ConnectionFailure('Client business ID missing; token not saved.')
    save_credentials(args.output, {
        'access_token': token, 'instagram_account_id': matches[0]['id'],
        'username': matches[0]['username'], 'client_business_id': business['client_business_id'],
        'app_id': args.app_id, 'config_id': args.config_id,
        'obtained_at': int(time.time()), 'expires_in': result.get('expires_in'),
    })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--app-id', required=True)
    parser.add_argument('--config-id', required=True)
    parser.add_argument('--redirect-uri', required=True)
    parser.add_argument('--username', default='wine.gis')
    parser.add_argument('--instagram-account-id', help='Explicit account ID verified in Business Suite')
    parser.add_argument('--output', default='~/.winegis/instagram-oauth.json')
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    if args.instagram_account_id and not args.instagram_account_id.isdecimal():
        parser.error('Instagram account ID must contain digits only.')
    try:
        args.redirect_uri = validate_redirect(args.redirect_uri)
        args.output = credential_path(args.output)
    except ValueError as exc:
        parser.error(str(exc))
    secret = getpass.getpass('Meta App Secret (hidden; never saved): ')
    if not secret:
        parser.error('App Secret is required.')
    state = secrets.token_urlsafe(32)
    outcome = {'done': False, 'success': False}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *unused):
            pass

        def do_GET(self):
            try:
                code = callback_code(self.path, state)
            except ValueError as exc:
                self.reply(400, str(exc))
                return
            outcome['done'] = True
            try:
                connect(args, secret, code)
                outcome['success'] = True
                self.reply(200, 'Instagram connected. You may close this window. Nothing was published.')
            except ConnectionFailure as exc:
                print(f'Connection failed: {exc}', flush=True)
                self.reply(502, f'Connection failed: {exc}. No content was published.')
            except (OSError, KeyError, TypeError):
                print('Connection failed. Token not confirmed saved; inspect configuration, not credentials.')
                self.reply(502, 'Connection failed. Check the local terminal. No content was published.')

        def reply(self, status, message):
            body = message.encode()
            self.send_response(status)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    with HTTPServer(('127.0.0.1', args.port), Handler) as server:
        server.timeout = 1
        print('Open this URL after registering the exact HTTPS callback in Meta:', flush=True)
        print(login_url(args.app_id, args.config_id, args.redirect_uri, state), flush=True)
        deadline = time.monotonic() + 600
        while not outcome['done'] and time.monotonic() < deadline:
            server.handle_request()
    if outcome['success']:
        print(f'Connected @{args.username}. Private credentials saved outside repository. Publishing not tested.')
        return 0
    print('No successful connection. Listener stopped.')
    return 1


if __name__ == '__main__':
    raise SystemExit(main())
