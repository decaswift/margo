"""Static file server that allows every origin (Access-Control-Allow-Origin: *).
Usage: cors_server.py <port> (serves the current directory)."""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("", int(sys.argv[1])), Handler).serve_forever()
