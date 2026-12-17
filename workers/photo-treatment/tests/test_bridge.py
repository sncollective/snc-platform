from __future__ import annotations

import hashlib
import hmac
import http.client
import json
import os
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
                status, _, payload = self._request("POST", "/v1/jobs", b"unread")
                self.assertEqual(status, 409)
                self.assertEqual(json.loads(payload)["code"], "WORKER_MUTEX_BUSY")
                stage.assert_not_called()
        finally:
            bridge._BRIDGE_SLOT.release()

    def test_multipart_staging_and_framed_bundle(self) -> None:
        boundary = "----photo-test-boundary"
        job = json.dumps({"schema": "snc.photo-job/v1", "job_id": "job-one", "op": "segment", "source_rel_path": "source.png", "masks_rel_dir": "masks"}).encode()

        def field(name: str, filename: str, content_type: str, payload: bytes) -> bytes:
            return (
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"; filename=\"{filename}\"\r\nContent-Type: {content_type}\r\n\r\n".encode()
                + payload + b"\r\n"
            )

        body = b"".join((
            field("job", "job.json", "application/json", job),
            field("source", "source.png", "application/octet-stream", b"source-bytes"),
            field("mask:active-mask", "active-mask.png", "image/png", b"mask-bytes"),
            f"--{boundary}--\r\n".encode(),
        ))
        report = {
            "status": "ok", "job_id": "job-one", "op": "segment", "worker_version": "test", "source_sha256": "a" * 64,
            "runtime": {}, "failure": None,
            "artifacts": [{"kind": "active_mask", "rel_path": "artifacts/active-mask.png", "sha256": hashlib.sha256(b"result").hexdigest(), "bytes": 6}],
        }

        def attempt(work_dir: Path, output_dir: Path, **kwargs: object):
            self.assertEqual((work_dir / "job.json").read_bytes(), job)
            self.assertEqual((work_dir / "input" / "source.png").read_bytes(), b"source-bytes")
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
