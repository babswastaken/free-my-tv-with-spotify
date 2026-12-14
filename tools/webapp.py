"""What the LG (webos/build.py) and Samsung (tizen/build.py) packages share: the settings and the web app's files.

The settings come from config.properties, the same file as the Android build. --generic leaves it out (the GitHub
release is built that way): no TMDB key, and the TV's time zone picks the city, the currency and the region.
"""
import json
import os
import re
import shutil
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import translate  # noqa: E402  (the catalogues and the keys the web app uses)

GENERIC = {'tmdbKey': '', 'tmdbRegion': '', 'latitude': '', 'longitude': '', 'city': '', 'language': 'auto',
           'currency': '', 'temperature': 'auto', 'theme': 'auto', 'showCrypto': True, 'hideAnimation': False, 'kidsPicks': False, 'hideApps': [],
           'shelfApps': [], 'drawerFirst': False, 'smartHub': False, 'openPicksIn': 'apps', 'clockFormat': 'auto',
           'focusColor': '', 'animate': False, 'background': 'default', 'backgroundColors': [], 'backgroundPhotoPath': '',
           'spotifyClientId': '', 'spotifyRefresh': '', 'spotifySeed': '', 'spotifyAutoplay': False,
           'spotifyStreaming': False, 'frontOnWake': False}


def config_from_args(args):
    """The settings for these command-line arguments (--generic, --config PATH or config.properties)."""
    if '--generic' in args:
        return dict(GENERIC)
    path = os.path.join(ROOT, 'config.properties')
    if '--config' in args:
        path = os.path.abspath(args[args.index('--config') + 1])
    return read_config(path)


def read_config(path):
    if not os.path.exists(path):
        shutil.copy(os.path.join(ROOT, 'config.example.properties'), path)
        print('Created config.properties: add your TMDB key and your city there (optional), then build again.')
    values = {}
    try:
        with open(path, encoding='utf-8-sig') as f:
            lines = f.readlines()
    except UnicodeDecodeError:   # Notepad's "Unicode" is UTF-16
        sys.exit('config.properties is saved as UTF-16 (Notepad\'s "Unicode"). Save it as UTF-8 and build again.')
    for line in lines:
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        values[key.strip()] = value.strip().strip('"')

    def number(key, default):
        v = values.get(key, '') or default
        if not re.match(r'^-?\d+(\.\d+)?$', v):
            sys.exit('config.properties: %s must be a number (got "%s")' % (key, v))
        return v

    return {
        'tmdbKey': values.get('tmdb_key', ''),
        'tmdbRegion': values.get('tmdb_region', 'US') or 'US',
        'latitude': number('latitude', '40.7128'),
        'longitude': number('longitude', '-74.0060'),
        'city': values.get('city', ''),
        'language': values.get('language', 'auto') or 'auto',
        'currency': values.get('currency', 'USD') or 'USD',
        'temperature': values.get('temperature', 'auto') or 'auto',
        'theme': values.get('theme', 'auto') or 'auto',
        'showCrypto': values.get('show_crypto', 'true').lower() != 'false',
        'hideAnimation': values.get('hide_animation', 'false').lower() == 'true',
        # Picks only rated L or 10 in Brazil, without horror, thriller or crime. Not in Home Settings: kids can't undo it.
        'kidsPicks': values.get('kids_picks', 'false').lower() == 'true',
        'hideApps': [s.strip() for s in values.get('hide_apps', '').split(',') if s.strip()],
        # Where Home Settings' Picks from switches start, as on Android (Prefs.offServices): netflix, prime, disney...
        'hideServices': [s.strip().lower() for s in values.get('hide_services', '').split(',') if s.strip()],
        # A pick opens its title's page in its app, where the TV's app takes one (TV.takesTitle; Watchmode's free plan:
        # 2,500 requests a month).
        'watchmodeKey': values.get('watchmode_key', '').strip(),
        'shelfApps': [s.strip() for s in values.get('shelf_apps', '').split(',') if s.strip()],
        'drawerFirst': values.get('drawer_first', 'false').lower() == 'true',
        # Samsung: Home pressed in an app opened from here brings Free My TV back. It changes the package's manifest
        # (tizen/build.py), so only a build that asks for it carries it; the release doesn't.
        'homeButton': values.get('samsung_home_button', 'false').lower() == 'true',
        # Samsung: a Smart Hub button in the drawer, for TVs where Free My TV was made the Home app and the Home key
        # therefore no longer opens Smart Hub.
        'smartHub': values.get('samsung_hub_shortcut', 'false').lower() == 'true',
        'openPicksIn': 'nuvio' if values.get('open_picks_in', '').strip().lower() == 'nuvio' else 'apps',
        # 24 or 12 forces the clock; auto follows the language's catalogue.
        'clockFormat': values.get('clock_format', '').strip() if values.get('clock_format', '').strip() in ('24', '12') else 'auto',
        # Optional: the person's RPDB key (ratingposterdb.com): the picks' posters with their IMDb, Metacritic and Rotten Tomatoes scores.
        'rpdbKey': values.get('rpdb_key', '').strip(),
        # Trakt (Home Settings > Trakt): only the Client ID of the person's own API app; no secret (device code with PKCE).
        'traktClientId': values.get('trakt_client_id', '').strip(),
        # Your own look (web/look.js): the focus ring's color and the home screen's background.
        'focusColor': hex_color('focus_color', values.get('focus_color', '')),
        'animate': values.get('animations', 'false').lower() == 'true',
        # Spotify (web/spotify.js): the person's own developer app's Client ID, and the sign-in tools/spotify_login.py
        # wrote. The refresh token goes into the package on this TV only; it's never printed.
        'spotifyClientId': values.get('spotify_client_id', '').strip(),
        'spotifyRefresh': values.get('spotify_refresh_token', '').strip(),
        'spotifySeed': values.get('spotify_signed_in', '').strip(),
        'spotifyAutoplay': values.get('spotify_autoplay', 'true').lower() != 'false',
        'spotifyStreaming': values.get('spotify_streaming', 'false').lower() == 'true',
        # Samsung: Free My TV comes to the front by itself when the TV wakes from standby (the page runs through it).
        'frontOnWake': values.get('front_on_wake', 'false').lower() == 'true',
        # Only these languages packed (a smaller app that starts faster); empty = all of them.
        'languages': [s.strip() for s in values.get('languages', '').split(',') if s.strip()],
        'background': background_kind(values.get('background', '')),
        'backgroundColors': [hex_color('background_colors', s) for s in values.get('background_colors', '').split(',') if s.strip()][:2],
        'backgroundPhotoPath': photo_path(path, values.get('background_photo', '')),
    }


def hex_color(key, value):
    value = value.strip()
    if value and not re.match(r'^#[0-9A-Fa-f]{6}$', value):
        sys.exit('config.properties: %s must be a color like #1E3A8A (got "%s")' % (key, value))
    return value


def background_kind(value):
    value = value.strip().lower() or 'default'
    if value not in ('default', 'color', 'photo'):
        sys.exit('config.properties: background must be default, color or photo (got "%s")' % value)
    return value


def photo_path(config_path, value):
    """background_photo: a JPEG, PNG or WebP on this computer (relative to config.properties' folder), or empty."""
    value = value.strip()
    if not value:
        return ''
    full = os.path.join(os.path.dirname(os.path.abspath(config_path)), os.path.expanduser(value))
    if not os.path.isfile(full):
        sys.exit('config.properties: background_photo not found: %s' % full)
    if os.path.splitext(full)[1].lower() not in ('.jpg', '.jpeg', '.png', '.webp'):
        sys.exit('config.properties: background_photo must be a .jpg, .png or .webp picture')
    if os.path.getsize(full) > 8 * 1024 * 1024:
        sys.exit('config.properties: background_photo is over 8 MB; use a smaller copy (1920x1080 is plenty)')
    return full


def coins():
    """The coins' logos from the Android app's vector drawables, as SVG paths (BTC, ETH, SOL, USDT)."""
    out = []
    for name in ('btc', 'eth', 'sol', 'usdt'):
        with open(os.path.join(ROOT, 'app', 'res', 'drawable', 'coin_%s.xml' % name), encoding='utf-8') as f:
            out.append(re.findall(r'android:pathData="([^"]+)"', f.read()))
    return out


def catalogues(only=None):
    """Each language's catalogue (app/assets/i18n), with only the keys the web app uses: {lang: {key: text}}.
    only: the languages to pack (languages= in config.properties); English is built in and needs none."""
    keys = translate.web_keys()
    return {lang: {k: v for k, v in sorted(translate.load(lang).items()) if k in keys} for lang in translate.languages()
            if not only or lang in only}


def files(config, made_by):
    """The web app's files, {path inside the app: bytes}: web/, the settings, the catalogues, the app's symbols and font."""
    out = {}
    web = os.path.join(ROOT, 'web')
    for name in sorted(os.listdir(web)):
        if os.path.isdir(os.path.join(web, name)):
            continue
        with open(os.path.join(web, name), 'rb') as f:
            out[name] = f.read()
    icons = os.path.join(web, 'icons')
    for name in sorted(os.listdir(icons)):
        with open(os.path.join(icons, name), 'rb') as f:
            out['icons/' + name] = f.read()
    # The background photo goes in the package; only its name inside it reaches config.js, never this computer's path.
    config = dict(config)
    config['buildId'] = str(int(time.time()))   # home.js keeps its lifted logos for this build only
    photo = config.pop('backgroundPhotoPath', '')
    config['backgroundPhoto'] = ''
    if photo and config.get('background') == 'photo':
        name = 'background' + os.path.splitext(photo)[1].lower()
        with open(photo, 'rb') as f:
            out[name] = f.read()
        config['backgroundPhoto'] = name
    out['config.js'] = ('/* Generated by %s. */\nwindow.CONFIG = %s;\n'
                        % (made_by, json.dumps(config, ensure_ascii=False))).encode('utf-8')
    out['coins.js'] = ('window.COINS = %s;\n' % json.dumps(coins())).encode('utf-8')
    out['i18n.js'] = ('/* Generated by %s from app/assets/i18n. */\nwindow.I18N_CATALOGUES = %s;\n'
                      % (made_by, json.dumps(catalogues(config.get('languages')), ensure_ascii=False, separators=(',', ':')))).encode('utf-8')
    symbols = os.path.join(ROOT, 'app', 'assets', 'symbols')
    for name in sorted(os.listdir(symbols)):
        if name.endswith('.png') or name.startswith('LICENSE'):
            with open(os.path.join(symbols, name), 'rb') as f:
                out['symbols/' + name] = f.read()
    for name in ('InterVariable.ttf', 'OFL.txt'):
        with open(os.path.join(ROOT, 'app', 'assets', 'fonts', name), 'rb') as f:
            out['fonts/' + name] = f.read()
    # Inter in fixed weights for Chromium before 62 (home.css's @font-face); the variable font above stays for WOFF2-less
    # Tizen 2.4. Same family, same OFL licence.
    fonts = os.path.join(web, 'fonts')
    for name in sorted(os.listdir(fonts)):
        if name.endswith('.woff2'):
            with open(os.path.join(fonts, name), 'rb') as f:
                out['fonts/' + name] = f.read()
    return out


def preview(app, out_dir):
    """Leaves the app's files in out_dir, to open index.html in a browser."""
    if os.path.isdir(out_dir):
        shutil.rmtree(out_dir)
    for path, content in app.items():
        target = os.path.join(out_dir, path)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, 'wb') as f:
            f.write(content)
