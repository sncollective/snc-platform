from __future__ import annotations

import hashlib
import hmac
import http.client
import json
import os
import socket
import struct
import tempfile
import threading
import time
import unittest
from pathlib import Path
from unittest import mock

from snc_photo_treatment import bridge


class BridgeTests(unittest.TestCase):
    def setUp(self) -> None:
        self.secret = "bridge-test-secret-that-is-at-least-32-characters"
        self.environment = mock.patch.dict(os.environ, {
            "PHOTO_WORKER_SECRET": self.secret,
            "PHOTO_WORKER_WALL_SECONDS": "120",
            "PHOTO_WORKER_LOCK_TIMEOUT_S": "30",
        }, clear=False)
        self.environment.start()
        self.server = bridge.PhotoBridgeServer(("127.0.0.1", 0))
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.port = self.server.server_address[1]
        bridge._NONCES.clear()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)
        self.environment.stop()

    def _headers(self, method: str, path: str, body: bytes, *, nonce: str | None = None, timestamp: str | None = None) -> dict[str, str]:
        timestamp = timestamp or str(int(time.time()))
        nonce = nonce or os.urandom(16).hex()
        content_hash = hashlib.sha256(body).hexdigest()
        signature = hmac.new(
            self.secret.encode(),
            f"req|v1|{method}|{path}|{timestamp}|{nonce}|{content_hash}".encode(),
            hashlib.sha256,
        ).hexdigest()
        return {
            "Content-Length": str(len(body)),
            "x-photo-worker-timestamp": timestamp,
            "x-photo-worker-nonce": nonce,
            "x-photo-worker-content-sha256": content_hash,
            "x-photo-worker-signature": signature,
        }

    def _request(self, method: str, path: str, body: bytes = b"", headers: dict[str, str] | None = None) -> tuple[int, dict[str, str], bytes]:
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        request_headers = self._headers(method, path, body) if headers is None else headers
        connection.request(method, path, body=body, headers=request_headers)
        response = connection.getresponse()
        payload = response.read()
        result = response.status, dict(response.getheaders()), payload
        connection.close()
        return result

    def _assert_signed(self, status: int, headers: dict[str, str], payload: bytes, request_headers: dict[str, str]) -> None:
        expected = hmac.new(
            self.secret.encode(),
            f"res|v1|{status}|{request_headers['x-photo-worker-timestamp']}|{request_headers['x-photo-worker-nonce']}|{hashlib.sha256(payload).hexdigest()}".encode(),
            hashlib.sha256,
        ).hexdigest()
        self.assertEqual(headers.get("X-Photo-Worker-Response-Signature"), expected)

    def test_health_is_signed_and_reports_bounds(self) -> None:
        headers = self._headers("GET", "/v1/health", b"")
        status, response_headers, payload = self._request("GET", "/v1/health", headers=headers)
        self.assertEqual(status, 200)
        health = json.loads(payload)
        self.assertEqual(health["max_wall_seconds"], 120)
        self.assertEqual(health["lock_timeout_s"], 30)
        self.assertFalse(health["busy"])
        self._assert_signed(status, response_headers, payload, headers)

    def test_expired_timestamp_never_takes_the_worker_slot(self) -> None:
        headers = self._headers(
            "POST", "/v1/jobs", b"unread", timestamp=str(int(time.time()) - bridge.REPLAY_WINDOW_S - 1),
        )
        with mock.patch.object(bridge, "_BRIDGE_SLOT") as slot:
            status, response_headers, _ = self._request("POST", "/v1/jobs", b"unread", headers=headers)
            self.assertEqual(status, 401)
            self.assertEqual(response_headers.get("Connection"), "close")
            slot.acquire.assert_not_called()

    def test_oversized_request_is_refused_before_authentication_or_slot_admission(self) -> None:
        headers = {
            **self._headers("POST", "/v1/jobs", b"x"),
            "Content-Length": str(bridge.MAX_BRIDGE_REQUEST_BYTES + 1),
        }
        with mock.patch.object(bridge, "_BRIDGE_SLOT") as slot:
            status, response_headers, _ = self._request("POST", "/v1/jobs", b"x", headers=headers)
            self.assertEqual(status, 413)
            self.assertEqual(response_headers.get("Connection"), "close")
            slot.acquire.assert_not_called()

    def test_mismatched_content_digest_is_rejected_after_bounded_body_read(self) -> None:
        body = b"digest-mismatch"
        headers = self._headers("POST", "/v1/jobs", body)
        expected_hash = hashlib.sha256(b"different-body").hexdigest()
        headers["x-photo-worker-content-sha256"] = expected_hash
        headers["x-photo-worker-signature"] = hmac.new(
            self.secret.encode(),
            f"req|v1|POST|/v1/jobs|{headers['x-photo-worker-timestamp']}|{headers['x-photo-worker-nonce']}|{expected_hash}".encode(),
            hashlib.sha256,
        ).hexdigest()
        status, response_headers, _ = self._request("POST", "/v1/jobs", body, headers=headers)
        self.assertEqual(status, 401)
        self.assertEqual(response_headers.get("Connection"), "close")
        self.assertFalse(bridge._BRIDGE_SLOT.locked())

    def test_health_nonce_record_race_returns_auth_failure(self) -> None:
        headers = self._headers("GET", "/v1/health", b"")
        self.assertEqual(self._request("GET", "/v1/health", headers=headers)[0], 200)
        with mock.patch.object(bridge, "_nonce_seen", return_value=False):
            status, response_headers, _ = self._request("GET", "/v1/health", headers=headers)
        self.assertEqual(status, 401)
        self.assertEqual(response_headers.get("Connection"), "close")

    def test_bad_and_replayed_auth_never_take_the_worker_slot(self) -> None:
        with mock.patch.object(bridge, "_BRIDGE_SLOT") as slot:
            status, _, _ = self._request("POST", "/v1/jobs", b"not-read", headers={
                **self._headers("POST", "/v1/jobs", b"not-read"),
                "x-photo-worker-signature": "0" * 64,
            })
            self.assertEqual(status, 401)
            slot.acquire.assert_not_called()

        headers = self._headers("GET", "/v1/health", b"")
        self.assertEqual(self._request("GET", "/v1/health", headers=headers)[0], 200)
        self.assertEqual(self._request("GET", "/v1/health", headers=headers)[0], 401)

    def test_busy_is_rejected_before_staging_the_body(self) -> None:
        self.assertTrue(bridge._BRIDGE_SLOT.acquire(blocking=False))
        try:
            with mock.patch("snc_photo_treatment.bridge._stage_multipart") as stage:
                status, response_headers, payload = self._request("POST", "/v1/jobs", b"unread")
                self.assertEqual(status, 409)
                self.assertEqual(response_headers.get("Connection"), "close")
                self.assertEqual(json.loads(payload)["code"], "WORKER_MUTEX_BUSY")
                stage.assert_not_called()
        finally:
            bridge._BRIDGE_SLOT.release()

    def test_unread_busy_body_cannot_desynchronize_a_reused_connection(self) -> None:
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        self.assertTrue(bridge._BRIDGE_SLOT.acquire(blocking=False))
        try:
            body = b"A" * 64
            headers = self._headers("POST", "/v1/jobs", body)
            connection.request("POST", "/v1/jobs", body=body, headers=headers)
            busy = connection.getresponse()
            self.assertEqual(busy.status, 409)
            busy.read()
            self.assertEqual(busy.getheader("Connection"), "close")
        finally:
            bridge._BRIDGE_SLOT.release()
        health_headers = self._headers("GET", "/v1/health", b"")
        connection.request("GET", "/v1/health", headers=health_headers)
        health = connection.getresponse()
        self.assertEqual(health.status, 200)
        self.assertEqual(json.loads(health.read())["status"], "ok")
        connection.close()

    def test_body_read_deadline_returns_408_and_closes_connection(self) -> None:
        headers = self._headers("POST", "/v1/jobs", b"0123456789")
        headers["Content-Type"] = "multipart/form-data; boundary=timeout"
        request = (
            "POST /v1/jobs HTTP/1.1\r\nHost: 127.0.0.1\r\n"
            + "".join(f"{name}: {value}\r\n" for name, value in headers.items())
            + "\r\n"
        ).encode()
        with mock.patch.object(bridge, "BODY_READ_TIMEOUT_S", 0.05):
            with socket.create_connection(("127.0.0.1", self.port), timeout=3) as connection:
                connection.sendall(request)
                response = b""
                while True:
                    chunk = connection.recv(4096)
                    if not chunk:
                        break
                    response += chunk
        self.assertIn(b" 408 ", response.split(b"\r\n", 1)[0])
        self.assertIn(b"Connection: close", response)
        self.assertFalse(bridge._BRIDGE_SLOT.locked())

    def test_multipart_staging_and_framed_bundle(self) -> None:
        boundary = "----photo-test-boundary"
        job = json.dumps({"schema": "snc.photo-job/v1", "job_id": "job-one", "op": "segment", "source_rel_path": "source.png", "mask_override_rel_path": "mask-override.png", "masks_rel_dir": "masks"}).encode()

        def field(name: str, filename: str, content_type: str, payload: bytes) -> bytes:
            return (
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"; filename=\"{filename}\"\r\nContent-Type: {content_type}\r\n\r\n".encode()
                + payload + b"\r\n"
            )

        body = b"".join((
            field("job", "job.json", "application/json", job),
            field("source", "source.png", "application/octet-stream", b"source-bytes"),
            field("mask_override", "mask-override.png", "image/png", b"override-bytes"),
            field("mask:active-mask", "active-mask.png", "image/png", b"mask-bytes"),
            f"--{boundary}--\r\n".encode(),
        ))
        report = {
            "status": "ok", "job_id": "job-one", "op": "segment", "worker_version": "test", "source_sha256": "a" * 64,
            "runtime": {}, "failure": None,
            "artifacts": [{"kind": "active_mask", "rel_path": "artifacts/active-mask.png", "sha256": hashlib.sha256(b"result").hexdigest(), "bytes": 6}],
        }

        staged_directories: list[Path] = []

        def attempt(work_dir: Path, output_dir: Path, **kwargs: object):
            staged_directories.extend((work_dir, output_dir))
            self.assertEqual((work_dir / "job.json").read_bytes(), job)
            self.assertEqual((work_dir / "input" / "source.png").read_bytes(), b"source-bytes")
            self.assertEqual((work_dir / "input" / "mask-override.png").read_bytes(), b"override-bytes")
            self.assertEqual((work_dir / "input" / "masks" / "active-mask.png").read_bytes(), b"mask-bytes")
            artifact = output_dir / "artifacts" / "active-mask.png"
            artifact.parent.mkdir(parents=True)
            artifact.write_bytes(b"result")
            return report, 0

        headers = {
            **self._headers("POST", "/v1/jobs", body),
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        }
        with mock.patch("snc_photo_treatment.bridge.run_attempt", side_effect=attempt):
            status, response_headers, payload = self._request("POST", "/v1/jobs", body, headers)
        self.assertEqual(status, 200)
        self._assert_signed(status, response_headers, payload, headers)
        report_length = struct.unpack(">I", payload[:4])[0]
        self.assertEqual(json.loads(payload[4:4 + report_length]), report)
        offset = 4 + report_length
        self.assertEqual(struct.unpack(">I", payload[offset:offset + 4])[0], 1)
        offset += 4
        path_length = struct.unpack(">I", payload[offset:offset + 4])[0]
        offset += 4
        self.assertEqual(payload[offset:offset + path_length], b"artifacts/active-mask.png")
        offset += path_length
        self.assertEqual(struct.unpack(">Q", payload[offset:offset + 8])[0], 6)
        self.assertEqual(payload[offset + 8:], b"result")
        # The signed response is flushed just before the handler exits its
        # temporary-directory contexts; slot release is the cleanup rendezvous.
        self.assertTrue(bridge._BRIDGE_SLOT.acquire(timeout=3))
        bridge._BRIDGE_SLOT.release()
        self.assertTrue(all(not path.exists() for path in staged_directories))

    def test_duplicate_safe_mask_names_are_refused(self) -> None:
        boundary = "duplicate-mask-boundary"

        def field(name: str, content_type: str, payload: bytes) -> bytes:
            return (
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"; filename=\"{name}.png\"\r\nContent-Type: {content_type}\r\n\r\n".encode()
                + payload + b"\r\n"
            )

        job = json.dumps({"source_rel_path": "source.png", "masks_rel_dir": "masks"}).encode()
        body = b"".join((
            field("job", "application/json", job),
            field("source", "application/octet-stream", b"source"),
            field("mask:duplicate", "image/png", b"first"),
            field("mask:duplicate", "image/png", b"second"),
            f"--{boundary}--\r\n".encode(),
        ))
        with tempfile.TemporaryDirectory() as temporary:
            with self.assertRaisesRegex(ValueError, "duplicate"):
                bridge._stage_multipart(body, f"multipart/form-data; boundary={boundary}", Path(temporary))

    def test_path_traversal_mask_name_is_refused(self) -> None:
        self.assertIsNone(bridge._SAFE_MASK_RE.fullmatch("../escape"))
        self.assertIsNone(bridge._SAFE_MASK_RE.fullmatch("nested/name"))
        self.assertIsNotNone(bridge._SAFE_MASK_RE.fullmatch("active-mask"))
        job = json.dumps({"source_rel_path": "source../../escape.png"}).encode()
        boundary = "path-boundary"
        body = (
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"job\"\r\nContent-Type: application/json\r\n\r\n".encode()
            + job + f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"source\"\r\nContent-Type: application/octet-stream\r\n\r\n".encode()
            + b"source" + f"\r\n--{boundary}--\r\n".encode()
        )
        with tempfile.TemporaryDirectory() as temporary:
            with self.assertRaises(ValueError):
                bridge._stage_multipart(body, f"multipart/form-data; boundary={boundary}", Path(temporary))


if __name__ == "__main__":
    unittest.main()
