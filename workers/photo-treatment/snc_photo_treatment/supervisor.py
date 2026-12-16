"""Per-attempt watchdog and length-prefixed photo-worker result protocol."""
from __future__ import annotations

import argparse
import json
import os
import platform
import re
import select
import signal
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Any, Sequence

from . import __version__
from .io_safe import MAX_STAGED_JSON_BYTES, read_json_regular, read_regular_bounded, resolve_confined_path

WALL_SECONDS = 120.0
MAX_HEADER = 256 * 1024
MAX_STDOUT = 64 * 1024
MAX_STDERR = 64 * 1024
MAX_ARTIFACT_BYTES = 128 * 1024 * 1024
MAX_TOTAL_ARTIFACT_BYTES = 512 * 1024 * 1024
_ACTIVE_CHILD: subprocess.Popen[bytes] | None = None


def _bounded(message: str) -> str:
    return " ".join(message.replace("\x00", " ").split())[:4096]


def _failure(job_id: str, op: str, code: str, message: str) -> dict[str, Any]:
    return {
        "status": "failure", "job_id": job_id, "op": op, "worker_version": __version__,
        "source_sha256": "0" * 64,
        "runtime": {
            "python_version": platform.python_version(), "resolved_cut_profile": "unknown",
            "resolved_mask_source": "none", "resolved_medium_engine": None, "vmhwm_mib": 0.0, "duration_ms": 0,
        },
        "artifacts": [], "failure": {"code": code, "message": _bounded(message), "details": {}},
    }


def encode_frame(report: dict[str, Any]) -> bytes:
    """Encode exactly one big-endian length-prefixed bounded JSON frame."""
    payload = json.dumps(report, separators=(",", ":"), allow_nan=False).encode("utf-8")
    if len(payload) > MAX_HEADER:
        payload = json.dumps(_failure(str(report.get("job_id", "runtime-failure")), str(report.get("op", "unknown")), "WORKER_PROTOCOL_INVALID", "Worker report exceeds the frame bound"), separators=(",", ":")).encode("utf-8")
    return struct.pack(">I", len(payload)) + payload


def decode_frame(frame: bytes) -> dict[str, Any]:
    """Parse a complete frame, rejecting truncation and trailing bytes."""
    if len(frame) < 4:
        raise ValueError("Frame is missing its length prefix")
    length = struct.unpack(">I", frame[:4])[0]
    if length > MAX_HEADER or len(frame) != length + 4:
        raise ValueError("Frame length is inconsistent")
    value = json.loads(frame[4:].decode("utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Frame payload is not an object")
    return value


def _cgroup_events() -> dict[str, int]:
    result: dict[str, int] = {}
    for filename in ("memory.events", "pids.events"):
        try:
            for line in Path("/sys/fs/cgroup", filename).read_text(encoding="ascii").splitlines():
                fields = line.split()
                if len(fields) == 2 and fields[1].isdigit():
                    result[f"{filename}:{fields[0]}"] = int(fields[1])
        except OSError:
            continue
    return result


def _limit_code(before: dict[str, int], returncode: int | None) -> str | None:
    after = _cgroup_events()
    if any(after.get(key, 0) > value for key, value in before.items() if key.startswith("memory.events:oom")):
        return "WORKER_OOM"
    if any(after.get(key, 0) > value for key, value in before.items() if key.startswith("pids.events:max")):
        return "WORKER_LIMIT_EXCEEDED"
    if returncode == -signal.SIGKILL:
        return "WORKER_OOM"
    return None


def _reap_group(child: subprocess.Popen[bytes]) -> None:
    try:
        os.killpg(child.pid, signal.SIGKILL)
    except ProcessLookupError:
        pass
    except PermissionError:
        pass


def _on_signal(signum: int, _frame: Any) -> None:
    child = _ACTIVE_CHILD
    if child is not None:
        _reap_group(child)
    raise SystemExit(128 + signum)


def validate_worker_report(report: Any, *, job_id: str, op: str, output_dir: Path) -> dict[str, Any]:
    """Validate the worker's ABI and every declared artifact before framing it."""
    if not isinstance(report, dict):
        raise ValueError("Worker report is not an object")
    if report.get("status") not in ("ok", "failure") or report.get("job_id") != job_id or report.get("op") != op:
        raise ValueError("Worker report identity or status is invalid")
    if not isinstance(report.get("worker_version"), str):
        raise ValueError("Worker version is invalid")
    runtime = report.get("runtime")
    if not isinstance(runtime, dict):
        raise ValueError("Worker report runtime is invalid")
    for field in ("python_version", "resolved_cut_profile", "resolved_mask_source"):
        if not isinstance(runtime.get(field), str) or not runtime[field]:
            raise ValueError(f"Worker runtime {field} is invalid")
    if runtime.get("resolved_medium_engine") is not None and not isinstance(runtime.get("resolved_medium_engine"), str):
        raise ValueError("Worker resolved engine is invalid")
    if isinstance(runtime.get("vmhwm_mib"), bool) or not isinstance(runtime.get("vmhwm_mib"), (int, float)) or runtime["vmhwm_mib"] < 0:
        raise ValueError("Worker peak RSS is invalid")
    if isinstance(runtime.get("duration_ms"), bool) or not isinstance(runtime.get("duration_ms"), int) or runtime["duration_ms"] < 0:
        raise ValueError("Worker duration is invalid")
    if not re.fullmatch(r"[a-f0-9]{64}", str(report.get("source_sha256", ""))):
        raise ValueError("Worker source digest is invalid")
    artifacts = report.get("artifacts")
    if not isinstance(artifacts, list) or len(artifacts) > 128:
        raise ValueError("Worker artifact list is invalid")
    total = 0
    for artifact in artifacts:
        if not isinstance(artifact, dict):
            raise ValueError("Worker artifact is invalid")
        if not isinstance(artifact.get("kind"), str) or not isinstance(artifact.get("rel_path"), str):
            raise ValueError("Worker artifact identity is invalid")
        if isinstance(artifact.get("bytes"), bool) or not isinstance(artifact.get("bytes"), int) or artifact["bytes"] < 0:
            raise ValueError("Worker artifact byte count is invalid")
        for dimension in ("width", "height"):
            if dimension in artifact and (isinstance(artifact[dimension], bool) or not isinstance(artifact[dimension], int) or artifact[dimension] <= 0):
                raise ValueError("Worker artifact dimensions are invalid")
        path = resolve_confined_path(output_dir, artifact["rel_path"])
        data = read_regular_bounded(path, MAX_ARTIFACT_BYTES)
        import hashlib
        total += len(data)
        if total > MAX_TOTAL_ARTIFACT_BYTES:
            raise ValueError("Worker artifacts exceed their total byte bound")
        if artifact.get("sha256") != hashlib.sha256(data).hexdigest() or artifact.get("bytes") != len(data):
            raise ValueError("Worker artifact integrity check failed")
    failure = report.get("failure")
    if report["status"] == "ok" and failure is not None:
        raise ValueError("Successful worker report contains a failure")
    if report["status"] == "failure" and (
        not isinstance(failure, dict) or not isinstance(failure.get("code"), str) or not isinstance(failure.get("message"), str) or artifacts
    ):
        raise ValueError("Failure report contains invalid failure or artifacts")
    return report


def run_attempt(
    work_dir: Path,
    output_dir: Path,
    *,
    wall_seconds: float = WALL_SECONDS,
    lock_timeout_s: float = 0.0,
    command: Sequence[str] | None = None,
) -> tuple[dict[str, Any], int]:
    """Run and validate one attempt; return its report and process-style status."""
    global _ACTIVE_CHILD
    try:
        job = read_json_regular(work_dir / "job.json", MAX_STAGED_JSON_BYTES)
        job_id, op = job["job_id"], job["op"]
        if not isinstance(job_id, str) or op not in ("segment", "treat"):
            raise ValueError("Invalid job identity")
    except Exception:
        return _failure("runtime-failure", "unknown", "INPUT_INVALID", "Staged job request could not be read"), 1
    output_dir.mkdir(parents=True, exist_ok=True)
    before = _cgroup_events()
    actual_command = list(command) if command is not None else [
        sys.executable, "-m", "snc_photo_treatment.worker", "--work-dir", str(work_dir), "--output-dir", str(output_dir),
        *(["--wait-lock", str(lock_timeout_s)] if lock_timeout_s > 0 else []),
    ]
    timed_out = False
    flooded = False
    returncode: int | None = None
    with tempfile.TemporaryDirectory(prefix="photo-supervisor-") as temporary:
        stdout_path, stderr_path = Path(temporary) / "stdout.log", Path(temporary) / "stderr.log"
        try:
            with stdout_path.open("wb") as stdout, stderr_path.open("wb") as stderr:
                child = subprocess.Popen(
                    actual_command, stdin=subprocess.DEVNULL, stdout=stdout, stderr=stderr,
                    close_fds=True, start_new_session=True,
                )
                _ACTIVE_CHILD = child
                try:
                    returncode = child.wait(timeout=wall_seconds)
                except subprocess.TimeoutExpired:
                    timed_out = True
                    _reap_group(child)
                    returncode = child.wait(timeout=2.0)
                finally:
                    _reap_group(child)
                    _ACTIVE_CHILD = None
        except (OSError, subprocess.TimeoutExpired):
            _ACTIVE_CHILD = None
            return _failure(job_id, op, "WORKER_FAILED", "Worker process could not be reaped"), 1
        flooded = stdout_path.stat().st_size > MAX_STDOUT or stderr_path.stat().st_size > MAX_STDERR
    if timed_out:
        return _failure(job_id, op, "WORKER_TIMEOUT", "Photo worker exceeded its wall deadline"), 1
    limit = _limit_code(before, returncode)
    if limit is not None:
        return _failure(job_id, op, limit, "Photo worker exceeded an enforced resource limit"), 1
    if flooded:
        return _failure(job_id, op, "WORKER_FAILED", "Worker diagnostics exceeded their capture bound"), 1
    try:
        report = read_json_regular(output_dir / "report.json", MAX_HEADER)
        report = validate_worker_report(report, job_id=job_id, op=op, output_dir=output_dir)
    except Exception as error:
        return _failure(job_id, op, "WORKER_PROTOCOL_INVALID", _bounded(str(error))), 1
    if report["status"] == "ok" and returncode != 0:
        return _failure(job_id, op, "WORKER_FAILED", "Worker exited unsuccessfully after reporting success"), 1
    return report, 0 if report["status"] == "ok" else 1


def _write_frame(frame: bytes) -> None:
    descriptor = sys.stdout.fileno()
    offset = 0
    while offset < len(frame):
        _, writable, _ = select.select([], [descriptor], [], 5.0)
        if not writable:
            raise TimeoutError("Protocol stdout did not become writable")
        offset += os.write(descriptor, frame[offset:])


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Supervise one staged photo-treatment attempt")
    parser.add_argument("--work-dir", type=Path, default=Path(os.environ.get("PHOTO_WORKER_WORK_DIR", "/work")))
    parser.add_argument("--output-dir", type=Path, default=Path(os.environ.get("PHOTO_WORKER_OUTPUT_DIR", "/output")))
    parser.add_argument("--wall-seconds", type=float, default=float(os.environ.get("PHOTO_WORKER_WALL_SECONDS", WALL_SECONDS)))
    parser.add_argument("--wait-lock", type=float, default=float(os.environ.get("PHOTO_WORKER_LOCK_TIMEOUT_S", 0.0)))
    args = parser.parse_args(argv)
    signal.signal(signal.SIGTERM, _on_signal)
    signal.signal(signal.SIGINT, _on_signal)
    report, status = run_attempt(
        args.work_dir, args.output_dir, wall_seconds=args.wall_seconds, lock_timeout_s=args.wait_lock,
    )
    _write_frame(encode_frame(report))
    return status


if __name__ == "__main__":
    raise SystemExit(main())
