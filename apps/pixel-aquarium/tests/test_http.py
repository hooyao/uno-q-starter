import http.client
import json
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'linux' / 'python'))
from main import make_server


class AquariumHTTP(unittest.TestCase):
    def setUp(self):
        self.bridge = Mock()
        self.httpd = make_server(('127.0.0.1', 0), self.bridge)
        thread = threading.Thread(target=self.httpd.serve_forever, args=(0.01,))
        thread.start()
        self.addCleanup(self.httpd.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(self.httpd.shutdown)

    def request(self, method, path, body=None, media='application/json'):
        conn = http.client.HTTPConnection(*self.httpd.server_address, timeout=2)
        try:
            conn.request(method, path, body, {'Content-Type': media})
            response = conn.getresponse()
            data = response.read()
            if response.getheader('Content-Type').startswith('application/json'):
                data = json.loads(data)
            return response.status, data
        finally:
            conn.close()

    def test_page_and_assets_do_not_require_board(self):
        for path, text in [('/', b'Pixel Aquarium'), ('/tank.css', b'aspect-ratio'), ('/tank.js', b'/api/feed')]:
            code, body = self.request('GET', path)
            self.assertEqual(code, 200)
            self.assertIn(text, body)
        self.assertEqual(self.request('GET', '/main.py')[0], 404)
        self.bridge.call.assert_not_called()

    def test_command_limits_and_wire_arguments(self):
        self.bridge.call.return_value = True
        for endpoint, obj, method in [('feed', {'col': 0, 'row': 0}, 'feed'), ('feed', {'col': 12, 'row': 7}, 'feed'),
                                      ('count', {'count': 0}, 'set_count'), ('count', {'count': 15}, 'set_count')]:
            self.assertEqual(self.request('POST', '/api/' + endpoint, json.dumps(obj)), (200, {'ok': True}))
            self.bridge.call.assert_called_with('aquarium_' + method, *obj.values(), timeout=3)
        self.bridge.call.return_value = 0
        self.assertEqual(self.request('GET', '/api/count'), (200, {'count': 0}))
        self.bridge.call.assert_called_with('aquarium_count', timeout=3)

    def test_tuning_round_trip_contract(self):
        for speed, fish, food, hz in [(0, 0, 0, 1), (80, 7, 7, 8), (37, 2, 6, 4)]:
            with self.subTest(speed=speed):
                values = {'blinkHz': hz, 'foodBrightness': food, 'fishBrightness': fish, 'maxSpeedTenths': speed}
                self.bridge.call.return_value = True
                self.assertEqual(self.request('POST', '/api/tuning', json.dumps(values)), (200, {'ok': True}))
                self.bridge.call.assert_called_with('aquarium_set_tuning', speed, fish, food, hz, timeout=3)
                self.bridge.call.return_value = [speed, fish, food, hz]
                self.assertEqual(self.request('GET', '/api/tuning'), (200, values))
                self.bridge.call.assert_called_with('aquarium_tuning', timeout=3)

    def test_invalid_tuning_does_not_reach_board(self):
        values = {'maxSpeedTenths': 50, 'fishBrightness': 2, 'foodBrightness': 6, 'blinkHz': 4}
        invalid = [{}, {**values, 'extra': 0}]
        for key, low, high in [('maxSpeedTenths', 0, 80), ('fishBrightness', 0, 7),
                               ('foodBrightness', 0, 7), ('blinkHz', 1, 8)]:
            invalid.extend({**values, key: bad} for bad in [low - 1, high + 1, True, 1.0, '1'])
        for obj in invalid:
            with self.subTest(obj=obj):
                self.assertEqual(self.request('POST', '/api/tuning', json.dumps(obj))[0], 400)
        self.bridge.call.assert_not_called()

    def test_unconfirmed_tuning(self):
        for result in [True, [], [50, 2, 6, 4, 0], [50, 2, 6, 0], [50, True, 6, 4], '5264']:
            self.bridge.call.return_value = result
            self.assertEqual(self.request('GET', '/api/tuning')[0], 502)
        body = '{"maxSpeedTenths":50,"fishBrightness":2,"foodBrightness":6,"blinkHz":4}'
        for result, status in [(False, 409), (1, 502), (None, 502)]:
            self.bridge.call.return_value = result
            self.assertEqual(self.request('POST', '/api/tuning', body)[0], status)

    def test_bad_input_never_calls_board(self):
        for body in ['{', '[]', '{}', '{"count":true}', '{"count":1.0}', '{"count":"6"}', '{"count":16}',
                     '{"count":-1}', '{"count":2,"count":3}', '{"count":2,"extra":4}']:
            with self.subTest(body=body):
                self.assertEqual(self.request('POST', '/api/count', body)[0], 400)
        for body in ['{"col":13,"row":0}', '{"col":0,"row":8}']:
            self.assertEqual(self.request('POST', '/api/feed', body)[0], 400)
        self.assertEqual(self.request('POST', '/api/count', ' ' * 257)[0], 413)
        self.assertEqual(self.request('POST', '/api/count', '{}', 'text/plain')[0], 415)
        self.bridge.call.assert_not_called()

    def test_unconfirmed_result_is_not_success(self):
        for value in [True, 16, -1, '6', None]:
            self.bridge.call.return_value = value
            self.assertEqual(self.request('GET', '/api/count')[0], 502)
        for value in [False, 1, None]:
            self.bridge.call.return_value = value
            self.assertEqual(self.request('POST', '/api/count', '{"count":6}')[0], 502)
        for error, code in [(TimeoutError(), 504), (ConnectionError(), 502), (ValueError(), 502)]:
            self.bridge.call.side_effect = error
            self.assertEqual(self.request('GET', '/api/count')[0], code)

    def test_rejected_food_is_not_shown_as_an_accepted_drop(self):
        self.bridge.call.return_value = False
        self.assertEqual(self.request('POST', '/api/feed', '{"col":0,"row":0}')[0], 409)

    def test_overlapping_command_fails_without_second_rpc(self):
        entered, release = threading.Event(), threading.Event()

        def slow_call(*args, **kwargs):
            entered.set()
            release.wait(2)
            return 6

        self.bridge.call.side_effect = slow_call
        worker = threading.Thread(target=self.request, args=('GET', '/api/count'))
        worker.start()
        try:
            self.assertTrue(entered.wait(1))
            self.assertEqual(self.request('POST', '/api/count', '{"count":6}')[0], 503)
            self.bridge.call.assert_called_once()
        finally:
            release.set()
            worker.join()
