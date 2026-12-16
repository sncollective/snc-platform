"""Staged worker ABI and host-wide ``max_active_jobs = 1`` execution mutex."""
from __future__ import annotations

import argparse
import fcntl
import os
import platform
import re
import stat
import threading
import time
from contextlib import AbstractContextManager
from pathlib import Path
from typing import Any, Mapping, Sequence

import numpy as np
from PIL import Image

from . import __version__
from .compose import CompositionResult, compose_photo
from .errors import PhotoTreatmentError, SchemaValidationError, SegmentationError, ValidationIssue, WorkerBusyError
from .io_safe import (
    MAX_STAGED_JSON_BYTES,
    atomic_save_image,
    atomic_write_json,
    decode_image_safe,
    read_json_regular,
    resolve_confined_path,
    sha256_file,
)
from .mediums import MediumEngine
from .routing import SegmentationResult, align_mask, filter_mediums, route_segmentation, telemetry_dict
from .schema import derive_seed_u31, hex_to_rgb, parse_band_palette, parse_look_recipe
from .segment import (
    DetectorFirstSubprocessProvider,
    MaskProvider,
    RembgSubprocessProvider,
    SubjectPrompts,
    WeightManifest,
)

DEFAULT_LOCK_PATH = Path("/run/snc-photo-treatment/worker.lock")
_PROCESS_MUTEX = threading.Lock()
_JOB_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$")


class ExecutionMutex(AbstractContextManager["ExecutionMutex"]):
    """Serialize both process-embedded calls and attempts sharing a host lock."""

    def __init__(self, path: Path, *, fail_fast: bool = True, lock_timeout_s: float = 0.0) -> None:
        self.path = path
        self.timeout = 0.0 if fail_fast else max(0.0, lock_timeout_s)
        self._descriptor: int | None = None
        self._thread_owned = False

    def __enter__(self) -> "ExecutionMutex":
        deadline = time.monotonic() + self.timeout
        while not _PROCESS_MUTEX.acquire(blocking=False):
            if time.monotonic() >= deadline:
                raise WorkerBusyError()
            threading.Event().wait(min(0.01, max(0.0, deadline - time.monotonic())))
        self._thread_owned = True
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self._descriptor = os.open(self.path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_CLOEXEC, 0o600)
            if not stat.S_ISREG(os.fstat(self._descriptor).st_mode):
                raise WorkerBusyError("Worker lock path is not a regular file")
            while True:
                try:
                    fcntl.flock(self._descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError as error:
                    if time.monotonic() >= deadline:
                        raise WorkerBusyError() from error
                    threading.Event().wait(min(0.01, max(0.0, deadline - time.monotonic())))
            return self
        except Exception:
            self._release()
            raise

    def _release(self) -> None:
        if self._descriptor is not None:
            try:
                fcntl.flock(self._descriptor, fcntl.LOCK_UN)
            finally:
                os.close(self._descriptor)
                self._descriptor = None
        if self._thread_owned:
            _PROCESS_MUTEX.release()
            self._thread_owned = False

    def __exit__(self, exc_type: Any, exc_value: Any, traceback: Any) -> None:
        self._release()


def _vmhwm_mib() -> float:
    try:
        for line in Path("/proc/self/status").read_text(encoding="ascii").splitlines():
            if line.startswith("VmHWM:"):
                return round(int(line.split()[1]) / 1024.0, 3)
    except (OSError, ValueError, IndexError):
        pass
    return 0.0


def _failure_report(job: Mapping[str, Any], error: PhotoTreatmentError, started: float) -> dict[str, Any]:
    return {
        "status": "failure", "job_id": str(job.get("job_id", "invalid-job")), "op": str(job.get("op", "unknown")),
        "worker_version": __version__, "source_sha256": "0" * 64,
        "runtime": {
            "python_version": platform.python_version(), "resolved_cut_profile": str(job.get("cut_profile", "unknown")),
            "resolved_mask_source": "none", "resolved_medium_engine": None,
            "vmhwm_mib": _vmhwm_mib(), "duration_ms": int((time.monotonic() - started) * 1000),
        },
        "artifacts": [], "failure": error.as_dict(),
    }


class CachedMaskProvider:
    """Replay staged model masks through the same fail-closed routing matrix."""

    def __init__(self, root: Path, shape: tuple[int, int]) -> None:
        self.root = root
        self.shape = shape

    def generate_masks(self, image_rgb: np.ndarray, *, model_names: Sequence[str], multiscale_human: bool = False) -> dict[str, np.ndarray]:
        result: dict[str, np.ndarray] = {}
        for name in model_names:
            candidates = [self.root / f"{name}.png", self.root / f"raw-{name}.png"]
            path = next((candidate for candidate in candidates if candidate.is_file() and not candidate.is_symlink()), None)
            if path is None:
                raise SegmentationError("MASK_MISSING", "A staged cached model mask is missing", {"model_id": name})
            image = decode_image_safe(path)
            result[name] = align_mask(np.asarray(image.convert("L"), dtype=np.uint8), self.shape)
        return result

    def detect_candidates(self, image_rgb: np.ndarray, *, include_instruments: bool = False) -> list[Any]:
        raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Cached masks do not contain detector candidates")

    def segment_from_prompts(self, image_rgb: np.ndarray, *, prompts: SubjectPrompts) -> np.ndarray:
        raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Cached masks do not contain prompted segmentation")


class Worker:
    """Execute one staged segment or treat attempt under the global mutex."""

    def __init__(
        self,
        *,
        mask_provider: MaskProvider | None = None,
        manifest: WeightManifest | None = None,
        lock_path: Path | None = None,
    ) -> None:
        self.mask_provider = mask_provider
        self.manifest = manifest
        self.lock_path = lock_path or Path(os.environ.get("PHOTO_WORKER_LOCK_PATH", DEFAULT_LOCK_PATH))

    def _provider(self, name: str) -> MaskProvider:
        if self.mask_provider is not None:
            return self.mask_provider
        manifest = self.manifest
        if manifest is None:
            manifest_path = Path(os.environ.get("PHOTO_MODEL_MANIFEST", "/opt/models/models-manifest.json"))
            manifest = WeightManifest(manifest_path, Path(os.environ.get("PHOTO_MODEL_ROOT", manifest_path.parent)))
            self.manifest = manifest
        if name == "rembg":
            return RembgSubprocessProvider(manifest=manifest)
        if name == "detector-first":
            return DetectorFirstSubprocessProvider(manifest=manifest)
        raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Unknown segmentation provider", {"provider": name})

    @staticmethod
    def _validate_job(job: Any) -> dict[str, Any]:
        if not isinstance(job, dict):
            raise SchemaValidationError([ValidationIssue("invalid_type", (), "Job must be an object")])
        common = {"schema", "job_id", "op", "source_rel_path", "strict_native_engines"}
        fields = {
            "segment": {"palette", "cut_profile", "model_profile", "segmentation_provider", "alpha_thresh", "max_px", "mask_override_rel_path", "detect_candidates", "include_instruments", "prompts"},
            "treat": {"recipe", "masks_rel_dir", "mask_override_rel_path", "skip_mediums"},
        }
        op = job.get("op")
        if op not in fields:
            raise SchemaValidationError([ValidationIssue("invalid_value", ("op",), "Expected segment or treat")])
        allowed = common | fields[op]
        unknown = sorted(set(job) - allowed)
        if unknown:
            raise SchemaValidationError([ValidationIssue("unrecognized_keys", (), f"Unknown job fields: {', '.join(unknown)}")])
        issues = []
        if job.get("schema") != "snc.photo-job/v1":
            issues.append(ValidationIssue("invalid_value", ("schema",), "Expected snc.photo-job/v1"))
        if not isinstance(job.get("job_id"), str) or not _JOB_ID_RE.fullmatch(job["job_id"]):
            issues.append(ValidationIssue("invalid_format", ("job_id",), "Invalid ASCII job identity"))
        if not isinstance(job.get("source_rel_path"), str):
            issues.append(ValidationIssue("invalid_type", ("source_rel_path",), "Source path is required"))
        if "strict_native_engines" in job and not isinstance(job["strict_native_engines"], bool):
            issues.append(ValidationIssue("invalid_type", ("strict_native_engines",), "Expected a boolean"))
        if issues:
            raise SchemaValidationError(issues)
        return dict(job)

    def execute_paths(
        self,
        work_dir: Path,
        output_dir: Path,
        *,
        fail_fast: bool = True,
        lock_timeout_s: float = 0.0,
    ) -> dict[str, Any]:
        """Read a no-follow staged request and always atomically write a report."""
        started = time.monotonic()
        raw_job: Mapping[str, Any] = {}
        try:
            loaded = read_json_regular(work_dir / "job.json", MAX_STAGED_JSON_BYTES)
            if isinstance(loaded, dict):
                raw_job = loaded
            job = self._validate_job(loaded)
        except PhotoTreatmentError as error:
            report = _failure_report(raw_job, error, started)
            atomic_write_json(output_dir / "report.json", report)
            return report
        return self.execute_job(job, work_dir, output_dir, fail_fast=fail_fast, lock_timeout_s=lock_timeout_s)

    def execute_job(
        self,
        job_input: Mapping[str, Any],
        work_dir: Path,
        output_dir: Path,
        *,
        fail_fast: bool = True,
        lock_timeout_s: float = 0.0,
    ) -> dict[str, Any]:
        """Execute either operation; busy contention is surfaced to the controller."""
        started = time.monotonic()
        try:
            job = self._validate_job(dict(job_input))
        except PhotoTreatmentError as error:
            report = _failure_report(job_input, error, started)
            atomic_write_json(output_dir / "report.json", report)
            return report
        # Mutex acquisition deliberately sits outside error conversion so callers
        # can distinguish WORKER_MUTEX_BUSY and apply their own retry policy.
        with ExecutionMutex(self.lock_path, fail_fast=fail_fast, lock_timeout_s=lock_timeout_s):
            try:
                if job["op"] == "segment":
                    report = self._segment(job, work_dir, output_dir, started)
                else:
                    report = self._treat(job, work_dir, output_dir, started)
            except PhotoTreatmentError as error:
                report = _failure_report(job, error, started)
            except Exception:
                report = _failure_report(job, PhotoTreatmentError("WORKER_FAILED", "Worker execution failed"), started)
            atomic_write_json(output_dir / "report.json", report)
            return report

    def _source(self, job: Mapping[str, Any], work_dir: Path) -> tuple[Path, str]:
        path = resolve_confined_path(work_dir / "input", job["source_rel_path"])
        return path, sha256_file(path)

    @staticmethod
    def _strict(job: Mapping[str, Any]) -> bool:
        return bool(job.get("strict_native_engines", os.environ.get("PHOTO_STRICT_NATIVE_ENGINES", "0") in ("1", "true", "yes")))

    def _mask_override(self, job: Mapping[str, Any], work_dir: Path, shape: tuple[int, int]) -> np.ndarray | None:
        relative = job.get("mask_override_rel_path")
        if relative is None:
            return None
        path = resolve_confined_path(work_dir / "input", relative)
        image = decode_image_safe(path)
        return np.asarray(image.convert("L"), dtype=np.uint8)

    def _segment(self, job: dict[str, Any], work_dir: Path, output_dir: Path, started: float) -> dict[str, Any]:
        source_path, source_hash = self._source(job, work_dir)
        palette = parse_band_palette(job.get("palette"))
        max_px = job.get("max_px", 1800)
        if isinstance(max_px, bool) or not isinstance(max_px, int) or not 256 <= max_px <= 3600:
            raise SchemaValidationError([ValidationIssue("invalid_value", ("max_px",), "max_px must be between 256 and 3600")])
        image = decode_image_safe(source_path, paper_rgb=hex_to_rgb(palette["tokens"]["paper"]["stock"]["$value"]["hex"]), max_dim=max_px)
        rgb = np.asarray(image, dtype=np.uint8)
        override = self._mask_override(job, work_dir, rgb.shape[:2])
        result = route_segmentation(
            rgb, self._provider(job.get("segmentation_provider", "rembg")),
            cut_profile=job.get("cut_profile", "auto"), model_profile=job.get("model_profile", "fast-union"),
            segmentation_provider=job.get("segmentation_provider", "rembg"), alpha_thresh=job.get("alpha_thresh", 56),
            mask_override=override, prompts=SubjectPrompts.from_value(job.get("prompts")),
            detect_candidates=job.get("detect_candidates", False), include_instruments=job.get("include_instruments", False),
        )
        artifacts_dir = output_dir / "artifacts"
        artifacts: list[dict[str, Any]] = []
        active_path = artifacts_dir / "active-mask.png"
        atomic_save_image(active_path, Image.fromarray(result.mask, mode="L"), format="PNG")
        artifacts.append(self._artifact("active_mask", active_path, output_dir))
        for name, mask in result.raw_masks.items():
            safe_name = re.sub(r"[^A-Za-z0-9_-]+", "-", name)
            path = artifacts_dir / f"raw-{safe_name}.png"
            atomic_save_image(path, Image.fromarray(mask, mode="L"), format="PNG")
            artifacts.append(self._artifact("raw_mask", path, output_dir))
        telemetry_path = artifacts_dir / "telemetry.json"
        atomic_write_json(telemetry_path, telemetry_dict(result.telemetry))
        artifacts.append(self._artifact("telemetry", telemetry_path, output_dir))
        if result.candidates:
            from dataclasses import asdict
            path = artifacts_dir / "candidates.json"
            atomic_write_json(path, [asdict(candidate) for candidate in result.candidates])
            artifacts.append(self._artifact("candidates", path, output_dir))
        cutout = np.dstack([rgb, result.mask])
        cutout_path = artifacts_dir / "subject-cutout.png"
        atomic_save_image(cutout_path, Image.fromarray(cutout, mode="RGBA"), format="PNG")
        artifacts.append(self._artifact("subject_cutout", cutout_path, output_dir))
        return self._ok_report(job, source_hash, started, artifacts, result.resolved_cut_profile, result.mask_source, None)

    def _cached_mask(self, job: Mapping[str, Any], work_dir: Path, shape: tuple[int, int]) -> np.ndarray | None:
        directory = job.get("masks_rel_dir")
        if directory is None:
            return None
        root = resolve_confined_path(work_dir / "input", directory)
        for name in ("active-mask.png", "active.png", "mask.png"):
            path = root / name
            if path.is_file() and not path.is_symlink():
                image = decode_image_safe(path)
                return np.asarray(image.convert("L").resize((shape[1], shape[0]), Image.Resampling.BILINEAR), dtype=np.uint8)
        return None

    def _treat(self, job: dict[str, Any], work_dir: Path, output_dir: Path, started: float) -> dict[str, Any]:
        source_path, source_hash = self._source(job, work_dir)
        recipe = parse_look_recipe(job.get("recipe"))
        if not isinstance(recipe.get("palette"), dict):
            raise SchemaValidationError([ValidationIssue("custom", ("recipe", "palette"), "Worker treatment requires an inline palette")])
        palette = parse_band_palette(recipe["palette"])
        try:
            active_mediums = filter_mediums([recipe["medium"]], job.get("skip_mediums", []))
        except ValueError as error:
            raise SchemaValidationError([ValidationIssue("invalid_value", ("skip_mediums",), str(error))]) from error
        if not active_mediums:
            return self._ok_report(job, source_hash, started, [], recipe["cut_profile"], "none", None)
        image = decode_image_safe(
            source_path, paper_rgb=hex_to_rgb(palette["tokens"]["paper"]["stock"]["$value"]["hex"]), max_dim=recipe["max_px"],
        )
        rgb = np.asarray(image, dtype=np.uint8)
        mask = self._mask_override(job, work_dir, rgb.shape[:2])
        if mask is None and recipe["cut_profile"] != "frame":
            mask = self._cached_mask(job, work_dir, rgb.shape[:2])
        if mask is None:
            staged_provider = (
                CachedMaskProvider(resolve_confined_path(work_dir / "input", job["masks_rel_dir"]), rgb.shape[:2])
                if job.get("masks_rel_dir") is not None else self._provider(recipe["segmentation_provider"])
            )
            segmented = route_segmentation(
                rgb, staged_provider, cut_profile=recipe["cut_profile"],
                model_profile=recipe["model_profile"], segmentation_provider=recipe["segmentation_provider"],
                alpha_thresh=recipe["dials"]["alpha_thresh"],
            )
            mask, cut_profile, mask_source = segmented.mask, segmented.resolved_cut_profile, segmented.mask_source
        else:
            mask = align_mask(mask, rgb.shape[:2])
            if np.count_nonzero(mask > recipe["dials"]["alpha_thresh"]) / mask.size < 0.01:
                raise SegmentationError("MASK_NEAR_EMPTY", "Cached or overridden treatment mask is near-empty")
            cut_profile = "stage" if recipe["cut_profile"] == "auto" else recipe["cut_profile"]
            mask_source = "mask-override"
        engine = MediumEngine(recipe["palette"], strict_native_engines=self._strict(job))
        composed = compose_photo(
            rgb, mask, {**recipe, "cut_profile": cut_profile}, output_dir=output_dir / "artifacts", engine=engine,
            seed=derive_seed_u31({**recipe["seed_input"], "source_sha256": source_hash}),
            stem="subject-cutout", overwrite=True,
        )
        artifacts = [self._artifact("subject_cutout", composed.image_path, output_dir, composed)]
        artifacts.append(self._artifact("manifest", composed.metadata_path, output_dir, composed))
        for svg in composed.svg_paths:
            artifacts.append(self._artifact("cutout_svg", svg, output_dir, composed))
        return self._ok_report(job, source_hash, started, artifacts, cut_profile, mask_source, composed.resolved_medium_engine)

    def _ok_report(
        self,
        job: Mapping[str, Any],
        source_hash: str,
        started: float,
        artifacts: list[dict[str, Any]],
        cut_profile: str,
        mask_source: str,
        medium_engine: str | None,
    ) -> dict[str, Any]:
        return {
            "status": "ok", "job_id": job["job_id"], "op": job["op"], "worker_version": __version__,
            "source_sha256": source_hash,
            "runtime": {
                "python_version": platform.python_version(), "resolved_cut_profile": cut_profile,
                "resolved_mask_source": mask_source, "resolved_medium_engine": medium_engine,
                "vmhwm_mib": _vmhwm_mib(), "duration_ms": int((time.monotonic() - started) * 1000),
            },
            "artifacts": artifacts, "failure": None,
        }

    @staticmethod
    def _artifact(kind: str, path: Path, output_dir: Path, composed: CompositionResult | None = None) -> dict[str, Any]:
        result: dict[str, Any] = {
            "kind": kind, "rel_path": path.relative_to(output_dir).as_posix(),
            "sha256": sha256_file(path), "bytes": path.stat().st_size,
        }
        if path.suffix.lower() == ".png":
            with Image.open(path) as image:
                result["width"], result["height"] = image.size
        if composed is not None:
            result["trim_box"] = list(composed.trim_box)
            result["resolved_matte_color"] = composed.resolved_matte_color
        return result


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Execute one staged S/NC photo-treatment job")
    parser.add_argument("--work-dir", type=Path, default=Path(os.environ.get("PHOTO_WORKER_WORK_DIR", "/work")))
    parser.add_argument("--output-dir", type=Path, default=Path(os.environ.get("PHOTO_WORKER_OUTPUT_DIR", "/output")))
    parser.add_argument("--wait-lock", type=float, default=0.0)
    args = parser.parse_args(argv)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    try:
        report = Worker().execute_paths(args.work_dir, args.output_dir, fail_fast=args.wait_lock <= 0, lock_timeout_s=args.wait_lock)
    except WorkerBusyError as error:
        try:
            loaded = read_json_regular(args.work_dir / "job.json", MAX_STAGED_JSON_BYTES)
            job = loaded if isinstance(loaded, dict) else {}
        except PhotoTreatmentError:
            job = {}
        report = _failure_report(job, error, time.monotonic())
        atomic_write_json(args.output_dir / "report.json", report)
    return 0 if report["status"] == "ok" else 1


if __name__ == "__main__":
    raise SystemExit(main())
