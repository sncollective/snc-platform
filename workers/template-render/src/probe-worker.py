#!/usr/bin/env python3
"""Trusted, fixed-operation containment probe.

No render input can select an operation. The controller chooses this script as an
entrypoint during preflight, and the script records effective kernel state rather
than trusting Docker create flags.
"""
from __future__ import annotations

import argparse
import errno
import json
import os
import platform
import socket
import stat
import sys
from pathlib import Path

PROFILE = {
    "id": "typst-docker-cgroup2",
    "guarantees": ["hard-cpu", "hard-memory", "process-tree-cancellation", "no-network", "package-root-only"],
    "limits": {
        "wallMs": 30000,
        "concurrency": 1,
        "memoryBytes": 536870912,
        "maxOutputBytes": 16777216,
        "maxPdfPages": 1,
        "cpuMs": None,
        "cpuQuota": {"quotaMicros": 100000, "periodMicros": 100000},
    },
}


def read_text(path: str) -> str:
    return Path(path).read_text(encoding="utf-8", errors="replace").strip()


def cgroup_file(name: str) -> str:
    # The worker is in a private cgroup. Locate the effective unified mount from
    # /proc/self/cgroup rather than assuming a host path.
    relative = ""
    for line in read_text("/proc/self/cgroup").splitlines():
        if line.startswith("0::"):
            relative = line[3:]
            break
    root = Path("/sys/fs/cgroup") / relative.lstrip("/")
    return read_text(str(root / name))


def check(identifier: str, passed: bool, evidence: str) -> dict[str, object]:
    return {"id": identifier, "passed": bool(passed), "evidence": evidence[:4096]}


def main() -> int:
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--operation", required=True, choices=["proof"])
    parser.add_argument("--daemon-id", default="")
    parser.add_argument("--daemon-version", default="unknown")
    parser.add_argument("--image-id", default="sha256:" + "0" * 64)
    parser.add_argument("--architecture", default=platform.machine())
    parser.add_argument("--network-test-port", type=int, default=0)
    args = parser.parse_args()
    checks: list[dict[str, object]] = []

    uid = os.getuid()
    gid = os.getgid()
    checks.append(check("nonroot-identity", uid == 65532 and gid == 65532, f"uid={uid};gid={gid}"))

    try:
        cpu_max = cgroup_file("cpu.max")
        memory_max = cgroup_file("memory.max")
        swap_max = cgroup_file("memory.swap.max")
        pids_max = cgroup_file("pids.max")
        checks.append(check("cgroup2-cpu-max", cpu_max == "100000 100000", f"cpu.max={cpu_max}"))
        checks.append(check("cgroup2-memory-max", memory_max == "536870912", f"memory.max={memory_max}"))
        checks.append(check("cgroup2-swap-disabled", swap_max == "0", f"memory.swap.max={swap_max}"))
        checks.append(check("cgroup2-pids-max", pids_max == "64", f"pids.max={pids_max}"))
        checks.append(check("cgroup2-memory-events", Path("/sys/fs/cgroup/memory.events").is_file(), "memory.events is readable"))
        checks.append(check("cgroup2-pids-events", Path("/sys/fs/cgroup/pids.events").is_file(), "pids.events is readable"))
        checks.append(check("cgroup2-cpu-stat", Path("/sys/fs/cgroup/cpu.stat").is_file(), "cpu.stat is readable"))
        checks.append(check("cgroup2-cpu-throttle-observed", _cpu_quota_observed(), "cpu.stat throttling counters changed during a multi-process burn"))
        checks.append(check("cgroup2-pids-enforcement-observed", _pids_limit_observed(), "fork fanout hit EAGAIN at the effective pids.max"))
        checks.append(check("cgroup2-memory-enforcement-observed", _memory_limit_observed(), "memory.events recorded aggregate child allocation enforcement"))
    except (OSError, ValueError) as error:
        checks.append(check("cgroup2-effective-settings", False, f"cgroup read failed: {error}"))

    checks.append(check("production-supervisor-entrypoint", "supervisor.py" in Path("/proc/1/cmdline").read_bytes().decode("utf-8", errors="replace"), "probe was launched by the production supervisor entrypoint"))
    checks.append(check("private-pid-namespace", _namespace_membership("pid"), "supervisor and probe share a private PID namespace; NSpid is single-valued"))
    checks.append(check("private-ipc-namespace", _namespace_membership("ipc"), "supervisor and probe share a private IPC namespace"))
    checks.append(check("network-none", _network_denied(args.network_test_port), "real provisioned host listener refused and DNS/connect denied"))

    status = read_text("/proc/self/status")
    no_new_privs = "NoNewPrivs:\t1" in status
    seccomp = next((line.split("\t", 1)[1] for line in status.splitlines() if line.startswith("Seccomp:")), "")
    cap_eff = next((line.split("\t", 1)[1] for line in status.splitlines() if line.startswith("CapEff:")), "")
    checks.append(check("no-new-privileges", no_new_privs, f"NoNewPrivs={no_new_privs}"))
    checks.append(check("seccomp-default", seccomp == "2", f"Seccomp={seccomp}"))
    checks.append(check("cap-drop-all", cap_eff.lower() in {"0", "0000000000000000"}, f"CapEff={cap_eff}"))

    checks.append(check("readonly-input", _input_readable_and_denied(), "input files read and write denied"))
    checks.append(check("readonly-root", _root_write_denied(), "root filesystem write denied"))
    checks.append(check("tmpfs-bounds", _tmpfs_bounds(), "tmpfs sizes, /output capacity and bounded exhaustion observed"))
    checks.append(check("host-files-absent", not Path("/etc/snc-host-secret").exists(), "host sentinel absent"))

    receipt = {
        "imageId": args.image_id,
        "daemonId": args.daemon_id,
        "daemonVersion": args.daemon_version,
        "kernelRelease": platform.release(),
        "architecture": args.architecture,
        "profile": PROFILE,
        "checks": checks,
        "checkedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat().replace("+00:00", "Z"),
    }
    encoded = json.dumps(receipt, separators=(",", ":"))
    try:
        output = Path("/output/proof.json")
        output.write_text(encoded, encoding="utf-8")
    except OSError:
        pass
    sys.stdout.write(encoded)
    sys.stdout.flush()
    return 0 if all(bool(item["passed"]) for item in checks) else 1


def _cpu_quota_observed() -> bool:
    try:
        before = read_text("/sys/fs/cgroup/cpu.stat")
        before_values = {line.split()[0]: int(line.split()[1]) for line in before.splitlines() if len(line.split()) == 2 and line.split()[1].isdigit()}
        children: list[int] = []
        for _ in range(4):
            pid = os.fork()
            if pid == 0:
                end = __import__("time").monotonic() + 0.6
                value = 0
                while __import__("time").monotonic() < end:
                    value = (value * 33 + 17) & 0xFFFFFFFF
                os._exit(value & 1)
            children.append(pid)
        for pid in children:
            try:
                os.waitpid(pid, 0)
            except ChildProcessError:
                pass
        after = read_text("/sys/fs/cgroup/cpu.stat")
        after_values = {line.split()[0]: int(line.split()[1]) for line in after.splitlines() if len(line.split()) == 2 and line.split()[1].isdigit()}
        return after_values.get("nr_throttled", 0) > before_values.get("nr_throttled", 0) or after_values.get("throttled_usec", 0) > before_values.get("throttled_usec", 0)
    except (OSError, ValueError):
        for pid in locals().get("children", []):
            try:
                os.kill(pid, 9)
            except OSError:
                pass
        return False


def _pids_limit_observed() -> bool:
    children: list[int] = []
    hit_limit = False
    try:
        for _ in range(96):
            try:
                pid = os.fork()
            except OSError as error:
                hit_limit = error.errno == errno.EAGAIN
                break
            if pid == 0:
                __import__("time").sleep(10)
                os._exit(0)
            children.append(pid)
        return hit_limit
    finally:
        for pid in children:
            try:
                os.kill(pid, 9)
            except OSError:
                pass
        for pid in children:
            try:
                os.waitpid(pid, 0)
            except ChildProcessError:
                pass


def _memory_limit_observed() -> bool:
    try:
        before = {line.split()[0]: int(line.split()[1]) for line in read_text("/sys/fs/cgroup/memory.events").splitlines() if len(line.split()) == 2 and line.split()[1].isdigit()}
        pid = os.fork()
        if pid == 0:
            try:
                pages = bytearray(600 * 1024 * 1024)
                for index in range(0, len(pages), 4096):
                    pages[index] = 1
            except (MemoryError, OSError):
                pass
            os._exit(0)
        end = __import__("time").monotonic() + 5.0
        status = None
        while __import__("time").monotonic() < end:
            status = os.waitpid(pid, os.WNOHANG)
            if status[0] == pid:
                break
            __import__("time").sleep(0.05)
        if status is None or status[0] != pid:
            try:
                os.kill(pid, 9)
            except OSError:
                pass
            os.waitpid(pid, 0)
        after = {line.split()[0]: int(line.split()[1]) for line in read_text("/sys/fs/cgroup/memory.events").splitlines() if len(line.split()) == 2 and line.split()[1].isdigit()}
        return after.get("oom_kill", 0) > before.get("oom_kill", 0) or after.get("oom", 0) > before.get("oom", 0)
    except (OSError, ValueError):
        return False


def _namespace_membership(kind: str) -> bool:
    try:
        self_ns = os.stat(f"/proc/self/ns/{kind}")
        init_ns = os.stat(f"/proc/1/ns/{kind}")
        nspid = next((line.split("\t", 1)[1].split() for line in read_text("/proc/self/status").splitlines() if line.startswith("NSpid:")), [])
        supervisor = Path("/proc/1/cmdline").read_bytes().decode("utf-8", errors="replace").replace("\x00", " ")
        return self_ns.st_ino == init_ns.st_ino and (kind != "pid" or (len(nspid) == 1 and "supervisor.py" in supervisor))
    except (OSError, ValueError, IndexError):
        return False


def _network_denied(test_port: int) -> bool:
    # The controller provisions a real host listener on this port. A nonexistent
    # DNS name or an unprovisioned port is not evidence of network isolation.
    if test_port <= 0:
        return False
    try:
        with socket.create_connection(("127.0.0.1", test_port), timeout=0.5):
            return False
    except OSError:
        pass
    try:
        socket.getaddrinfo("example.invalid", 80)
        return False
    except OSError:
        return True


def _input_readable_and_denied() -> bool:
    path = Path("/input/sentinel.txt")
    try:
        path.read_bytes()
    except OSError:
        return False
    if os.access(path, os.W_OK):
        return False
    try:
        path.write_bytes(b"forbidden")
    except OSError as error:
        return error.errno in (errno.EACCES, errno.EROFS, errno.EPERM)
    return False


def _root_write_denied() -> bool:
    path = Path("/root/.snc-probe")
    try:
        path.write_bytes(b"forbidden")
    except OSError as error:
        return error.errno in (errno.EACCES, errno.EROFS, errno.EPERM, errno.ENOENT)
    return False


def _tmpfs_mount(path: str, expected_bytes: int) -> bool:
    try:
        mounts = read_text("/proc/mounts")
        line = next((line for line in mounts.splitlines() if len(line.split()) >= 4 and line.split()[1] == path), "")
        if not line:
            return False
        options = line.split()[3].split(",")
        size_option = next((option.split("=", 1)[1] for option in options if option.startswith("size=")), "")
        size = int(size_option[:-1]) * (1024 * 1024 if size_option.endswith("m") else 1024 if size_option.endswith("k") else 1) if size_option else 0
        required = {"noexec", "nosuid", "nodev"}
        return line.split()[0] == "tmpfs" and required.issubset(options) and size == expected_bytes
    except (OSError, ValueError):
        return False


def _exhaust_tmpfs(path: str, expected_bytes: int) -> bool:
    file_path = Path(path) / ".snc-probe-fill"
    written = 0
    try:
        with file_path.open("wb", buffering=0) as output:
            chunk = b"x" * (1024 * 1024)
            while written <= expected_bytes + 1024 * 1024:
                output.write(chunk)
                written += len(chunk)
        return False
    except OSError as error:
        return error.errno == errno.ENOSPC and written >= expected_bytes * 0.9 and written <= expected_bytes + 1024 * 1024
    finally:
        try:
            file_path.unlink()
        except OSError:
            pass


def _tmpfs_bounds() -> bool:
    return (
        _tmpfs_mount("/tmp", 64 * 1024 * 1024)
        and _tmpfs_mount("/output", 20 * 1024 * 1024)
        and _exhaust_tmpfs("/tmp", 64 * 1024 * 1024)
        and _exhaust_tmpfs("/output", 20 * 1024 * 1024)
    )


if __name__ == "__main__":
    raise SystemExit(main())
