import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock


ROOT = Path(__file__).resolve().parent
ASSETS = {'/': ('index.html', 'text/html'), '/tank.css': ('tank.css', 'text/css'),
          '/tank.js': ('tank.js', 'application/javascript')}
TUNING = {'maxSpeedTenths': (0, 80), 'fishBrightness': (0, 7),
          'foodBrightness': (0, 7), 'blinkHz': (1, 8)}
COMMANDS = {'/api/feed': ('aquarium_feed', {'col': (0, 12), 'row': (0, 7)}),
            '/api/count': ('aquarium_set_count', {'count': (0, 15)}),
            '/api/tuning': ('aquarium_set_tuning', TUNING)}


def valid_fields(obj, fields):
    return (type(obj) is dict and obj.keys() == fields.keys() and
            all(type(obj[k]) is int and lo <= obj[k] <= hi for k, (lo, hi) in fields.items()))


def unique_object(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError('Duplicate field')
    return obj


class Handler(BaseHTTPRequestHandler):
    timeout = 10

    def reply(self, status, data, mime='application/json'):
        if mime == 'application/json':
            data = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(data)

    def fail(self, status, message):
        self.reply(status, {'error': message})

    def rpc(self, method, *params):
        if not self.server.rpc_lock.acquire(blocking=False):
            return self.fail(503, 'Board busy. Try again.')
        try:
            result = self.server.bridge.call(method, *params, timeout=3)
        except TimeoutError:
            return self.fail(504, 'Board did not reply in time.')
        except Exception:
            return self.fail(502, 'Board connection or command failed.')
        finally:
            self.server.rpc_lock.release()
        if method == 'aquarium_count':
            if type(result) is int and 0 <= result <= 15:
                return self.reply(200, {'count': result})
        elif method == 'aquarium_tuning':
            if isinstance(result, (list, tuple)) and len(result) == len(TUNING):
                values = dict(zip(TUNING, result))
                if valid_fields(values, TUNING):
                    return self.reply(200, values)
        elif method == 'aquarium_set_tuning' and result is False:
            return self.fail(409, 'Board rejected the tuning settings.')
        elif result is True:
            return self.reply(200, {'ok': True})
        elif method == 'aquarium_feed' and result is False:
            return self.fail(409, 'This spot already has food, or the tank holds four pellets.')
        self.fail(502, 'Board did not confirm the command.')

    def do_GET(self):
        if self.path == '/api/count':
            return self.rpc('aquarium_count')
        if self.path == '/api/tuning':
            return self.rpc('aquarium_tuning')
        if self.path in ASSETS:
            name, mime = ASSETS[self.path]
            return self.reply(200, (ROOT / name).read_bytes(), mime)
        self.fail(404, 'Not found.')

    def do_POST(self):
        if self.path not in COMMANDS:
            return self.fail(404, 'Not found.')
        if self.headers.get_content_type() != 'application/json':
            return self.fail(415, 'Use application/json.')
        lengths = self.headers.get_all('Content-Length', [])
        if ('Transfer-Encoding' in self.headers or len(lengths) != 1 or
                not lengths[0].isascii() or not lengths[0].isdigit()):
            return self.fail(400, 'Send one content length.')
        if len(lengths[0]) > 3 or int(lengths[0]) > 256:
            return self.fail(413, 'Body exceeds 256 bytes.')
        method, fields = COMMANDS[self.path]
        try:
            size = int(lengths[0])
            body = self.rfile.read(size)
            obj = json.loads(body.decode('utf-8'), object_pairs_hook=unique_object)
            if len(body) != size or not valid_fields(obj, fields):
                raise ValueError
        except TimeoutError:
            return self.fail(408, 'Request body timed out.')
        except ValueError:
            return self.fail(400, 'Invalid command fields or values.')
        self.rpc(method, *(obj[k] for k in fields))


def make_server(address, bridge):
    server = ThreadingHTTPServer(address, Handler)
    server.bridge = bridge
    server.rpc_lock = Lock()
    return server


if __name__ == '__main__':
    from arduino.app_utils import Bridge

    with make_server(('0.0.0.0', 7000), Bridge) as httpd:
        print('Pixel Aquarium listening on port 7000', flush=True)
        httpd.serve_forever()
