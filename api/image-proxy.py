import json
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

ROOT_DIR = str(Path(__file__).resolve().parent.parent)
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from server import ALLOWED_IMAGE_HOSTS, fetch_url


class handler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        query = urllib.parse.parse_qs(parsed.query)
        img_url = (query.get("url") or [""])[0]

        parsed_img = urllib.parse.urlparse(img_url)
        host = parsed_img.hostname or ""
        if parsed_img.scheme not in ("http", "https") or (
            host not in ALLOWED_IMAGE_HOSTS
            and not host.endswith(".scdn.co")
            and not host.endswith(".spotifycdn.com")
            and not host.endswith(".mzstatic.com")
        ):
            self._send_json(400, {"error": "Unsupported image host"})
            return

        try:
            img_bytes, content_type = fetch_url(img_url)
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(img_bytes)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(img_bytes)
        except Exception as exc:
            self._send_json(502, {"error": f"Image fetch failed: {exc}"})
