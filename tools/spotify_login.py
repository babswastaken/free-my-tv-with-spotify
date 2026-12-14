"""Signs Free My TV in to your Spotify, once, on this computer.

Needs spotify_client_id= in config.properties: the Client ID of your own app at developer.spotify.com/dashboard, with
the redirect URI http://127.0.0.1:8888/callback. Opens Spotify's sign-in page in your browser; after you agree, it
writes spotify_refresh_token= and spotify_signed_in= into config.properties (the token is never printed). Build and
install again afterwards: the TV gets the sign-in inside its package and keeps it fresh itself.
"""
import base64
import hashlib
import http.server
import json
import os
import secrets
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG = os.path.join(ROOT, 'config.properties')
REDIRECT = 'http://127.0.0.1:8888/callback'
# streaming, user-read-email and user-read-private: Free My TV itself plays the music (Spotify's Web Playback SDK).
SCOPES = ('user-read-playback-state user-modify-playback-state user-read-currently-playing user-read-recently-played '
          'streaming user-read-email user-read-private')


def read_value(key):
    with open(CONFIG, encoding='utf-8-sig') as f:
        for line in f:
            line = line.strip()
            if line.startswith(key + '='):
                return line.split('=', 1)[1].strip().strip('"')
    return ''


def write_values(values):
    with open(CONFIG, encoding='utf-8-sig') as f:
        lines = f.read().splitlines()
    for key, value in values.items():
        for i, line in enumerate(lines):
            if line.strip().startswith(key + '='):
                lines[i] = '%s=%s' % (key, value)
                break
        else:
            lines.append('%s=%s' % (key, value))
    with open(CONFIG, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    client_id = read_value('spotify_client_id')
    if not client_id:
        sys.exit('Put spotify_client_id=<your Client ID> in config.properties first.')
    verifier = base64.urlsafe_b64encode(secrets.token_bytes(64)).rstrip(b'=').decode()
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    state = secrets.token_urlsafe(16)
    got = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            url = urllib.parse.urlparse(self.path)
            if url.path != '/callback':
                self.send_response(404)
                self.end_headers()
                return
            q = urllib.parse.parse_qs(url.query)
            if q.get('state', [''])[0] == state:
                got['code'] = q.get('code', [''])[0]
                got['error'] = q.get('error', [''])[0]
            ok = bool(got.get('code'))
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write(('<html><body style="font-family:sans-serif;text-align:center;padding-top:80px">'
                              '<h1>%s</h1><p>You can close this tab.</p></body></html>'
                              % ('Free My TV is signed in to Spotify' if ok else 'Sign-in didn\'t finish')).encode())

        def log_message(self, *args):
            pass

    server = http.server.HTTPServer(('127.0.0.1', 8888), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = 'https://accounts.spotify.com/authorize?' + urllib.parse.urlencode({
        'client_id': client_id, 'response_type': 'code', 'redirect_uri': REDIRECT, 'scope': SCOPES,
        'code_challenge_method': 'S256', 'code_challenge': challenge, 'state': state})
    print('Opening Spotify in your browser. Sign in there and press Agree.')
    print('(If no browser opens, copy this address into one:)\n' + url + '\n', flush=True)
    if '--no-browser' not in sys.argv:
        webbrowser.open(url)
    deadline = time.time() + 1800
    while 'code' not in got and 'error' not in got and time.time() < deadline:
        time.sleep(0.3)
    time.sleep(0.5)
    server.shutdown()
    if not got.get('code'):
        sys.exit('Spotify sign-in didn\'t finish (%s). Run this again.' % (got.get('error') or 'timed out'))

    body = urllib.parse.urlencode({'grant_type': 'authorization_code', 'code': got['code'], 'redirect_uri': REDIRECT,
                                   'client_id': client_id, 'code_verifier': verifier}).encode()
    req = urllib.request.Request('https://accounts.spotify.com/api/token', data=body,
                                 headers={'Content-Type': 'application/x-www-form-urlencoded'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            token = json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        sys.exit('Spotify refused the sign-in (%s). Check the redirect URI in your app is exactly %s' % (e.code, REDIRECT))
    if not token.get('refresh_token'):
        sys.exit('Spotify sent no refresh token. Run this again.')
    streaming = 'streaming' in (token.get('scope') or '').split()
    write_values({'spotify_refresh_token': token['refresh_token'], 'spotify_signed_in': str(int(time.time())),
                  'spotify_streaming': 'true' if streaming else 'false'})
    print('Signed in. Saved to config.properties (not shown here).')


if __name__ == '__main__':
    main()
