#!/usr/bin/env python3
"""Docker-free tests for the contained renderer's supervisor boundary."""

from __future__ import annotations

import hashlib
import importlib.util
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("template_render_supervisor", ROOT / "src" / "supervisor.py")
assert SPEC is not None and SPEC.loader is not None
supervisor = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(supervisor)

JOB_ID = "job-protocol-test"
RENDER_HASH = hashlib.sha256(b"render input").hexdigest()


def valid_runtime() -> dict[str, object]:
    digest = hashlib.sha256(b"runtime").hexdigest()
    return {
        "imageId": "sha256:" + "a" * 64,
        "wrapperSha256": digest,
        "wasmSha256": digest,
        "lockSha256": digest,
        "bunVersion": "1.3.12",
        "pythonVersion": "3.12.0",
        "jsVersion": "0.7.0",
        "osRelease": "test-kernel",
        "architecture": "test-architecture",
        "fontAssetIds": [],
        "mappedAssetIds": [],
        "fitScope": "wrapper-returned-normal-flow",
    }


def valid_report(*, status: str = "ok", pdf_length: int = 4) -> dict[str, object]:
    return {
        "status": status,
        "jobId": JOB_ID,
        "engineVersion": "typst-test",
        "renderInputSha256": RENDER_HASH,
        "observations": {"layout": {"status": "observed", "reason": "fixture"}},
        "runtime": valid_runtime(),
        "failure": None if status == "ok" else {"reason": "RENDER_FAILED", "message": "compiler rejected the fixture"},
        "pdfByteLength": pdf_length,
    }


def decode_frame(test: unittest.TestCase, frame: bytes) -> tuple[dict[str, object], bytes]:
    test.assertGreaterEqual(len(frame), 4)
    header_length = struct.unpack(">I", frame[:4])[0]
    test.assertGreaterEqual(len(frame), 4 + header_length)
    header = json.loads(frame[4 : 4 + header_length].decode("utf-8"))
    test.assertIsInstance(header, dict)
    return header, frame[4 + header_length :]


class ProtocolFramingTests(unittest.TestCase):
    def test_success_frame_prefixes_header_and_appends_pdf_without_runtime_extras(self) -> None:
        report = valid_report()
        report["runtime"]["unexpected"] = "must not cross the protocol boundary"

        frame, success = supervisor._frame_from_report(report, b"%PDF", JOB_ID)
        header, pdf = decode_frame(self, frame)

        self.assertTrue(success)
        self.assertEqual(struct.unpack(">I", frame[:4])[0], len(frame) - 4 - len(pdf))
        self.assertEqual(pdf, b"%PDF")
        self.assertEqual(header["status"], "ok")
        self.assertEqual(header["jobId"], JOB_ID)
        self.assertEqual(header["pdfByteLength"], 4)
        self.assertIsNone(header["failure"])
        self.assertNotIn("imageId", header["runtime"])
        self.assertNotIn("unexpected", header["runtime"])
        self.assertEqual(header["runtime"]["fitScope"], "wrapper-returned-normal-flow")

    def test_worker_failure_is_captured_as_a_typed_frame_without_a_partial_pdf(self) -> None:
        report = valid_report(status="failure", pdf_length=0)

        frame, success = supervisor._frame_from_report(report, b"", JOB_ID)
        header, pdf = decode_frame(self, frame)

        self.assertFalse(success)
        self.assertEqual(pdf, b"")
        self.assertEqual(header["status"], "failure")
        self.assertEqual(header["failure"], {"reason": "RENDER_FAILED", "message": "compiler rejected the fixture"})
        self.assertEqual(header["renderInputSha256"], RENDER_HASH)

    def test_invalid_reports_become_generic_failures_and_discard_output(self) -> None:
        mismatched_job = valid_report()
        mismatched_job["jobId"] = "another-job"
        success_with_failure = valid_report()
        success_with_failure["failure"] = {"reason": "RENDER_FAILED", "message": "contradiction"}
        failure_with_pdf = valid_report(status="failure", pdf_length=4)
        inconsistent_length = valid_report(pdf_length=3)
        excessive_length = valid_report(pdf_length=supervisor.MAX_PDF + 1)

        for label, report in (
            ("not an object", []),
            ("wrong job", mismatched_job),
            ("success with failure", success_with_failure),
            ("failure with PDF", failure_with_pdf),
            ("inconsistent PDF length", inconsistent_length),
            ("PDF length above limit", excessive_length),
        ):
            with self.subTest(label=label):
                frame, success = supervisor._frame_from_report(report, b"%PDF", JOB_ID)
                header, pdf = decode_frame(self, frame)
                self.assertFalse(success)
                self.assertEqual(header["status"], "failure")
                self.assertEqual(header["jobId"], JOB_ID)
                self.assertEqual(header["failure"]["reason"], "RENDER_FAILED")
                self.assertEqual(header["pdfByteLength"], 0)
                self.assertEqual(pdf, b"")

    def test_oversized_report_header_is_replaced_by_a_bounded_failure(self) -> None:
        report = valid_report()
        report["observations"] = {"layout": "x" * 8192}

        with patch.object(supervisor, "MAX_HEADER", 4096):
            frame, success = supervisor._frame_from_report(report, b"%PDF", JOB_ID)
            header, pdf = decode_frame(self, frame)
            header_length = struct.unpack(">I", frame[:4])[0]
            self.assertLessEqual(header_length, supervisor.MAX_HEADER)

        self.assertFalse(success)
        self.assertEqual(header["failure"]["reason"], "RENDER_FAILED")
        self.assertEqual(header["failure"]["message"], "Worker report exceeds the protocol bound")
        self.assertEqual(pdf, b"")

    def test_fallback_failure_sanitizes_and_bounds_diagnostics(self) -> None:
        frame = supervisor._frame(JOB_ID, "INPUT_INVALID", "bad\x00input\n" + "x" * 8192, RENDER_HASH)
        header, pdf = decode_frame(self, frame)

        self.assertEqual(header["failure"]["reason"], "INPUT_INVALID")
        self.assertEqual(header["failure"]["message"], "bad input " + "x" * (4096 - len("bad input ")))
        self.assertEqual(len(header["failure"]["message"]), 4096)
        self.assertEqual(header["renderInputSha256"], RENDER_HASH)
        self.assertEqual(header["pdfByteLength"], 0)
        self.assertEqual(pdf, b"")
        self.assertTrue(all(value["status"] in {"not-observed", "not-applicable"} for value in header["observations"].values()))


class BoundedOutputTests(unittest.TestCase):
    def test_regular_file_reads_allow_the_exact_limit_and_reject_one_more_byte(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "output.bin"
            deadline = time.monotonic() + 5
            path.write_bytes(b"1234")
            self.assertEqual(supervisor._read_regular_bounded(str(path), 4, deadline), b"1234")

            path.write_bytes(b"12345")
            with self.assertRaisesRegex(OverflowError, "exceeded bound"):
                supervisor._read_regular_bounded(str(path), 4, deadline)

    def test_output_must_be_a_regular_non_symlink_file(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            target = root / "target"
            target.write_bytes(b"pdf")
            link = root / "link"
            link.symlink_to(target)
            deadline = time.monotonic() + 5

            with self.assertRaises(OSError):
                supervisor._read_regular_bounded(str(link), 16, deadline)
            with self.assertRaisesRegex(OSError, "not a regular file"):
                supervisor._read_regular_bounded(str(root), 16, deadline)

    def test_output_transfer_honors_an_expired_deadline(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "output.bin"
            path.write_bytes(b"data")
            with self.assertRaisesRegex(TimeoutError, "wall deadline"):
                supervisor._read_regular_bounded(str(path), 16, time.monotonic() - 1)


class ResourceLimitTests(unittest.TestCase):
    def test_cgroup_oom_and_pid_events_map_to_limit_exceeded(self) -> None:
        cases = (
            ({"memory.events:oom": 2}, {"memory.events:oom": 3}),
            ({"memory.events:oom_kill": 2}, {"memory.events:oom_kill": 3}),
            ({"pids.events:max": 4}, {"pids.events:max": 5}),
        )
        for before, after in cases:
            with self.subTest(before=before), patch.object(supervisor, "_cgroup_event_counts", return_value=after):
                self.assertEqual(supervisor._limit_reason(before), "LIMIT_EXCEEDED")

    def test_unchanged_cgroup_events_do_not_invent_a_limit_failure(self) -> None:
        before = {"memory.events:oom": 2, "pids.events:max": 4}
        with patch.object(supervisor, "_cgroup_event_counts", return_value=before):
            self.assertIsNone(supervisor._limit_reason(before))

    def test_compiler_spawn_failure_is_captured_without_starting_cleanup(self) -> None:
        with (
            patch.object(supervisor, "_cgroup_event_counts", return_value={}),
            patch.object(supervisor.subprocess, "Popen", side_effect=OSError("missing runtime")),
            patch.object(supervisor, "_terminate_tree") as terminate,
        ):
            result = supervisor._run_compiler(time.monotonic() + 5)

        self.assertEqual(result, (None, False, b"", False, "RENDER_FAILED"))
        terminate.assert_not_called()

    def test_stdout_and_stderr_floods_are_terminal_and_bounded(self) -> None:
        real_popen = subprocess.Popen
        for stream in ("stdout", "stderr"):
            with self.subTest(stream=stream):
                fd = 1 if stream == "stdout" else 2
                script = f"import os; os.write({fd}, b'x' * 128)"
                children: list[subprocess.Popen[bytes]] = []

                def launch_fixture(_args: object, **kwargs: object) -> subprocess.Popen[bytes]:
                    child = real_popen([sys.executable, "-c", script], **kwargs)
                    children.append(child)
                    return child

                with (
                    patch.object(supervisor, "MAX_STDOUT", 32),
                    patch.object(supervisor, "MAX_STDERR", 32),
                    patch.object(supervisor, "_cgroup_event_counts", return_value={}),
                    patch.object(supervisor.subprocess, "Popen", side_effect=launch_fixture),
                    patch.object(supervisor, "_terminate_tree") as terminate,
                ):
                    _code, flooded, _stderr, timed_out, reason = supervisor._run_compiler(time.monotonic() + 5)

                for child in children:
                    if child.stdout is not None:
                        child.stdout.close()
                    if child.stderr is not None:
                        child.stderr.close()
                self.assertTrue(flooded)
                self.assertFalse(timed_out)
                self.assertEqual(reason, "RENDER_FAILED")
                terminate.assert_called_once()


class WorkerResultFailureTests(unittest.TestCase):
    def setUp(self) -> None:
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        root = Path(self.directory.name)
        self.report_path = root / "report.json"
        self.pdf_path = root / "result.pdf"
        paths = patch.multiple(
            supervisor,
            REPORT_PATH=str(self.report_path),
            PDF_PATH=str(self.pdf_path),
            MAX_PDF=8,
        )
        paths.start()
        self.addCleanup(paths.stop)
        terminate = patch.object(supervisor, "_terminate_tree")
        terminate.start()
        self.addCleanup(terminate.stop)

    def write_result(self, report: dict[str, object], pdf: bytes) -> None:
        self.report_path.write_text(json.dumps(report), encoding="utf-8")
        self.pdf_path.write_bytes(pdf)

    def read_result(self, **overrides: object) -> tuple[bytes, bool]:
        arguments = {
            "job_id": JOB_ID,
            "code": 0,
            "flooded": False,
            "timed_out": False,
            "terminal_reason": None,
            "deadline": time.monotonic() + 5,
        }
        arguments.update(overrides)
        return supervisor._read_worker_result(**arguments)

    def test_terminal_failures_short_circuit_before_artifacts_are_opened(self) -> None:
        cases = (
            ({"timed_out": True}, "RENDER_TIMEOUT"),
            ({"terminal_reason": "LIMIT_EXCEEDED"}, "LIMIT_EXCEEDED"),
            ({"flooded": True}, "RENDER_FAILED"),
        )
        for overrides, reason in cases:
            with self.subTest(reason=reason), patch.object(supervisor, "_read_regular_bounded") as read_output:
                frame, success = self.read_result(**overrides)
                header, pdf = decode_frame(self, frame)
                self.assertFalse(success)
                self.assertEqual(header["failure"]["reason"], reason)
                self.assertEqual(pdf, b"")
                read_output.assert_not_called()

    def test_pdf_over_the_transfer_limit_is_limit_exceeded(self) -> None:
        self.write_result(valid_report(pdf_length=9), b"123456789")

        frame, success = self.read_result()
        header, pdf = decode_frame(self, frame)

        self.assertFalse(success)
        self.assertEqual(header["failure"]["reason"], "LIMIT_EXCEEDED")
        self.assertEqual(header["pdfByteLength"], 0)
        self.assertEqual(pdf, b"")

    def test_nonzero_compiler_exit_cannot_emit_a_successful_pdf(self) -> None:
        self.write_result(valid_report(), b"%PDF")

        frame, success = self.read_result(code=1)
        header, pdf = decode_frame(self, frame)

        self.assertFalse(success)
        self.assertEqual(header["failure"]["reason"], "RENDER_FAILED")
        self.assertEqual(header["failure"]["message"], "Contained Typst worker exited unexpectedly after success")
        self.assertEqual(pdf, b"")

    def test_missing_or_malformed_report_is_captured_as_render_failed(self) -> None:
        for malformed in (False, True):
            with self.subTest(malformed=malformed):
                self.report_path.unlink(missing_ok=True)
                self.pdf_path.unlink(missing_ok=True)
                if malformed:
                    self.report_path.write_bytes(b"{not-json")

                frame, success = self.read_result()
                header, pdf = decode_frame(self, frame)
                self.assertFalse(success)
                self.assertEqual(header["failure"]["reason"], "RENDER_FAILED")
                self.assertEqual(header["pdfByteLength"], 0)
                self.assertEqual(pdf, b"")

    def test_finalization_deadline_is_render_timeout(self) -> None:
        with patch.object(supervisor, "_read_regular_bounded", side_effect=TimeoutError("late")):
            frame, success = self.read_result()
        header, pdf = decode_frame(self, frame)

        self.assertFalse(success)
        self.assertEqual(header["failure"]["reason"], "RENDER_TIMEOUT")
        self.assertEqual(pdf, b"")


class EntrypointFailureTests(unittest.TestCase):
    def test_invalid_input_emits_one_sanitized_failure_frame(self) -> None:
        write_frame = Mock()
        with (
            patch.dict(os.environ, {"SNC_TRUSTED_PROBE": "0", "SNC_TRUSTED_PDF_PROBE": "0"}),
            patch.object(supervisor.signal, "signal"),
            patch.object(supervisor, "_read_request", side_effect=RuntimeError("bad\x00request\nmetadata")),
            patch.object(supervisor, "_write_frame_bounded", write_frame),
        ):
            result = supervisor.main()

        self.assertEqual(result, 1)
        write_frame.assert_called_once()
        frame = write_frame.call_args.args[0]
        header, pdf = decode_frame(self, frame)
        self.assertEqual(header["jobId"], "runtime-failure")
        self.assertEqual(header["failure"], {"reason": "INPUT_INVALID", "message": "bad request metadata"})
        self.assertEqual(header["pdfByteLength"], 0)
        self.assertEqual(pdf, b"")


if __name__ == "__main__":
    unittest.main(verbosity=2)
