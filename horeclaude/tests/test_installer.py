import http.client
import http.server
import importlib.util
import json
from pathlib import Path
import plistlib
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'installer/payload/Library/Application Support/HoreRoute'


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


setup = load('setup', BASE / 'setup.py')
gateway = load('gateway', ROOT / 'src/HoreRoute-Slots.py')


class Installation(unittest.TestCase):
    def test_configuration_and_upgrade(self):
        with tempfile.TemporaryDirectory(prefix='Mac & João ') as tmp:
            home = Path(tmp)
            profile, agent, local = setup.configure(home)
            self.assertEqual(agent.parent, home / 'Library/LaunchAgents')
            upstream = profile.parent.parent / 'freellm.key'
            self.assertFalse(upstream.exists())
            self.assertEqual(json.loads(profile.read_bytes())['inference']['credential']['apiKey'], local)
            self.assertEqual([m['name'] for m in json.loads(profile.read_bytes())['models']['list']],
                             [m[0] for m in gateway.CANON] + [gateway.LOCAL])
            setup.configure(home, 'test-upstream', 'example.test')
            _, _, second = setup.configure(home)
            self.assertEqual(local, second)
            self.assertNotIn('test-upstream', profile.read_text())
            self.assertEqual(upstream.read_text(), 'test-upstream')
            self.assertFalse((home / 'Downloads').exists())
            self.assertTrue(list(agent.parent.glob('*.backup-*')))
            for path in (profile, agent, upstream):
                self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            plist = plistlib.loads(agent.read_bytes())
            self.assertEqual(plist['ProgramArguments'][-2:], [str(profile), '--service'])
            self.assertEqual(plist['EnvironmentVariables']['HOREROUTE_OLLAMA_HOST'], 'example.test')
            with self.assertRaises(ValueError):
                setup.configure(home, '', 'http://example.test:11434')


class MockProvider(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.received.append((self.path, self.headers.get('x-api-key'),
                                     self.headers.get('Authorization'), body['model']))
        self.send_response(200)
        self.send_header('Content-Length', '2')
        self.end_headers()
        self.wfile.write(b'OK')


class Routing(unittest.TestCase):
    def server(self, handler):
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
        self.addCleanup(server.server_close)
        worker = threading.Thread(target=server.serve_forever, args=(.02,), daemon=True)
        worker.start()
        self.addCleanup(worker.join)
        self.addCleanup(server.shutdown)
        return server

    def setUp(self):
        self.provider = self.server(MockProvider)
        self.provider.received = []
        self.proxy = self.server(gateway.Bridge)
        self.proxy.key = 'test-local'
        self.proxy.upstream_key = 'test-upstream'
        self.proxy.upstream_port = self.provider.server_port

    def request(self, model, secret='test-local'):
        conn = http.client.HTTPConnection('127.0.0.1', self.proxy.server_port, timeout=3)
        try:
            body = json.dumps({'model': model, 'messages': [{'role': 'user', 'content': 'teste'}]})
            conn.request('POST', '/v1/messages', body, {'Authorization': 'Bearer ' + secret})
            res = conn.getresponse()
            return res.status, res.read()
        finally:
            conn.close()

    def test_remote_auth_and_routing(self):
        for model, route, _, _ in gateway.CANON:
            self.assertEqual(self.request(model), (200, b'OK'))
            self.assertEqual(self.provider.received[-1], ('/v1/messages', 'test-upstream', None, route))

    def test_ollama_never_receives_keys(self):
        original = http.client.HTTPConnection

        def connect(host, port, **kwargs):
            if port == 11434:
                return original('127.0.0.1', self.provider.server_port, **kwargs)
            return original(host, port, **kwargs)

        with patch.object(http.client, 'HTTPConnection', connect):
            self.assertEqual(self.request(gateway.LOCAL), (200, b'OK'))
        self.assertEqual(self.provider.received, [('/v1/messages', None, None, gateway.OLLAMA_MODEL)])

    def test_rejects_invalid_and_missing_keys(self):
        model = gateway.CANON[0][0]
        self.assertEqual(self.request(model, 'wrong')[0], 401)
        self.proxy.upstream_key = ''
        self.assertEqual(self.request(model)[0], 503)
        self.assertEqual(self.provider.received, [])
