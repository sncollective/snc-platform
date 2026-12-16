from __future__ import annotations

import fcntl
import json
import os
import socket
import subprocess
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from unittest import mock

import numpy as np
from PIL import Image

from snc_photo_treatment.errors import WorkerBusyError
from snc_photo_treatment.segment import FakeMaskProvider
from snc_photo_treatment.supervisor import decode_frame, encode_frame, run_attempt
from snc_photo_treatment.worker import Worker

from support import make_palette, make_recipe, synthetic_photo


class WorkerTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.work = self.root / "work"
        self.input = self.work / "input"
        self.input.mkdir(parents=True)
        self.output = self.root / "output"
        self.output.mkdir()
        self.rgb, self.mask = synthetic_photo(3)
        Image.fromarray(self.rgb).save(self.input / "source.png")
        self.lock = self.root / "shared" / "worker.lock"
        self.segment_job = {
            "schema": "snc.photo-job/v1", "job_id": "segment-one", "op": "segment", "source_rel_path": "source.png",
            "palette": make_palette(), "cut_profile": "stage", "model_profile": "fast-union",
            "segmentation_provider": "rembg", "max_px": 256,
        }
        self.treat_job = {
            "schema": "snc.photo-job/v1", "job_id": "treat-one", "op": "treat", "source_rel_path": "source.png",
            "strict_native_engines": False, "recipe": make_recipe(),
        }

    def tearDown(self) -> None:
        self.temporary.cleanup()

    def test_segment_and_treat_abi_round_trip(self) -> None:
        worker = Worker(mask_provider=FakeMaskProvider(), lock_path=self.lock)
        segment = worker.execute_job(self.segment_job, self.work, self.output)
        self.assertEqual(segment["status"], "ok")
        kinds = {artifact["kind"] for artifact in segment["artifacts"]}
        self.assertIn("active_mask", kinds)
        self.assertIn("raw_mask", kinds)
        self.assertIn("telemetry", kinds)
        for artifact in segment["artifacts"]:
            self.assertEqual(len(artifact["sha256"]), 64)
            self.assertTrue((self.output / artifact["rel_path"]).is_file())
        masks = self.input / "masks"
        masks.mkdir()
        (masks / "active-mask.png").write_bytes((self.output / "artifacts" / "active-mask.png").read_bytes())
        self.treat_job["masks_rel_dir"] = "masks"
        treat = worker.execute_job(self.treat_job, self.work, self.output)
        self.assertEqual(treat["status"], "ok")
        self.assertEqual(treat["runtime"]["resolved_mask_source"], "mask-override")
        self.assertEqual(treat["runtime"]["resolved_medium_engine"], "numpy")
        self.assertTrue(any(artifact["kind"] == "manifest" for artifact in treat["artifacts"]))

    def test_treat_reuses_raw_cached_model_masks_without_onnx(self) -> None:
        masks = self.input / "masks"
        masks.mkdir()
        for name in ("u2net", "u2net_human_seg", "u2netp"):
            Image.fromarray(self.mask).save(masks / f"{name}.png")
        self.treat_job["masks_rel_dir"] = "masks"
        provider = FakeMaskProvider()
        report = Worker(mask_provider=provider, lock_path=self.lock).execute_job(self.treat_job, self.work, self.output)
        self.assertEqual(report["status"], "ok")
        self.assertEqual(report["runtime"]["resolved_mask_source"], "fast-union")
        self.assertEqual(provider.calls, [])

    def test_treat_propagates_auto_resolved_pet_profile_to_manifest(self) -> None:
        soft_human = np.where(self.mask > 0, 100, 0).astype(np.uint8)
        self.treat_job["recipe"] = make_recipe(cut_profile="auto")
        provider = FakeMaskProvider(masks={"u2net_human_seg": soft_human})
        report = Worker(mask_provider=provider, lock_path=self.lock).execute_job(self.treat_job, self.work, self.output)
        self.assertEqual(report["status"], "ok")
        self.assertEqual(report["runtime"]["resolved_cut_profile"], "pet")
        manifest_path = next(self.output / artifact["rel_path"] for artifact in report["artifacts"] if artifact["kind"] == "manifest")
        self.assertEqual(json.loads(manifest_path.read_text())["cut_profile"], "pet")

    def test_frame_treat_bypasses_cached_active_mask(self) -> None:
        masks = self.input / "masks"
        masks.mkdir()
        Image.fromarray(self.mask).save(masks / "active-mask.png")
        self.treat_job["masks_rel_dir"] = "masks"
        self.treat_job["recipe"] = make_recipe(cut_profile="frame")
        provider = FakeMaskProvider()
        report = Worker(mask_provider=provider, lock_path=self.lock).execute_job(self.treat_job, self.work, self.output)
        self.assertEqual(report["status"], "ok")
        self.assertEqual(report["runtime"]["resolved_cut_profile"], "frame")
        self.assertEqual(report["runtime"]["resolved_mask_source"], "frame")
        self.assertEqual(provider.calls, [])
        manifest_path = next(self.output / artifact["rel_path"] for artifact in report["artifacts"] if artifact["kind"] == "manifest")
        self.assertEqual(json.loads(manifest_path.read_text())["cut_profile"], "frame")

    def test_treat_skip_filter_is_applied_before_ml_or_rendering(self) -> None:
        self.treat_job["skip_mediums"] = ["brand-photo"]
        provider = FakeMaskProvider()
        report = Worker(mask_provider=provider, lock_path=self.lock).execute_job(self.treat_job, self.work, self.output)
        self.assertEqual(report["status"], "ok")
        self.assertEqual(report["artifacts"], [])
        self.assertEqual(provider.calls, [])

    def test_fail_fast_mutex_uses_rendezvous_not_timing(self) -> None:
        entered = threading.Event()
        release = threading.Event()
        class BlockingProvider(FakeMaskProvider):
            def generate_masks(self, image_rgb, *, model_names, multiscale_human=False):
                entered.set()
                self.assert_release(release)
                return super().generate_masks(image_rgb, model_names=model_names, multiscale_human=multiscale_human)
            @staticmethod
            def assert_release(release):
                if not release.wait(timeout=5):
                    raise RuntimeError("Test rendezvous was not released")
        worker = Worker(mask_provider=BlockingProvider(), lock_path=self.lock)
        first_result = []
        first = threading.Thread(target=lambda: first_result.append(worker.execute_job(self.segment_job, self.work, self.output)))
        first.start()
        self.assertTrue(entered.wait(timeout=5))
        with self.assertRaises(WorkerBusyError):
            Worker(mask_provider=FakeMaskProvider(), lock_path=self.lock).execute_job(self.treat_job, self.work, self.root / "second")
        release.set()
        first.join(timeout=5)
        self.assertFalse(first.is_alive())
        self.assertEqual(first_result[0]["status"], "ok")

    def test_host_shared_flock_blocks_another_worker_instance(self) -> None:
        self.lock.parent.mkdir(parents=True, exist_ok=True)
        descriptor = os.open(self.lock, os.O_RDWR | os.O_CREAT, 0o600)
        try:
            fcntl.flock(descriptor, fcntl.LOCK_EX)
            with self.assertRaises(WorkerBusyError):
                Worker(mask_provider=FakeMaskProvider(), lock_path=self.lock).execute_job(self.segment_job, self.work, self.output)
        finally:
            fcntl.flock(descriptor, fcntl.LOCK_UN)
            os.close(descriptor)


class SupervisorTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.work = self.root / "work"
        self.work.mkdir()
        self.output = self.root / "output"
        self.output.mkdir()
        (self.work / "job.json").write_text(json.dumps({"schema": "snc.photo-job/v1", "job_id": "job", "op": "segment", "source_rel_path": "source.png"}))

    def tearDown(self) -> None:
        self.temporary.cleanup()

    def report(self, status="ok"):
        return {
            "status": status, "job_id": "job", "op": "segment", "worker_version": "0.1.0", "source_sha256": "ab" * 32,
            "runtime": {
                "python_version": "3.12.0", "resolved_cut_profile": "stage", "resolved_mask_source": "fast-union",
                "resolved_medium_engine": None, "vmhwm_mib": 1.0, "duration_ms": 1,
            },
            "artifacts": [], "failure": None if status == "ok" else {"code": "MASK_MISSING", "message": "missing", "details": {}},
        }

    def command(self, body):
        return [sys.executable, "-c", body]

    def test_frame_round_trip_and_successful_attempt(self) -> None:
        encoded = encode_frame(self.report())
        self.assertEqual(decode_frame(encoded), self.report())
        body = f"import json,pathlib;pathlib.Path({str(self.output / 'report.json')!r}).write_text(json.dumps({self.report()!r}))"
        report, status = run_attempt(self.work, self.output, command=self.command(body), wall_seconds=5)
        self.assertEqual(status, 0)
        self.assertEqual(report["status"], "ok")

    def test_wall_timeout_kills_attempt_and_its_grandchildren(self) -> None:
        socket_path = self.root / "grandchild.sock"
        server = socket.socket(socket.AF_UNIX)
        server.bind(str(socket_path))
        server.listen(1)
        server.settimeout(5)
        grandchild = (
            "import socket,sys;"
            f"s=socket.socket(socket.AF_UNIX);s.connect({str(socket_path)!r});s.sendall(b'R');"
            "sys.stdin.read();s.sendall(b'E');s.close()"
        )
        body = (
            "import signal,subprocess,sys;"
            f"child=subprocess.Popen([sys.executable,'-c',{grandchild!r}],stdin=subprocess.PIPE);"
            "signal.pause()"
        )
        ready = threading.Event()
        real_wait = subprocess.Popen.wait
        wait_calls = 0
        def controlled_wait(process, timeout=None):
            nonlocal wait_calls
            wait_calls += 1
            if wait_calls == 1:
                if not ready.wait(timeout=5):
                    raise RuntimeError("Grandchild rendezvous was not reached")
                raise subprocess.TimeoutExpired(process.args, timeout)
            return real_wait(process, timeout=timeout)
        attempts = []
        with mock.patch.object(subprocess.Popen, "wait", new=controlled_wait):
            attempt = threading.Thread(target=lambda: attempts.append(run_attempt(
                self.work, self.output, command=self.command(body), wall_seconds=5,
            )))
            attempt.start()
            connection, _ = server.accept()
            connection.settimeout(5)
            self.assertEqual(connection.recv(1), b"R")
            ready.set()
            attempt.join(timeout=5)
            self.assertFalse(attempt.is_alive())
            self.assertEqual(connection.recv(1), b"", "timeout left a grandchild running outside the killed process group")
            connection.close()
            server.close()
        report, status = attempts[0]
        self.assertEqual(status, 1)
        self.assertEqual(report["failure"]["code"], "WORKER_TIMEOUT")

    def test_schema_failure_preserves_job_identity_through_supervisor(self) -> None:
        job = json.loads((self.work / "job.json").read_text())
        job["unexpected"] = True
        (self.work / "job.json").write_text(json.dumps(job))
        report, status = run_attempt(self.work, self.output, wall_seconds=5)
        self.assertEqual(status, 1)
        self.assertEqual(report["job_id"], "job")
        self.assertEqual(report["op"], "segment")
        self.assertEqual(report["failure"]["code"], "SCHEMA_VALIDATION_FAILED")

    def test_busy_worker_preserves_job_identity_through_supervisor(self) -> None:
        lock = self.root / "worker.lock"
        descriptor = os.open(lock, os.O_RDWR | os.O_CREAT, 0o600)
        try:
            fcntl.flock(descriptor, fcntl.LOCK_EX)
            original = os.environ.get("PHOTO_WORKER_LOCK_PATH")
            os.environ["PHOTO_WORKER_LOCK_PATH"] = str(lock)
            try:
                report, status = run_attempt(self.work, self.output, wall_seconds=5)
            finally:
                if original is None:
                    os.environ.pop("PHOTO_WORKER_LOCK_PATH", None)
                else:
                    os.environ["PHOTO_WORKER_LOCK_PATH"] = original
        finally:
            fcntl.flock(descriptor, fcntl.LOCK_UN)
            os.close(descriptor)
        self.assertEqual(status, 1)
        self.assertEqual(report["job_id"], "job")
        self.assertEqual(report["op"], "segment")
        self.assertEqual(report["failure"]["code"], "WORKER_MUTEX_BUSY")

    def test_bounded_stderr_and_invalid_artifact_fail_closed(self) -> None:
        body = f"import json,pathlib,sys;sys.stderr.write('x'*70000);pathlib.Path({str(self.output / 'report.json')!r}).write_text(json.dumps({self.report()!r}))"
        report, _ = run_attempt(self.work, self.output, command=self.command(body), wall_seconds=5)
        self.assertEqual(report["failure"]["code"], "WORKER_FAILED")
        bad = self.report()
        bad["artifacts"] = [{"kind": "active_mask", "rel_path": "../escape", "sha256": "ab" * 32, "bytes": 1}]
        body = f"import json,pathlib;pathlib.Path({str(self.output / 'report.json')!r}).write_text(json.dumps({bad!r}))"
        report, _ = run_attempt(self.work, self.output, command=self.command(body), wall_seconds=5)
        self.assertEqual(report["failure"]["code"], "WORKER_PROTOCOL_INVALID")


if __name__ == "__main__":
    unittest.main()
