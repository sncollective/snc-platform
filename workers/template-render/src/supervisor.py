#!/usr/bin/env python3
"""PID 1 for one template attempt.

This module deliberately contains no compiler and no imported package execution at
this checkpoint. It is the process-boundary owner: its monotonic deadline starts
before a future Bun child, diagnostics are bounded, descendants are reaped, and
its only wire output is one length-prefixed frame.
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
MAX_JSON = 2 * 1024 * 1024  # input JSON (the wire report header remains 256 KiB)

TERMINATING = False


def _bounded(value: str, limit: int = 4096) -> str:
    return " ".join(value.replace("\x00", " ").split())[:limit]


def _failure_observations() -> dict[str, dict[str, str]]:
    return {
        "layout": {"status": "not-observed", "reason": "Worker ABI is not enabled in this containment checkpoint"},
        "fit": {"status": "not-observed", "reason": "Worker ABI is not enabled in this containment checkpoint"},
        "decisions": {"status": "not-observed", "reason": "Worker ABI is not enabled in this containment checkpoint"},
        "images": {"status": "not-observed", "reason": "Worker ABI is not enabled in this containment checkpoint"},
        "resourceFailures": {"status": "not-observed", "reason": "Worker ABI is not enabled in this containment checkpoint"},
        "pdf": {"status": "not-applicable", "reason": "Worker ABI is not enabled in this containment checkpoint"},
        "glyphFonts": {"status": "not-observed", "reason": "Worker ABI is not enabled in this containment checkpoint"},
        "resourceBytes": {"status": "not-observed", "reason": "Worker ABI is not enabled in this containment checkpoint"},
    }


def _frame(job_id: str, reason: str, message: str, render_input_sha256: str | None = None) -> bytes:
    header = {
        "status": "failure",
        "jobId": job_id,
        "engineVersion": "0.14.2",
        "renderInputSha256": render_input_sha256 or hashlib.sha256(b"").hexdigest(),
        "observations": _failure_observations(),
        "runtime": {
            "wrapperSha256": hashlib.sha256(b"checkpoint-1").hexdigest(),
            "wasmSha256": hashlib.sha256(b"checkpoint-1").hexdigest(),
            "lockSha256": hashlib.sha256(b"checkpoint-1").hexdigest(),
            "bunVersion": "1.3.12",
            "pythonVersion": sys.version.split()[0],
            "jsVersion": "0.7.0",
            "osRelease": os.uname().release,
            "architecture": os.uname().machine,
            "fontAssetIds": [],
            "mappedAssetIds": [],
            "fitScope": "wrapper-returned-normal-flow",
        },
        "failure": {"reason": reason, "message": _bounded(message)},
        "pdfByteLength": 0,
    }
    payload = json.dumps(header, separators=(",", ":")).encode("utf-8")
    if len(payload) > MAX_HEADER:
        raise RuntimeError("worker frame header exceeds bound")
    return struct.pack(">I", len(payload)) + payload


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


def main() -> int:
    deadline = time.monotonic() + WALL_SECONDS
    signal.signal(signal.SIGTERM, _on_term)
    signal.signal(signal.SIGINT, _on_term)
    try:
        job_id, _request = _read_request()
        raw_data_json = _request.get("dataJson", "")
        if not isinstance(raw_data_json, str):
            raise RuntimeError("staged data JSON is invalid")
        render_input_sha256 = hashlib.sha256(raw_data_json.encode("utf-8")).hexdigest()
    except Exception as error:  # noqa: BLE001 - sanitize at the boundary
        job_id = "runtime-failure"
        try:
            frame = _frame(job_id, "INPUT_INVALID", str(error))
            _write_frame_bounded(frame, deadline)
        except Exception:
            return 1
        return 1

    # Checkpoint 1 intentionally refuses to execute package/compiler source.
    # The ABI worker is added only after this image has passed the containment
    # proof and the exact final image is re-proven.
    try:
        frame = _frame(job_id, "ADAPTER_UNAVAILABLE", "Typst worker ABI is not enabled in the contained-runtime checkpoint", render_input_sha256)
        _write_frame_bounded(frame, deadline)
        return 1
    except (BrokenPipeError, TimeoutError, OSError):
        _terminate_tree()
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
