#!/usr/bin/env python3
"""PID 1 for one contained Typst template attempt.

The controller owns this command and the supervisor owns the deadline. The Bun
compiler is always a child, diagnostics are bounded, descendants are reaped,
and the only protocol emitted to the controller is one length-prefixed frame.
"""
from __future__ import annotations

import errno
import hashlib
import json
import os
import select
import signal
import stat
import struct
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

WALL_SECONDS = 30.0
MAX_HEADER = 256 * 1024
MAX_PDF = 16 * 1024 * 1024
MAX_STDERR = 64 * 1024
MAX_STDOUT = 64 * 1024
MAX_JSON = 2 * 1024 * 1024  # staged inventory (the wire report header remains 256 KiB)
COMPILER_PATH = "/opt/template-render/src/typst-worker.ts"
PROBE_PATH = "/opt/template-render/src/probe-worker.py"
PDF_PROBE_PATH = "/opt/template-render/src/pdf-inspection-probe.ts"
PYTHON_PATH = "/usr/local/bin/python3"
BUN_PATH = "/opt/bun/bun"
REPORT_PATH = "/output/report.json"
PDF_PATH = "/output/result.pdf"

TERMINATING = False


def _bounded(value: str, limit: int = 4096) -> str:
    return " ".join(value.replace("\x00", " ").split())[:limit]


def _failure_observations() -> dict[str, dict[str, str]]:
    return {
        "layout": {"status": "not-observed", "reason": "Typst wrapper layout was not observed"},
        "fit": {"status": "not-observed", "reason": "Typst wrapper fit was not observed"},
        "decisions": {"status": "not-observed", "reason": "Typst adapter decisions were not observed"},
        "images": {"status": "not-observed", "reason": "Typst image placement is not observed by this runtime"},
        "resourceFailures": {"status": "not-observed", "reason": "Typst resource diagnostics were not observed"},
        "pdf": {"status": "not-applicable", "reason": "PDF inspection belongs to the protected render-proof checkpoint"},
        "glyphFonts": {"status": "not-observed", "reason": "Glyph-font selection is not observed by this runtime"},
        "resourceBytes": {"status": "not-observed", "reason": "Resource byte accounting is not observed by this runtime"},
    }


def _fallback_runtime() -> dict[str, object]:
    digest = hashlib.sha256(b"").hexdigest()
    return {
        "wrapperSha256": digest,
        "wasmSha256": digest,
        "lockSha256": digest,
        "bunVersion": "1.3.12",
        "pythonVersion": sys.version.split()[0],
        "jsVersion": "0.7.0",
        "osRelease": os.uname().release,
        "architecture": os.uname().machine,
        "fontAssetIds": [],
        "mappedAssetIds": [],
        "fitScope": "wrapper-returned-normal-flow",
    }


def _frame(job_id: str, reason: str, message: str, render_input_sha256: str | None = None) -> bytes:
    header = {
        "status": "failure",
        "jobId": job_id,
        "engineVersion": "unknown",
        "renderInputSha256": render_input_sha256 or hashlib.sha256(b"").hexdigest(),
        "observations": _failure_observations(),
        "runtime": _fallback_runtime(),
        "failure": {"reason": reason, "message": _bounded(message)},
        "pdfByteLength": 0,
    }
    payload = json.dumps(header, separators=(",", ":")).encode("utf-8")
    if len(payload) > MAX_HEADER:
        raise RuntimeError("worker frame header exceeds bound")
    return struct.pack(">I", len(payload)) + payload


def _frame_from_report(report: object, pdf: bytes, expected_job_id: str) -> tuple[bytes, bool]:
    if not isinstance(report, dict):
        return _frame(expected_job_id, "RENDER_FAILED", "Worker report is invalid"), False
    status = report.get("status")
    job_id = report.get("jobId")
    engine_version = report.get("engineVersion")
    render_hash = report.get("renderInputSha256")
    observations = report.get("observations")
    runtime = report.get("runtime")
    failure = report.get("failure")
    pdf_length = report.get("pdfByteLength")
    if (
        status not in ("ok", "failure") or job_id != expected_job_id or
        not isinstance(engine_version, str) or not isinstance(render_hash, str) or
        not isinstance(observations, dict) or not isinstance(runtime, dict) or
        not isinstance(pdf_length, int) or pdf_length < 0 or pdf_length > MAX_PDF
    ):
        return _frame(expected_job_id, "RENDER_FAILED", "Worker report failed protocol validation"), False
    if status == "ok" and failure is not None:
        return _frame(expected_job_id, "RENDER_FAILED", "Worker success report contained a failure"), False
    if status == "failure" and (not isinstance(failure, dict) or not isinstance(failure.get("reason"), str) or not isinstance(failure.get("message"), str) or pdf_length != 0):
        return _frame(expected_job_id, "RENDER_FAILED", "Worker failure report contained invalid output"), False
    if pdf_length != len(pdf):
        return _frame(expected_job_id, "RENDER_FAILED", "Worker PDF length is inconsistent"), False
    allowed_runtime = (
        "wrapperSha256", "wasmSha256", "lockSha256", "bunVersion", "pythonVersion",
        "jsVersion", "osRelease", "architecture", "fontAssetIds", "mappedAssetIds", "fitScope",
    )
    frame_runtime = {key: runtime[key] for key in allowed_runtime if key in runtime}
    header = {
        "status": status,
        "jobId": job_id,
        "engineVersion": engine_version,
        "renderInputSha256": render_hash,
        "observations": observations,
        "runtime": frame_runtime,
        "failure": failure,
        "pdfByteLength": pdf_length,
    }
    payload = json.dumps(header, separators=(",", ":")).encode("utf-8")
    if len(payload) > MAX_HEADER:
        return _frame(expected_job_id, "RENDER_FAILED", "Worker report exceeds the protocol bound"), False
    return struct.pack(">I", len(payload)) + payload + pdf, status == "ok"


def _same_uid_descendants() -> list[int]:
    my_pid = os.getpid()
    parents: dict[int, int] = {}
    same_uid: set[int] = set()
    try:
        proc_entries = os.listdir("/proc")
    except OSError:
        return []
    for entry in proc_entries:
        if not entry.isdigit() or int(entry) == my_pid:
            continue
        pid = int(entry)
        try:
            status = Path("/proc", entry, "status").read_text(encoding="utf-8", errors="replace")
            uid_line = next((line for line in status.splitlines() if line.startswith("Uid:")), "")
            uid = int(uid_line.split()[1])
            stat_line = Path("/proc", entry, "stat").read_text(encoding="ascii", errors="replace")
            close = stat_line.rfind(")")
            fields = stat_line[close + 2 :].split()
            parent = int(fields[1]) if len(fields) > 1 else -1
            parents[pid] = parent
            if uid == os.getuid():
                same_uid.add(pid)
        except (OSError, ValueError, IndexError):
            continue
    found: list[int] = []
    for pid in same_uid:
        current = pid
        seen: set[int] = set()
        while current not in seen and current in parents:
            seen.add(current)
            current = parents[current]
            if current == my_pid:
                found.append(pid)
                break
    return found


def _terminate_tree() -> None:
    global TERMINATING
    if TERMINATING:
        return
    TERMINATING = True
    descendants = _same_uid_descendants()
    for pid in descendants:
        try:
            os.kill(pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
    deadline = time.monotonic() + 0.75
    while time.monotonic() < deadline:
        for pid in descendants:
            try:
                os.waitpid(pid, os.WNOHANG)
            except ChildProcessError:
                pass
        if not any(Path("/proc", str(pid)).exists() for pid in descendants):
            break
        time.sleep(0.01)
    for pid in descendants:
        try:
            os.kill(pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    for pid in descendants:
        try:
            os.waitpid(pid, 0)
        except ChildProcessError:
            pass


def _on_term(_signum: int, _frame_obj: Any) -> None:
    _terminate_tree()
    os._exit(143)


def _read_request() -> tuple[str, dict[str, Any]]:
    request_path = Path("/input/inventory.json")
    if not request_path.is_file() or request_path.is_symlink():
        raise RuntimeError("staged request is missing")
    raw = request_path.read_bytes()
    if len(raw) > MAX_JSON:
        raise RuntimeError("staged request exceeds the JSON capture bound")
    parsed = json.loads(raw.decode("utf-8"))
    if not isinstance(parsed, dict) or not isinstance(parsed.get("input"), dict):
        raise RuntimeError("staged request is invalid")
    job_id = parsed["input"].get("jobId")
    if not isinstance(job_id, str) or not job_id or len(job_id) > 96:
        raise RuntimeError("staged job identity is invalid")
    assets = parsed.get("assets")
    if not isinstance(assets, list) or len(assets) > 128:
        raise RuntimeError("staged inventory is invalid")
    for asset in assets:
        if not isinstance(asset, dict) or not isinstance(asset.get("path"), str) or not isinstance(asset.get("sha256"), str) or not isinstance(asset.get("byteLength"), int):
            raise RuntimeError("staged asset inventory is invalid")
        target = Path("/input") / asset["path"]
        if not target.is_file() or target.is_symlink():
            raise RuntimeError("staged asset is missing")
        data = target.read_bytes()
        if len(data) != asset["byteLength"] or hashlib.sha256(data).hexdigest() != asset["sha256"]:
            raise RuntimeError("staged asset integrity failed")
    return job_id, parsed["input"]


def _write_frame_bounded(frame: bytes, deadline: float) -> None:
    fd = sys.stdout.fileno()
    os.set_blocking(fd, False)
    offset = 0
    while offset < len(frame):
        if time.monotonic() >= deadline:
            raise TimeoutError("protocol transfer exceeded wall deadline")
        _, writable, _ = select.select([], [fd], [], min(0.1, max(0.0, deadline - time.monotonic())))
        if not writable:
            continue
        try:
            written = os.write(fd, frame[offset:])
            if written <= 0:
                raise BrokenPipeError()
            offset += written
        except BlockingIOError:
            continue


def _run_compiler(deadline: float) -> tuple[int | None, bool, bytes, bool, str | None]:
    """Run the fixed compiler while the supervisor retains terminal authority."""
    before_events = _cgroup_event_counts()
    try:
        child = subprocess.Popen(
            [BUN_PATH, "--no-env-file", "run", COMPILER_PATH],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            close_fds=True,
        )
    except OSError:
        return None, False, b"", False, "RENDER_FAILED"

    assert child.stdout is not None and child.stderr is not None
    output_fds = (child.stdout.fileno(), child.stderr.fileno())
    for fd in output_fds:
        os.set_blocking(fd, False)
    stdout_size = 0
    stderr_size = 0
    stderr_chunks: list[bytes] = []
    flooded = False
    timed_out = False
    open_fds = set(output_fds)
    while open_fds:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            timed_out = True
            try:
                child.kill()
            except OSError:
                pass
            _terminate_tree()
            break
        try:
            readable, _, _ = select.select(list(open_fds), [], [], min(0.1, remaining))
        except (OSError, ValueError):
            break
        for fd in readable:
            while True:
                try:
                    chunk = os.read(fd, 16 * 1024)
                except BlockingIOError:
                    break
                except OSError:
                    open_fds.discard(fd)
                    break
                if not chunk:
                    open_fds.discard(fd)
                    break
                if fd == output_fds[0]:
                    stdout_size += len(chunk)
                    if stdout_size > MAX_STDOUT:
                        flooded = True
                else:
                    stderr_size += len(chunk)
                    if stderr_size <= MAX_STDERR:
                        stderr_chunks.append(chunk)
                    else:
                        flooded = True
        if child.poll() is not None and not readable:
            continue
    if timed_out or flooded:
        try:
            child.kill()
        except OSError:
            pass
        _terminate_tree()
    try:
        code = child.wait(timeout=max(0.0, deadline - time.monotonic()))
    except (subprocess.TimeoutExpired, OSError):
        _terminate_tree()
        try:
            code = child.wait(timeout=1.0)
        except (subprocess.TimeoutExpired, OSError):
            code = None
    terminal_reason = "RENDER_TIMEOUT" if timed_out else ("RENDER_FAILED" if flooded else _limit_reason(before_events))
    return code, flooded, b"".join(stderr_chunks), timed_out, terminal_reason


def _cgroup_event_counts() -> dict[str, int]:
    counts: dict[str, int] = {}
    for name in ("memory.events", "pids.events"):
        try:
            for line in Path("/sys/fs/cgroup", name).read_text(encoding="utf-8").splitlines():
                parts = line.split()
                if len(parts) == 2 and parts[1].isdigit():
                    counts[f"{name}:{parts[0]}"] = int(parts[1])
        except OSError:
            continue
    return counts


def _limit_reason(before: dict[str, int]) -> str | None:
    after = _cgroup_event_counts()
    if any(after.get(key, 0) > value for key, value in before.items() if key.startswith("memory.events:oom")):
        return "LIMIT_EXCEEDED"
    if any(after.get(key, 0) > value for key, value in before.items() if key.startswith("pids.events:max")):
        return "LIMIT_EXCEEDED"
    return None


def _read_regular_bounded(path: str, limit: int, deadline: float) -> bytes:
    """Open once with O_NOFOLLOW and transfer only a bounded regular file."""
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    try:
        details = os.fstat(fd)
        if not stat.S_ISREG(details.st_mode):
            raise OSError(errno.EINVAL, "output is not a regular file")
        result = bytearray()
        while True:
            if time.monotonic() >= deadline:
                raise TimeoutError("output transfer exceeded wall deadline")
            chunk = os.read(fd, min(64 * 1024, limit + 1 - len(result)))
            if not chunk:
                break
            result.extend(chunk)
            if len(result) > limit:
                raise OverflowError("output exceeded bound")
        return bytes(result)
    finally:
        os.close(fd)


def _read_worker_result(job_id: str, code: int | None, flooded: bool, timed_out: bool, terminal_reason: str | None, deadline: float) -> tuple[bytes, bool]:
    if timed_out:
        return _frame(job_id, "RENDER_TIMEOUT", "Contained Typst worker exceeded its wall deadline"), False
    if terminal_reason is not None:
        return _frame(job_id, terminal_reason, "Contained Typst worker exceeded an enforced resource limit"), False
    if flooded:
        return _frame(job_id, "RENDER_FAILED", "Contained Typst worker diagnostics exceeded the protocol bound"), False
    try:
        # Reap/terminate every same-UID descendant before opening output paths.
        # This closes the FIFO/symlink substitution window during finalization.
        _terminate_tree()
        report_bytes = _read_regular_bounded(REPORT_PATH, MAX_HEADER, deadline)
        report = json.loads(report_bytes.decode("utf-8"))
        try:
            pdf = _read_regular_bounded(PDF_PATH, MAX_PDF, deadline)
        except FileNotFoundError:
            pdf = b""
        except OverflowError:
            return _frame(job_id, "LIMIT_EXCEEDED", "Contained Typst worker PDF could not be transferred within its bound"), False
        except OSError:
            return _frame(job_id, "RENDER_FAILED", "Contained Typst worker PDF output was not a safe regular file"), False
        frame, success = _frame_from_report(report, pdf, job_id)
        if success and code != 0:
            return _frame(job_id, "RENDER_FAILED", "Contained Typst worker exited unexpectedly after success"), False
        return frame, success
    except TimeoutError:
        return _frame(job_id, "RENDER_TIMEOUT", "Contained Typst worker finalization exceeded its wall deadline"), False
    except (OSError, UnicodeError, ValueError, json.JSONDecodeError, OverflowError):
        return _frame(job_id, "RENDER_FAILED", "Contained Typst worker report could not be read"), False


def _run_trusted_pdf_probe(deadline: float) -> int:
    try:
        child = subprocess.Popen([BUN_PATH, "--no-env-file", "run", PDF_PROBE_PATH], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, close_fds=True)
        try:
            stdout, _stderr = child.communicate(timeout=max(0.1, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            _terminate_tree()
            return 1
        if stdout:
            os.write(sys.stdout.fileno(), stdout)
        return child.returncode if child.returncode is not None else 1
    except OSError:
        return 1


def _run_trusted_probe(deadline: float) -> int:
    try:
        config = json.loads(_read_regular_bounded("/input/probe.json", 16 * 1024, deadline).decode("utf-8"))
        if not isinstance(config, dict):
            return 1
        args = [PYTHON_PATH, PROBE_PATH, "--operation", "proof", "--daemon-id", str(config.get("daemonId", "")), "--daemon-version", str(config.get("daemonVersion", "unknown")), "--image-id", str(config.get("imageId", "")), "--architecture", str(config.get("architecture", "unknown")), "--network-test-port", str(config.get("networkTestPort", "0"))]
        child = subprocess.Popen(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, close_fds=True)
        remaining = max(0.1, deadline - time.monotonic())
        try:
            stdout, _stderr = child.communicate(timeout=remaining)
        except subprocess.TimeoutExpired:
            _terminate_tree()
            return 1
        if stdout:
            os.write(sys.stdout.fileno(), stdout)
        return child.returncode if child.returncode is not None else 1
    except (OSError, UnicodeError, ValueError, json.JSONDecodeError):
        return 1


def main() -> int:
    deadline = time.monotonic() + WALL_SECONDS
    signal.signal(signal.SIGTERM, _on_term)
    signal.signal(signal.SIGINT, _on_term)
    # Preflight enters through this exact production entrypoint. The probe is a
    # trusted supervisor operation selected only by controller-owned input, not
    # by package data or a render argument.
    if os.environ.get("SNC_TRUSTED_PDF_PROBE") == "1" and Path("/input/fixture.pdf").is_file():
        return _run_trusted_pdf_probe(deadline)
    if os.environ.get("SNC_TRUSTED_PROBE") == "1" and Path("/input/probe.json").is_file():
        return _run_trusted_probe(deadline)
    try:
        job_id, request = _read_request()
        raw_data_json = request.get("dataJson", "")
        if not isinstance(raw_data_json, str):
            raise RuntimeError("staged data JSON is invalid")
        render_input_sha256 = hashlib.sha256(raw_data_json.encode("utf-8")).hexdigest()
    except Exception as error:  # noqa: BLE001 - sanitize at the boundary
        try:
            frame = _frame("runtime-failure", "INPUT_INVALID", str(error))
            _write_frame_bounded(frame, deadline)
        except Exception:
            return 1
        return 1

    # The command, image filesystem and environment are controller-owned. The
    # worker reads the immutable /input snapshot and writes only /output files.
    try:
        code, flooded, _stderr, timed_out, terminal_reason = _run_compiler(deadline)
        # A terminal timeout/limit reason is authoritative even when artifact
        # transfer cannot complete before the independent wall deadline. A
        # bounded 1.5s evidence window preserves the reason without turning it
        # into a truncation-induced RENDER_FAILED.
        transfer_deadline = deadline + 1.5 if timed_out or terminal_reason is not None else deadline
        frame, success = _read_worker_result(job_id, code, flooded, timed_out, terminal_reason, transfer_deadline)
        _write_frame_bounded(frame, transfer_deadline)
        return 0 if success else 1
    except (BrokenPipeError, TimeoutError, OSError):
        _terminate_tree()
        try:
            frame = _frame(job_id, "RENDER_TIMEOUT" if time.monotonic() >= deadline else "RENDER_FAILED", "Contained Typst worker protocol transfer failed", render_input_sha256)
            _write_frame_bounded(frame, deadline + 1.5 if time.monotonic() >= deadline else deadline)
        except Exception:
            pass
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
