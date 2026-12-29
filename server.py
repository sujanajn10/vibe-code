import html
import json
import mimetypes
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8765"))

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)

ALLOWED_IMAGE_HOSTS = (
    "i.scdn.co",
    "mosaic.scdn.co",
    "image-cdn-ak.spotifycdn.com",
    "image-cdn-fa.spotifycdn.com",
    "seed-mix-image.spotifycdn.com",
    "wrapped-images.spotifycdn.com",
    "lineup-images.spotifycdn.com",
    "thisis-images.spotifycdn.com",
    "charts-images.scdn.co",
    "dailymix-images.scdn.co",
    "newjams-images.scdn.co",
)

TRACK_COVER_CACHE: dict[str, str] = {}


def fetch_track_cover_oembed(track_uri: str) -> str:
    m = re.search(r"spotify:track:([A-Za-z0-9]+)", track_uri or "")
    if not m:
        return ""
    track_id = m.group(1)
    if track_id in TRACK_COVER_CACHE:
        return TRACK_COVER_CACHE[track_id]
    oembed_url = (
        "https://open.spotify.com/oembed?url="
        + urllib.parse.quote(f"https://open.spotify.com/track/{track_id}", safe="")
    )
    try:
        raw, _ = fetch_url(oembed_url, timeout=8)
        data = json.loads(raw.decode("utf-8", errors="replace"))
        thumb = data.get("thumbnail_url") or ""
        if thumb:
            TRACK_COVER_CACHE[track_id] = thumb
        return thumb
    except Exception:
        return ""


def extract_playlist_id(raw_url: str) -> str | None:
    raw_url = raw_url.strip()
    if re.fullmatch(r"[A-Za-z0-9]{22}", raw_url):
        return raw_url
    m = re.search(r"spotify:playlist:([A-Za-z0-9]+)", raw_url)
    if m:
        return m.group(1)
    m = re.search(r"open\.spotify\.com/(?:intl-[a-z]+/)?playlist/([A-Za-z0-9]+)", raw_url)
    if m:
        return m.group(1)
    return None


def fetch_url(url: str, timeout: int = 15) -> tuple[bytes, str]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept-Language": "en-US,en;q=0.9",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        content_type = resp.headers.get("Content-Type", "application/octet-stream")
        return resp.read(), content_type


def _find_next_data(page_html: str) -> dict | None:
    m = re.search(
        r'<script[^>]+id=["\']__NEXT_DATA__["\'][^>]*>(.*?)</script>',
        page_html,
        re.DOTALL,
    )
    if not m:
        return None
    try:
        return json.loads(html.unescape(m.group(1)))
    except json.JSONDecodeError:
        return None


def _pick_best_image(sources: list[dict] | None) -> str:
    if not sources:
        return ""
    valid = [s for s in sources if isinstance(s, dict) and s.get("url")]
    if not valid:
        return ""
    valid.sort(key=lambda s: s.get("width") or s.get("height") or 0, reverse=True)
    return valid[0]["url"]


def _parse_embed_next_data(data: dict) -> dict | None:
    try:
        entity = data["props"]["pageProps"]["state"]["data"]["entity"]
    except (KeyError, TypeError):
        return None

    title = entity.get("name") or entity.get("title") or "Spotify Playlist"
    subtitle = entity.get("subtitle") or ""
    track_list = entity.get("trackList") or []

    playlist_cover = ""
    if isinstance(entity.get("coverArt"), dict):
        playlist_cover = _pick_best_image(entity["coverArt"].get("sources"))

    tracks = []
    missing_indices = []
    for idx, item in enumerate(track_list):
        if not isinstance(item, dict):
            continue
        name = item.get("title") or item.get("name") or f"Track {idx + 1}"
        artist = item.get("subtitle") or ""
        if not artist and isinstance(item.get("artists"), list):
            artist = ", ".join(
                a.get("name", "") for a in item["artists"] if isinstance(a, dict)
            )
        cover = ""
        if isinstance(item.get("album"), dict):
            cover = _pick_best_image(item["album"].get("images"))
        if not cover:
            cover = _pick_best_image(
                (item.get("coverArt") or {}).get("sources")
                or item.get("images")
            )

        uri = item.get("uri") or item.get("uid") or f"track-{idx}"
        if not cover and uri.startswith("spotify:track:"):
            missing_indices.append((len(tracks), uri))

        tracks.append(
            {
                "id": uri,
                "title": name,
                "artist": artist,
                "coverUrl": cover,
                "durationMs": item.get("duration") or 0,
            }
        )

    if missing_indices:
        with ThreadPoolExecutor(max_workers=12) as pool:
            covers = list(pool.map(lambda pair: fetch_track_cover_oembed(pair[1]), missing_indices))
        for (track_idx, _), fetched_cover in zip(missing_indices, covers):
            tracks[track_idx]["coverUrl"] = fetched_cover or playlist_cover
    else:
        for t in tracks:
            if not t["coverUrl"]:
                t["coverUrl"] = playlist_cover

    if not tracks:
        return None

    return {
        "title": title,
        "subtitle": subtitle,
        "tracks": tracks,
    }


def _parse_embed_fallback_json(page_html: str) -> dict | None:
    # Fallback: look for Spotify's embedded JSON resource script or initial-state
    for pattern in (
        r'<script[^>]+id=["\']initial-state["\'][^>]*>(.*?)</script>',
        r'Spotify\.Entity\s*=\s*(\{.*?\});',
    ):
        m = re.search(pattern, page_html, re.DOTALL)
        if not m:
            continue
        raw = m.group(1).strip()
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict) and "tracks" in payload:
            items = (payload.get("tracks") or {}).get("items") or []
            tracks = []
            for idx, entry in enumerate(items):
                track = entry.get("track") if isinstance(entry, dict) else None
                if not isinstance(track, dict):
                    continue
                album = track.get("album") or {}
                cover = _pick_best_image(album.get("images"))
                artists = ", ".join(
                    a.get("name", "")
                    for a in (track.get("artists") or [])
                    if isinstance(a, dict)
                )
                tracks.append(
                    {
                        "id": track.get("id") or f"track-{idx}",
                        "title": track.get("name") or f"Track {idx + 1}",
                        "artist": artists,
                        "coverUrl": cover,
                        "durationMs": track.get("duration_ms") or 0,
                    }
                )
            if tracks:
                return {
                    "title": payload.get("name") or "Spotify Playlist",
                    "subtitle": (payload.get("owner") or {}).get("display_name") or "",
                    "tracks": tracks,
                }
    return None


def _format_mzstatic_url(artwork: dict | None, size: int = 600) -> str:
    if not isinstance(artwork, dict):
        return ""
    dct = artwork.get("dictionary") if isinstance(artwork.get("dictionary"), dict) else artwork
    raw = dct.get("url") or ""
    if not raw:
        return ""
    return (
        raw.replace("{w}", str(size))
        .replace("{h}", str(size))
        .replace("{f}", "jpg")
        .replace("{c}", "bb")
    )


def fetch_apple_music_playlist(playlist_url: str) -> dict:
    parsed = urllib.parse.urlparse(playlist_url.strip())
    if not parsed.hostname or "music.apple.com" not in parsed.hostname or "/playlist/" not in parsed.path:
        raise ValueError("Invalid Apple Music playlist link. Paste a URL like https://music.apple.com/us/playlist/...")

    raw_bytes, _ = fetch_url(playlist_url.strip())
    page_html = raw_bytes.decode("utf-8", errors="replace")

    m = re.search(
        r'<script[^>]+id=["\']serialized-server-data["\'][^>]*>(.*?)</script>',
        page_html,
        re.DOTALL,
    )
    if not m:
        raise RuntimeError("Could not extract playlist data from this Apple Music link.")

    payload = json.loads(html.unescape(m.group(1)))
    data_list = payload.get("data") if isinstance(payload, dict) else None
    if not isinstance(data_list, list) or not data_list:
        raise RuntimeError("Unexpected Apple Music playlist format.")

    sections = (data_list[0].get("data") or {}).get("sections") or []
    title = "Apple Music Playlist"
    subtitle = ""
    tracks = []

    for sec in sections:
        kind = sec.get("itemKind")
        items = sec.get("items") or []
        if kind == "containerDetailHeaderLockup" and items:
            title = items[0].get("title") or title
            subtitle = items[0].get("subtitle") or ""
        elif kind == "trackLockup":
            for idx, item in enumerate(items):
                if not isinstance(item, dict):
                    continue
                t_name = item.get("title") or f"Track {idx + 1}"
                sub_links = item.get("subtitleLinks") or []
                artist = ", ".join(
                    s.get("title", "") for s in sub_links if isinstance(s, dict) and s.get("title")
                ) or (item.get("artistName") or "")
                cover = _format_mzstatic_url(item.get("artwork"))
                tracks.append(
                    {
                        "id": item.get("id") or f"am-track-{idx}",
                        "title": t_name,
                        "artist": artist,
                        "coverUrl": cover,
                        "durationMs": item.get("duration") or 0,
                    }
                )

    if not tracks:
        raise RuntimeError("No tracks found in this Apple Music playlist.")

    return {
        "title": title,
        "subtitle": subtitle,
        "tracks": tracks,
        "playlistId": parsed.path.rstrip("/").split("/")[-1],
    }


def fetch_playlist(playlist_url: str) -> dict:
    trimmed = playlist_url.strip()
    if "music.apple.com" in trimmed:
        return fetch_apple_music_playlist(trimmed)
    return fetch_spotify_playlist(trimmed)


def fetch_spotify_playlist(playlist_url: str) -> dict:
    playlist_id = extract_playlist_id(playlist_url)
    if not playlist_id:
        raise ValueError(
            "Invalid Spotify playlist link. Paste a URL like "
            "https://open.spotify.com/playlist/..."
        )

    embed_url = f"https://open.spotify.com/embed/playlist/{playlist_id}"
    raw_bytes, _ = fetch_url(embed_url)
    page_html = raw_bytes.decode("utf-8", errors="replace")

    next_data = _find_next_data(page_html)
    if next_data:
        parsed = _parse_embed_next_data(next_data)
        if parsed:
            parsed["playlistId"] = playlist_id
            return parsed

    fallback = _parse_embed_fallback_json(page_html)
    if fallback:
        fallback["playlistId"] = playlist_id
        return fallback

    raise RuntimeError(
        "Could not extract tracks from this Spotify playlist. "
        "Make sure the playlist is public and try again."
    )


class AppHandler(BaseHTTPRequestHandler):
    server_version = "MusicTasteServer/1.0"

    def log_message(self, format: str, *args) -> None:
        print(f"[{self.address_string()}] {format % args}")

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _serve_static(self, rel_path: str) -> None:
        if rel_path in ("", "/"):
            rel_path = "/index.html"
        safe_path = (BASE_DIR / rel_path.lstrip("/")).resolve()
        if not str(safe_path).startswith(str(BASE_DIR)) or not safe_path.is_file():
            self.send_error(404, "File not found")
            return

        mime_type, _ = mimetypes.guess_type(str(safe_path))
        if not mime_type:
            mime_type = "application/octet-stream"
        data = safe_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mime_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        query = urllib.parse.parse_qs(parsed.query)

        if parsed.path == "/api/playlist":
            raw_url = (query.get("url") or [""])[0]
            try:
                result = fetch_playlist(raw_url)
                self._send_json(200, result)
            except ValueError as exc:
                self._send_json(400, {"error": str(exc)})
            except urllib.error.HTTPError as exc:
                self._send_json(
                    502,
                    {"error": f"Playlist provider returned HTTP {exc.code}. Check that the playlist is public."},
                )
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return

        if parsed.path == "/api/image-proxy":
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
            return

        self._serve_static(parsed.path)


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), AppHandler)
    print(f"My Music Taste Collage Maker running at http://{HOST}:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
        server.server_close()


if __name__ == "__main__":
    main()
