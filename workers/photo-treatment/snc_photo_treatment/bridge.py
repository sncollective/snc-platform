"""Authenticated, single-slot HTTP bridge for the staged photo worker ABI.

The bridge deliberately has no database or object-storage client. It accepts only
HMAC-authenticated requests from the API, stages bounded regular files, invokes
``supervisor.run_attempt``, and returns one signed framed response bundle.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import socket
import struct
import tempfile
import threading
import time
from email.parser import BytesParser
from email.policy import default
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from . import __version__
from .io_safe import MAX_STAGED_JSON_BYTES, read_regular_bounded, resolve_confined_path
from .supervisor import run_attempt

MAX_BRIDGE_REQUEST_BYTES = 64 * 1024 * 1024
MAX_BRIDGE_RESPONSE_BYTES = 64 * 1024 * 1024
MAX_SOURCE_BYTES = 32 * 1024 * 1024
MAX_MASK_BYTES = 16 * 1024 * 1024
MAX_REPORT_BYTES = 256 * 1024
MAX_BRIDGE_ARTIFACTS = 32
BODY_READ_TIMEOUT_S = 30.0
NONCE_TTL_S = 600.0
REPLAY_WINDOW_S = 300
_SHA256_RE = re.compile(r"^[a-f0-9]{64}$")
_NONCE_RE = re.compile(r"^[a-f0-9]{32}$")
_SAFE_MASK_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
_SOURCE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff"}
_BRIDGE_SLOT = threading.Lock()
_NONCE_LOCK = threading.Lock()
_NONCES: dict[str, float] = {}
_EMPTY_SHA256 = hashlib.sha256(b"").hexdigest()


def _configuration() -> tuple[str, float, float]:
    secret = os.environ.get("PHOTO_WORKER_SECRET", "")
    if len(secret) < 32:
        raise ValueError("PHOTO_WORKER_SECRET must contain at least 32 characters")
    wall = float(os.environ.get("PHOTO_WORKER_WALL_SECONDS", "120"))
    lock = float(os.environ.get("PHOTO_WORKER_LOCK_TIMEOUT_S", "30"))
    if not 10 <= wall <= 600 or not 0 <= lock <= 300 or lock >= wall:
        raise ValueError("Photo worker requires 10 <= wall <= 600, 0 <= lock <= 300, and lock < wall")
    return secret, wall, lock


def _signature(secret: str, value: str) -> str:
    return hmac.new(secret.encode("utf-8"), value.encode("utf-8"), hashlib.sha256).hexdigest()


def _prune_nonces(now: float) -> None:
    for nonce, expiry in list(_NONCES.items()):
        if expiry <= now:
            _NONCES.pop(nonce, None)


def _nonce_seen(nonce: str, now: float) -> bool:
    with _NONCE_LOCK:
        _prune_nonces(now)
        return nonce in _NONCES


def _record_nonce(nonce: str, now: float) -> None:
    with _NONCE_LOCK:
        _prune_nonces(now)
        if nonce in _NONCES:
            raise PermissionError("Replayed request nonce")
        _NONCES[nonce] = now + NONCE_TTL_S


def _json_bytes(value: Any) -> bytes:
    return json.dumps(value, separators=(",", ":"), allow_nan=False).encode("utf-8")


def _frame(report: dict[str, Any], output_dir: Path) -> bytes:
    report_bytes = _json_bytes(report)
    artifacts = report.get("artifacts", [])
    if len(report_bytes) > MAX_REPORT_BYTES or len(artifacts) > MAX_BRIDGE_ARTIFACTS:
        raise ValueError("Worker report exceeds bridge bounds")
    chunks = [struct.pack(">I", len(report_bytes)), report_bytes, struct.pack(">I", len(artifacts))]
    total = sum(map(len, chunks))
    for artifact in artifacts:
        relative = artifact["rel_path"]
        path = resolve_confined_path(output_dir, relative)
        payload = read_regular_bounded(path, MAX_BRIDGE_RESPONSE_BYTES)
        if hashlib.sha256(payload).hexdigest() != artifact["sha256"] or len(payload) != artifact["bytes"]:
            raise ValueError("Worker artifact integrity check failed")
        path_bytes = relative.encode("utf-8")
        total += 4 + len(path_bytes) + 8 + len(payload)
        if total > MAX_BRIDGE_RESPONSE_BYTES:
            raise ValueError("Worker response exceeds bridge bounds")
        chunks.extend((struct.pack(">I", len(path_bytes)), path_bytes, struct.pack(">Q", len(payload)), payload))
    return b"".join(chunks)


def _write_staged(path: Path, payload: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    try:
        with os.fdopen(descriptor, "wb") as output:
            output.write(payload)
    except Exception:
        try:
            os.close(descriptor)
        except OSError:
            pass
        raise


def _part_name(part: Any) -> str | None:
    return part.get_param("name", header="content-disposition")


def _stage_multipart(body: bytes, content_type: str, work_dir: Path) -> None:
    if not content_type.lower().startswith("multipart/form-data;") or "boundary=" not in content_type.lower():
        raise ValueError("A bounded multipart request is required")
    message = BytesParser(policy=default).parsebytes(
        f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("ascii") + body
    )
    if not message.is_multipart():
        raise ValueError("Invalid multipart request")
    parts = list(message.iter_parts())
    if len(parts) > 12:
        raise ValueError("Too many multipart parts")
    by_name: dict[str, bytes] = {}
    mask_parts: dict[str, bytes] = {}
    for part in parts:
        name = _part_name(part)
        if not isinstance(name, str) or name in by_name:
            raise ValueError("Invalid or duplicate multipart field")
        expected_types = {
            "job": "application/json",
            "source": "application/octet-stream",
            "mask_override": "image/png",
        }
        expected_type = "image/png" if name.startswith("mask:") else expected_types.get(name)
        if expected_type is None or part.get_content_type().lower() != expected_type:
            raise ValueError("Multipart field content type is invalid")
        payload = part.get_payload(decode=True)
        if not isinstance(payload, bytes):
            raise ValueError("Multipart field is not binary")
        if name.startswith("mask:"):
            safe_name = name[5:]
            if safe_name in mask_parts or not _SAFE_MASK_RE.fullmatch(safe_name) or len(payload) > MAX_MASK_BYTES:
                raise ValueError("Unsafe, duplicate, or oversized mask field")
            mask_parts[safe_name] = payload
        else:
            by_name[name] = payload
    if len(mask_parts) > 8 or set(by_name) - {"job", "source", "mask_override"}:
        raise ValueError("Unsupported multipart fields")
    job_bytes = by_name.get("job")
    source = by_name.get("source")
    if job_bytes is None or source is None or len(job_bytes) > MAX_STAGED_JSON_BYTES or len(source) > MAX_SOURCE_BYTES:
        raise ValueError("Required job or source field is missing or oversized")
    job = json.loads(job_bytes.decode("utf-8"))
    if not isinstance(job, dict):
        raise ValueError("Job must be an object")
    relative = job.get("source_rel_path")
    if (not isinstance(relative, str) or Path(relative).suffix.lower() not in _SOURCE_EXTENSIONS
            or relative != f"source{Path(relative).suffix.lower()}" or "/" in relative or "\\" in relative):
        raise ValueError("Job source path does not match the staged source")
    _write_staged(work_dir / "job.json", job_bytes)
    _write_staged(work_dir / "input" / relative, source)
    override = by_name.get("mask_override")
    if override is not None:
        if len(override) > MAX_MASK_BYTES or job.get("mask_override_rel_path") != "mask-override.png":
            raise ValueError("Mask override does not match the job")
        _write_staged(work_dir / "input" / "mask-override.png", override)
    if mask_parts:
        if job.get("masks_rel_dir") != "masks":
            raise ValueError("Cached masks do not match the job")
        for name, payload in mask_parts.items():
            _write_staged(work_dir / "input" / "masks" / f"{name}.png", payload)


class PhotoBridgeServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address: tuple[str, int]) -> None:
        self.secret, self.wall_seconds, self.lock_timeout_s = _configuration()
        self.strict_native = os.environ.get("PHOTO_STRICT_NATIVE_ENGINES", "0").lower() in ("1", "true", "yes")
        super().__init__(address, PhotoBridgeHandler)


class PhotoBridgeHandler(BaseHTTPRequestHandler):
    server: PhotoBridgeServer
    protocol_version = "HTTP/1.1"

    def log_message(self, format: str, *args: Any) -> None:
        # BaseHTTPRequestHandler's default log includes request targets but no
        # structured secret redaction; keep the daemon silent by default.
        return

    def _signed_response(self, status: int, body: bytes, content_type: str) -> None:
        timestamp = self.headers.get("x-photo-worker-timestamp", "0")
        nonce = self.headers.get("x-photo-worker-nonce", "0" * 32)
        signature = _signature(
            self.server.secret,
            f"res|v1|{status}|{timestamp}|{nonce}|{hashlib.sha256(body).hexdigest()}",
        )
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Photo-Worker-Response-Signature", signature)
        # Error responses can be emitted before the request body is consumed.
        # Closing the HTTP/1.1 connection prevents those bytes from being parsed
        # as the next request on a pooled keep-alive socket.
        if status >= 400:
            self.close_connection = True
            self.send_header("Connection", "close")
        if status == 409:
            self.send_header("Retry-After", "5")
        self.end_headers()
        self.wfile.write(body)

    def _json_response(self, status: int, value: Any) -> None:
        self._signed_response(status, _json_bytes(value), "application/json")

    def _error(self, status: int, code: str) -> None:
        self._json_response(status, {"code": code})

    def _authenticate(self, method: str) -> tuple[str, str, str]:
        timestamp = self.headers.get("x-photo-worker-timestamp", "")
        nonce = self.headers.get("x-photo-worker-nonce", "")
        content_hash = self.headers.get("x-photo-worker-content-sha256", "")
        signature = self.headers.get("x-photo-worker-signature", "")
        try:
            epoch = int(timestamp)
        except ValueError as error:
            raise PermissionError("Invalid timestamp") from error
        now = time.time()
        if abs(now - epoch) > REPLAY_WINDOW_S or not _NONCE_RE.fullmatch(nonce) or not _SHA256_RE.fullmatch(content_hash):
            raise PermissionError("Invalid authentication headers")
        if method == "GET" and content_hash != _EMPTY_SHA256:
            raise PermissionError("GET content digest must be empty")
        expected = _signature(
            self.server.secret,
            f"req|v1|{method}|{self.path}|{timestamp}|{nonce}|{content_hash}",
        )
        if not hmac.compare_digest(signature, expected) or _nonce_seen(nonce, now):
            raise PermissionError("Authentication failed")
        return timestamp, nonce, content_hash

    def do_GET(self) -> None:
        if self.path != "/v1/health":
            self._error(404, "NOT_FOUND")
            return
        try:
            self._authenticate("GET")
        except PermissionError:
            self._error(401, "BRIDGE_AUTH_FAILED")
            return
        try:
            _record_nonce(self.headers["x-photo-worker-nonce"], time.time())
        except PermissionError:
            self._error(401, "BRIDGE_AUTH_FAILED")
            return
        self._json_response(200, {
            "status": "ok",
            "worker_version": __version__,
            "strict_native_engines": self.server.strict_native,
            "busy": _BRIDGE_SLOT.locked(),
            "max_wall_seconds": self.server.wall_seconds,
            "lock_timeout_s": self.server.lock_timeout_s,
        })

    def do_POST(self) -> None:
        if self.path != "/v1/jobs":
            self._error(404, "NOT_FOUND")
            return
        try:
            length = int(self.headers.get("Content-Length", "-1"))
            if length < 0 or length > MAX_BRIDGE_REQUEST_BYTES:
                self._error(413, "IMAGE_TOO_LARGE")
                return
            _, _, expected_hash = self._authenticate("POST")
        except (PermissionError, ValueError):
            self._error(401, "BRIDGE_AUTH_FAILED")
            return
        try:
            _record_nonce(self.headers["x-photo-worker-nonce"], time.time())
            if not _BRIDGE_SLOT.acquire(blocking=False):
                self._error(409, "WORKER_MUTEX_BUSY")
                return
        except PermissionError:
            self._error(401, "BRIDGE_AUTH_FAILED")
            return
        try:
            previous_timeout = self.connection.gettimeout()
            digest = hashlib.sha256()
            remaining = length
            chunks: list[bytes] = []
            deadline = time.monotonic() + BODY_READ_TIMEOUT_S
            while remaining:
                self.connection.settimeout(max(0.001, deadline - time.monotonic()))
                chunk = self.rfile.read(min(1024 * 1024, remaining))
                if not chunk:
                    raise ConnectionError("Truncated request body")
                digest.update(chunk)
                chunks.append(chunk)
                remaining -= len(chunk)
            self.connection.settimeout(previous_timeout)
            if digest.hexdigest() != expected_hash:
                self._error(401, "BRIDGE_AUTH_FAILED")
                return
            with tempfile.TemporaryDirectory(prefix="photo-bridge-work-") as work, tempfile.TemporaryDirectory(prefix="photo-bridge-output-") as output:
                work_dir, output_dir = Path(work), Path(output)
                try:
                    _stage_multipart(b"".join(chunks), self.headers.get("Content-Type", ""), work_dir)
                except (ValueError, UnicodeError, json.JSONDecodeError, OSError):
                    self._error(400, "INPUT_INVALID")
                    return
                report, _ = run_attempt(
                    work_dir,
                    output_dir,
                    wall_seconds=self.server.wall_seconds,
                    lock_timeout_s=self.server.lock_timeout_s,
                )
                try:
                    framed = _frame(report, output_dir)
                except Exception:
                    self._error(502, "WORKER_PROTOCOL_INVALID")
                    return
                self._signed_response(200, framed, "application/octet-stream")
        except socket.timeout:
            self._error(408, "BODY_READ_TIMEOUT")
        except (ConnectionError, OSError):
            self._error(400, "INPUT_INVALID")
        finally:
            _BRIDGE_SLOT.release()


def main() -> None:
    host = os.environ.get("PHOTO_WORKER_BRIDGE_HOST", "0.0.0.0")
    port = int(os.environ.get("PHOTO_WORKER_BRIDGE_PORT", "8787"))
    server = PhotoBridgeServer((host, port))
    try:
        server.serve_forever()
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
