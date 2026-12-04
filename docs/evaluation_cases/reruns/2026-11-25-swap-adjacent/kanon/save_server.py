# Saves POSTed bodies to this directory as <path>.json (127.0.0.1:8765, CORS open). Used only while recording.
import http.server, pathlib, re
here = pathlib.Path(__file__).resolve().parent
class H(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', '*'); self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()
    def do_POST(self):
        name = re.sub(r'[^A-Za-z0-9_.-]', '', self.path.strip('/'))
        body = self.rfile.read(int(self.headers['Content-Length']))
        (here / f'{name}.json').write_bytes(body)
        self.send_response(200); self._cors(); self.end_headers(); self.wfile.write(b'ok')
http.server.ThreadingHTTPServer(('127.0.0.1', 8765), H).serve_forever()
