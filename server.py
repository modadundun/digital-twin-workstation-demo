"""Portable, loopback-only static server. No third-party Python dependencies."""
import argparse
import functools
import http.server
import json
import re
import threading
import time
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
last_active = time.monotonic()


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.mjs': 'text/javascript', '.wasm': 'application/wasm',
                      '.task': 'application/octet-stream'}

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Embedder-Policy', 'require-corp')
        super().end_headers()

    def send_head(self):
        self._remaining = None
        requested = self.headers.get('Range')
        file_path = Path(self.translate_path(self.path))
        if not requested or not file_path.is_file():
            return super().send_head()
        size = file_path.stat().st_size
        match = re.fullmatch(r'bytes=(\d*)-(\d*)', requested)
        if not match or not any(match.groups()) or size == 0:
            self.send_error(416, 'Invalid byte range')
            return None
        first, last = match.groups()
        start = int(first) if first else max(0, size - int(last))
        end = min(int(last), size - 1) if first and last else size - 1
        if start > end or start >= size:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.send_header('Content-Length', '0')
            self.end_headers()
            return None
        file = file_path.open('rb')
        file.seek(start)
        self._remaining = end - start + 1
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(str(file_path)))
        self.send_header('Content-Length', str(self._remaining))
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.end_headers()
        return file

    def copyfile(self, source, outputfile):
        if self._remaining is None:
            return super().copyfile(source, outputfile)
        while self._remaining:
            chunk = source.read(min(65536, self._remaining))
            if not chunk:
                break
            outputfile.write(chunk)
            self._remaining -= len(chunk)

    def do_GET(self):
        if self.path == '/_health':
            payload = json.dumps({'app': 'motion-lab', 'root': str(ROOT)}).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
        else:
            super().do_GET()

    def do_POST(self):
        global last_active
        if self.path != '/_heartbeat':
            self.send_error(404)
            return
        last_active = time.monotonic()
        self.send_response(204)
        self.end_headers()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8917)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    handler = functools.partial(Handler, directory=str(ROOT))
    try:
        server = http.server.ThreadingHTTPServer(('127.0.0.1', args.port), handler)
    except OSError:
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    server.daemon_threads = True
    url = f'http://localhost:{server.server_port}/'
    if args.open:
        threading.Timer(.5, lambda: webbrowser.open(url)).start()

        def idle_shutdown():
            while time.monotonic() - last_active < 180:
                time.sleep(15)
            server.shutdown()
        threading.Thread(target=idle_shutdown, daemon=True).start()
    try:
        server.serve_forever()
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
