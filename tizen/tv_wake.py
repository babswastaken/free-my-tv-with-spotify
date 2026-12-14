"""Free My TV at power-on, from this computer.

The Samsung TV doesn't reopen developer apps by itself, so this runs in the background (Windows starts it at
sign-in, from the Startup folder) and asks the TV every 3 seconds whether it's on (its own server, port 8001). When it
goes from off or standby to on, it opens Free My TV over the TV's developer connection (SDB, port 26101), as
tizen/install.py does. It never changes anything else, and does nothing at its own start if the TV is already on.

Needs: this computer on, awake and on the TV's network, and the TV's Developer mode Host PC IP set to this computer.
Remove it: delete "Free My TV at power-on" from the Startup folder (Win+R, shell:startup) and this folder.
First run: python tv_wake.py --ip <your TV's IP> saves your TV's address in tv_wake.conf next to this file (it stays
on your computer and is never uploaded). Or set the FREEMYTV_TV_IP environment variable.
python tv_wake.py --test opens Free My TV once now, to check the connection.
"""
import json
import os
import socket
import struct
import sys
import time
import urllib.request

APP_ID = 'FreeMyTVio.FreeMyTV'
SDB_PORT = 26101
HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(HERE, 'tv_wake.log')
CONF = os.path.join(HERE, 'tv_wake.conf')


def load_ip():
    """Your TV's IP: --ip saves it, then FREEMYTV_TV_IP or tv_wake.conf."""
    if '--ip' in sys.argv:
        i = sys.argv.index('--ip')
        if i + 1 >= len(sys.argv):
            sys.exit('Usage: python tv_wake.py --ip <your TV IP>')
        with open(CONF, 'w', encoding='utf-8') as f:
            f.write(sys.argv[i + 1].strip() + '\n')
        print('Saved. Run python tv_wake.py --test to check it.')
        sys.exit(0)
    ip = os.environ.get('FREEMYTV_TV_IP', '').strip()
    if not ip and os.path.exists(CONF):
        with open(CONF, encoding='utf-8') as f:
            ip = f.read().strip()
    if not ip:
        sys.exit("No TV address yet. Run: python tv_wake.py --ip <your TV's IP>")
    return ip


TV_IP = None


def log(msg):
    try:
        if os.path.exists(LOG) and os.path.getsize(LOG) > 200000:
            os.replace(LOG, LOG + '.old')
        with open(LOG, 'a', encoding='utf-8') as f:
            f.write(time.strftime('%Y-%m-%d %H:%M:%S ') + msg + '\n')
    except OSError:
        pass


def power():
    """'on', 'standby' or None (no answer: off, or not on the network)."""
    try:
        with urllib.request.urlopen('http://%s:8001/api/v2/' % TV_IP, timeout=2) as r:
            dev = json.loads(r.read()).get('device', {})
        return (dev.get('PowerState') or 'on').lower()
    except Exception:
        return None


def sdb_shell(command, until, seconds=20):
    """Runs one command over SDB (ADB's framing) and returns its output."""
    sock = socket.create_connection((TV_IP, SDB_PORT), timeout=10)

    def send(cmd, a0, a1, data=b''):
        c = struct.unpack('<I', cmd)[0]
        sock.sendall(struct.pack('<6I', c, a0, a1, len(data), sum(data) & 0xFFFFFFFF, c ^ 0xFFFFFFFF) + data)

    buf = [b'']

    def recv(n):
        while len(buf[0]) < n:
            chunk = sock.recv(65536)
            if not chunk:
                raise ConnectionError('the TV closed the connection')
            buf[0] += chunk
        out, buf[0] = buf[0][:n], buf[0][n:]
        return out

    def read():
        cmd, a0, a1, n, _, _ = struct.unpack('<6I', recv(24))
        return struct.pack('<I', cmd), a0, a1, recv(n) if n else b''

    try:
        send(b'CNXN', 0x01000000, 256 * 1024, b'host::\0')
        if read()[0] != b'CNXN':
            raise ConnectionError('the TV refused the connection')
        send(b'OPEN', 1, 0, ('shell:' + command).encode() + b'\0')
        text, end = b'', time.time() + seconds
        while time.time() < end:
            sock.settimeout(max(0.1, end - time.time()))
            try:
                cmd, remote, local, data = read()
            except socket.timeout:
                break
            if cmd == b'WRTE':
                text += data
                send(b'OKAY', local, remote)
                if until and until in text.decode('utf-8', 'replace'):
                    break
            elif cmd == b'CLSE':
                break
        return text.decode('utf-8', 'replace')
    finally:
        sock.close()


def open_app():
    for attempt in range(4):
        try:
            out = sdb_shell('0 was_execute ' + APP_ID, 'launched')
            log('opened Free My TV: ' + ' '.join(out.split())[:120])
            return True
        except Exception as e:
            log('try %d: %s' % (attempt + 1, type(e).__name__ + ': ' + str(e)))
            time.sleep(5)
    return False


def main():
    global TV_IP
    TV_IP = load_ip()
    if '--test' in sys.argv:
        log('test')
        print('opened' if open_app() else 'failed (see tv_wake.log)')
        return
    # One at a time: a second copy (signed in twice) leaves at once.
    lock = socket.socket()
    try:
        lock.bind(('127.0.0.1', 47613))
    except OSError:
        return
    log('watching %s' % TV_IP)
    # Only a real power-on opens Free My TV: the TV said it was in standby, or it didn't answer for a whole minute
    # (off). A single unanswered question while the TV is on (it's busy, Wi-Fi hiccups) counts for nothing: those
    # pulled people out of Netflix every minute or two.
    off_since = None if power() == 'on' else time.time()
    standby = False
    while True:
        time.sleep(3)
        now = power()
        if now != 'on':
            if off_since is None:
                off_since = time.time()
            if now == 'standby':
                standby = True
            continue
        if off_since is not None:
            gone = time.time() - off_since
            if standby or gone >= 60:
                log('TV on (off for %d s%s)' % (gone, ', standby' if standby else ''))
                time.sleep(4)   # let the TV's own start finish, then open over it
                open_app()
        off_since = None
        standby = False


if __name__ == '__main__':
    main()
