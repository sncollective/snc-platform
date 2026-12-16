"""Pluggable Stage-1 providers with hash-pinned, short-lived ONNX subprocesses."""
from __future__ import annotations

import argparse
import gc
import hashlib
import json
import math
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
from dataclasses import asdict, dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Protocol, Sequence, runtime_checkable

import numpy as np
from PIL import Image

from .errors import HardExcludedProviderError, ImageIngestError, SegmentationError
from .io_safe import atomic_save_image, atomic_write_json, decode_image_safe, read_json_regular, read_regular_bounded, resolve_confined_path
from .schema import is_hard_excluded_provider

STAGE1_TIMEOUT_S = 90.0
MAX_DIAGNOSTIC_BYTES = 64 * 1024
RF_DETR_MODEL = "rf-detr-base"
OWL_MODEL = "owlv2-base-patch16-ensemble"
SAM_MODEL = "sam2.1-hiera-tiny"
VITMATTE_MODEL = "vitmatte-small"


@dataclass(frozen=True)
class SubjectCandidate:
    """One detector-proposed subject or attached instrument."""

    id: str
    label: str
    score: float
    bbox_xyxy: tuple[float, float, float, float]
    default_selected: bool


@dataclass(frozen=True)
class SubjectPrompts:
    """Optional human selections forwarded to a prompted segmenter."""

    include_boxes: tuple[tuple[float, float, float, float], ...] = ()
    exclude_boxes: tuple[tuple[float, float, float, float], ...] = ()
    positive_points: tuple[tuple[float, float], ...] = ()
    negative_points: tuple[tuple[float, float], ...] = ()

    @classmethod
    def from_value(cls, value: Any) -> "SubjectPrompts":
        if value is None:
            return cls()
        if not isinstance(value, dict):
            raise SegmentationError("MASK_MISSING", "Subject prompts must be an object")
        allowed = {"include_boxes", "exclude_boxes", "positive_points", "negative_points"}
        if set(value) - allowed:
            raise SegmentationError("MASK_MISSING", "Subject prompts contain unknown fields")
        def boxes(name: str) -> tuple[tuple[float, float, float, float], ...]:
            raw = value.get(name, [])
            if not isinstance(raw, list):
                raise SegmentationError("MASK_MISSING", f"{name} must be a list")
            result = []
            for box in raw:
                if not isinstance(box, (list, tuple)) or len(box) != 4:
                    raise SegmentationError("MASK_MISSING", f"{name} entries must have four coordinates")
                coords = tuple(float(v) for v in box)
                if not all(math.isfinite(v) for v in coords) or coords[2] <= coords[0] or coords[3] <= coords[1]:
                    raise SegmentationError("MASK_MISSING", f"{name} contains an invalid box")
                result.append(coords)
            return tuple(result)
        def points(name: str) -> tuple[tuple[float, float], ...]:
            raw = value.get(name, [])
            if not isinstance(raw, list):
                raise SegmentationError("MASK_MISSING", f"{name} must be a list")
            result = []
            for point in raw:
                if not isinstance(point, (list, tuple)) or len(point) != 2:
                    raise SegmentationError("MASK_MISSING", f"{name} entries must have two coordinates")
                coords = (float(point[0]), float(point[1]))
                if not all(math.isfinite(v) for v in coords):
                    raise SegmentationError("MASK_MISSING", f"{name} contains an invalid point")
                result.append(coords)
            return tuple(result)
        return cls(boxes("include_boxes"), boxes("exclude_boxes"), points("positive_points"), points("negative_points"))


@runtime_checkable
class MaskProvider(Protocol):
    """Provider seam used by both real ONNX workers and deterministic CI."""

    def generate_masks(
        self, image_rgb: np.ndarray, *, model_names: Sequence[str], multiscale_human: bool = False,
    ) -> dict[str, np.ndarray]: ...

    def detect_candidates(self, image_rgb: np.ndarray, *, include_instruments: bool = False) -> list[SubjectCandidate]: ...

    def segment_from_prompts(self, image_rgb: np.ndarray, *, prompts: SubjectPrompts) -> np.ndarray: ...


class WeightManifest:
    """Read-only model inventory that pins identity, digest, and license evidence."""

    def __init__(self, path: Path, model_root: Path | None = None) -> None:
        self.path = path
        self.model_root = (model_root or path.parent).resolve()
        try:
            raw = read_json_regular(path, 2 * 1024 * 1024)
        except ImageIngestError as error:
            raise SegmentationError("MODEL_HASH_MISMATCH", "Model manifest is missing, unsafe, or invalid") from error
        entries = raw.get("models") if isinstance(raw, dict) else raw
        if not isinstance(entries, list):
            raise SegmentationError("MODEL_HASH_MISMATCH", "Model manifest must contain a models list")
        self.entries: dict[str, dict[str, Any]] = {}
        for entry in entries:
            if not isinstance(entry, dict) or not isinstance(entry.get("model_id"), str):
                raise SegmentationError("MODEL_HASH_MISMATCH", "Model manifest entry is invalid")
            required = ("filename", "sha256", "license", "dataset_terms_ref")
            if any(not isinstance(entry.get(field), str) or not entry[field] for field in required):
                raise SegmentationError("MODEL_HASH_MISMATCH", "Model manifest entry lacks license or hash evidence", {"model_id": entry["model_id"]})
            if not re.fullmatch(r"[a-f0-9]{64}", entry["sha256"]):
                raise SegmentationError("MODEL_HASH_MISMATCH", "Model digest is malformed", {"model_id": entry["model_id"]})
            if entry["model_id"] in self.entries:
                raise SegmentationError("MODEL_HASH_MISMATCH", "Duplicate model manifest identity")
            self.entries[entry["model_id"]] = entry

    @property
    def model_ids(self) -> tuple[str, ...]:
        return tuple(self.entries)

    def verify(self, model_id: str) -> Path:
        """Return a weight path only after a complete streaming SHA-256 match."""
        if is_hard_excluded_provider(model_id):
            raise HardExcludedProviderError(model_id)
        entry = self.entries.get(model_id)
        if entry is None:
            raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Model is not pinned in the weight manifest", {"model_id": model_id})
        try:
            path = resolve_confined_path(self.model_root, entry["filename"])
        except ImageIngestError as error:
            raise SegmentationError("MODEL_HASH_MISMATCH", "Pinned model weight path is unsafe", {"model_id": model_id}) from error
        try:
            descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
        except OSError as error:
            raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Pinned model weight is unavailable", {"model_id": model_id}) from error
        digest = hashlib.sha256()
        try:
            while True:
                chunk = os.read(descriptor, 1024 * 1024)
                if not chunk:
                    break
                digest.update(chunk)
        finally:
            os.close(descriptor)
        if digest.hexdigest() != entry["sha256"]:
            raise SegmentationError("MODEL_HASH_MISMATCH", "Model weight digest does not match its manifest", {"model_id": model_id})
        return path


class FakeMaskProvider:
    """Deterministic weight-free provider used by unit and golden suites."""

    def __init__(
        self,
        *,
        masks: dict[str, np.ndarray] | None = None,
        available_models: Sequence[str] = (
            "u2net", "u2net_human_seg", "u2netp", "birefnet-general-lite", RF_DETR_MODEL, SAM_MODEL,
        ),
        candidates: list[SubjectCandidate] | None = None,
        prompted_mask: np.ndarray | None = None,
    ) -> None:
        self.masks = masks or {}
        self.available_models = set(available_models)
        self.candidates = candidates
        self.prompted_mask = prompted_mask
        self.calls: list[dict[str, Any]] = []
        self.prompt_calls: list[SubjectPrompts] = []

    @staticmethod
    def _default_mask(shape: tuple[int, int, int]) -> np.ndarray:
        height, width = shape[:2]
        yy, xx = np.mgrid[:height, :width]
        mask = ((xx - width / 2) / max(1.0, width * 0.36)) ** 2 + ((yy - height / 2) / max(1.0, height * 0.40)) ** 2 <= 1
        return np.where(mask, 255, 0).astype(np.uint8)

    def generate_masks(
        self, image_rgb: np.ndarray, *, model_names: Sequence[str], multiscale_human: bool = False,
    ) -> dict[str, np.ndarray]:
        self.calls.append({"model_names": tuple(model_names), "multiscale_human": multiscale_human})
        result: dict[str, np.ndarray] = {}
        for name in model_names:
            if is_hard_excluded_provider(name):
                raise HardExcludedProviderError(name)
            if name not in self.available_models:
                raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Fake model is unavailable", {"model_id": name})
            mask = self.masks.get(name)
            if mask is None:
                mask = self._default_mask(image_rgb.shape)
            if mask.shape != image_rgb.shape[:2]:
                raise SegmentationError("MASK_MISSING", "Fake mask shape does not match the source", {"model_id": name})
            result[name] = np.asarray(mask, dtype=np.uint8).copy()
        return result

    def detect_candidates(self, image_rgb: np.ndarray, *, include_instruments: bool = False) -> list[SubjectCandidate]:
        self.calls.append({"detect_candidates": True, "include_instruments": include_instruments})
        if self.candidates is not None:
            return list(self.candidates)
        height, width = image_rgb.shape[:2]
        return [SubjectCandidate("subject-1", "person", 1.0, (width * 0.2, height * 0.1, width * 0.8, height * 0.9), True)]

    def segment_from_prompts(self, image_rgb: np.ndarray, *, prompts: SubjectPrompts) -> np.ndarray:
        self.prompt_calls.append(prompts)
        if self.prompted_mask is not None:
            return self.prompted_mask.copy()
        if prompts.include_boxes:
            mask = np.zeros(image_rgb.shape[:2], dtype=np.uint8)
            for x0, y0, x1, y1 in prompts.include_boxes:
                mask[max(0, int(y0)):min(mask.shape[0], int(y1)), max(0, int(x0)):min(mask.shape[1], int(x1))] = 255
            return mask
        return self._default_mask(image_rgb.shape)


def _diagnostic(path: Path) -> str:
    try:
        data = read_regular_bounded(path, MAX_DIAGNOSTIC_BYTES)
        return " ".join(data.decode("utf-8", errors="replace").replace("\x00", " ").split())[:4096]
    except Exception:
        return ""


def _run_stage1_child(config: dict[str, Any], image_rgb: np.ndarray, timeout_s: float) -> Path:
    """Run inference in a fresh process so native arenas return RSS to the OS."""
    root = Path(tempfile.mkdtemp(prefix="photo-stage1-"))
    # Keep the TemporaryDirectory alive in the result path until the caller reads it.
    atomic_save_image(root / "input.png", Image.fromarray(image_rgb, mode="RGB"), format="PNG")
    atomic_write_json(root / "request.json", config)
    stdout_path = root / "stdout.log"
    stderr_path = root / "stderr.log"
    command = [sys.executable, "-m", "snc_photo_treatment.segment", "--stage1-child", str(root)]
    with stdout_path.open("wb") as stdout, stderr_path.open("wb") as stderr:
        try:
            child = subprocess.Popen(
                command, stdin=subprocess.DEVNULL, stdout=stdout, stderr=stderr,
                close_fds=True, start_new_session=True,
            )
            try:
                code = child.wait(timeout=timeout_s)
            except subprocess.TimeoutExpired:
                os.killpg(child.pid, signal.SIGKILL)
                child.wait()
                shutil.rmtree(root, ignore_errors=True)
                raise SegmentationError("SEGMENTATION_SUBPROCESS_FAILED", "Stage-1 inference exceeded its timeout")
        except OSError as error:
            shutil.rmtree(root, ignore_errors=True)
            raise SegmentationError("SEGMENTATION_SUBPROCESS_FAILED", "Stage-1 subprocess could not start") from error
    if code != 0:
        detail = _diagnostic(stderr_path)
        shutil.rmtree(root, ignore_errors=True)
        raise SegmentationError("SEGMENTATION_SUBPROCESS_FAILED", "Stage-1 inference subprocess failed", {"diagnostic": detail})
    if stdout_path.stat().st_size > MAX_DIAGNOSTIC_BYTES or stderr_path.stat().st_size > MAX_DIAGNOSTIC_BYTES:
        shutil.rmtree(root, ignore_errors=True)
        raise SegmentationError("SEGMENTATION_SUBPROCESS_FAILED", "Stage-1 diagnostics exceeded their bound")
    return root


class RembgSubprocessProvider:
    """Run pinned rembg models in a disposable child, never in the render process."""

    def __init__(self, *, manifest: WeightManifest, timeout_s: float = STAGE1_TIMEOUT_S) -> None:
        self.manifest = manifest
        self.timeout_s = timeout_s

    def generate_masks(
        self, image_rgb: np.ndarray, *, model_names: Sequence[str], multiscale_human: bool = False,
    ) -> dict[str, np.ndarray]:
        for name in model_names:
            if is_hard_excluded_provider(name):
                raise HardExcludedProviderError(name)
            self.manifest.verify(name)
        root = _run_stage1_child({
            "provider": "rembg", "model_names": list(model_names), "multiscale_human": multiscale_human,
            "model_root": str(self.manifest.model_root),
        }, image_rgb, self.timeout_s)
        result: dict[str, np.ndarray] = {}
        try:
            for index, name in enumerate(model_names):
                with Image.open(root / f"mask-{index}.png") as mask_image:
                    result[name] = np.array(mask_image.convert("L"), dtype=np.uint8)
            return result
        except (OSError, ImageIngestError) as error:
            raise SegmentationError("MASK_MISSING", "Stage-1 subprocess did not return every mask") from error
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def detect_candidates(self, image_rgb: np.ndarray, *, include_instruments: bool = False) -> list[SubjectCandidate]:
        raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Candidate detection requires detector-first")

    def segment_from_prompts(self, image_rgb: np.ndarray, *, prompts: SubjectPrompts) -> np.ndarray:
        raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Prompted segmentation requires detector-first")


def _new_ort_session(path: Path) -> Any:
    import onnxruntime as ort
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    options.enable_cpu_mem_arena = False
    options.enable_mem_pattern = False
    return ort.InferenceSession(str(path), sess_options=options, providers=["CPUExecutionProvider"])


def _rembg_child(root: Path, request: dict[str, Any]) -> None:
    os.environ["U2NET_HOME"] = request["model_root"]
    from rembg import new_session, remove
    with Image.open(root / "input.png") as source:
        image = source.convert("RGB")
    windows = ((0.0, 0.04, 0.62, 0.68), (0.19, 0.04, 0.81, 0.68), (0.38, 0.04, 1.0, 0.68), (0.15, 0.22, 0.85, 0.90))
    for index, name in enumerate(request["model_names"]):
        session = new_session(name, providers=["CPUExecutionProvider"], sess_options=_new_ort_options())
        mask_image = remove(image, session=session, only_mask=True).convert("L")
        mask = np.array(mask_image, dtype=np.uint8)
        if name == "u2net_human_seg" and request.get("multiscale_human"):
            width, height = image.size
            for xf0, yf0, xf1, yf1 in windows:
                box = (int(width * xf0), int(height * yf0), int(width * xf1), int(height * yf1))
                if box[2] - box[0] < 96 or box[3] - box[1] < 96:
                    continue
                crop_mask = remove(image.crop(box), session=session, only_mask=True).convert("L")
                crop = np.array(crop_mask, dtype=np.uint8)
                target = mask[box[1]:box[3], box[0]:box[2]]
                np.maximum(target, np.where(crop >= 195, crop, 0), out=target)
        atomic_save_image(root / f"mask-{index}.png", Image.fromarray(mask, mode="L"), format="PNG")
        del session
        gc.collect()


def _new_ort_options() -> Any:
    import onnxruntime as ort
    options = ort.SessionOptions()
    options.intra_op_num_threads = 4
    options.inter_op_num_threads = 1
    options.enable_cpu_mem_arena = False
    options.enable_mem_pattern = False
    return options


# CLIP's byte-level BPE is implemented here to keep detector-first free of
# transformers and torch. Vocabulary and merge files are explicit model inputs.
def _bytes_to_unicode() -> dict[int, str]:
    values = list(range(ord("!"), ord("~") + 1)) + list(range(ord("¡"), ord("¬") + 1)) + list(range(ord("®"), ord("ÿ") + 1))
    chars = values.copy()
    extra = 0
    for value in range(256):
        if value not in values:
            values.append(value)
            chars.append(256 + extra)
            extra += 1
    return dict(zip(values, [chr(value) for value in chars]))


def _bpe_pairs(symbols: Sequence[str]) -> set[tuple[str, str]]:
    return set(zip(symbols, symbols[1:]))


@lru_cache(maxsize=8)
def _clip_tables(vocab_path: str, merges_path: str) -> tuple[dict[str, int], dict[tuple[str, str], int], dict[int, str]]:
    vocabulary = json.loads(Path(vocab_path).read_text(encoding="utf-8"))
    lines = Path(merges_path).read_text(encoding="utf-8").splitlines()[1:]
    merges = {tuple(line.split()): rank for rank, line in enumerate(lines) if len(line.split()) == 2}
    return vocabulary, merges, _bytes_to_unicode()


def tokenize_clip(text: str, vocab_path: Path, merges_path: Path, *, context_length: int = 16) -> list[int]:
    """Tokenize one open-vocabulary prompt into CLIP's fixed token vector."""
    vocabulary, merges, byte_chars = _clip_tables(str(vocab_path), str(merges_path))
    start = vocabulary.get("<|startoftext|>", 49406)
    end = vocabulary.get("<|endoftext|>", 49407)
    tokens = [start]
    for word in re.findall(r"[a-z0-9]+|[^a-z0-9\s]", text.lower()):
        encoded = "".join(byte_chars[value] for value in word.encode("utf-8"))
        characters = list(encoded)
        symbols = characters[:-1] + [characters[-1] + "</w>"]
        while len(symbols) > 1:
            pairs = _bpe_pairs(symbols)
            ranked = [(merges[pair], pair) for pair in pairs if pair in merges]
            if not ranked:
                break
            _, best = min(ranked, key=lambda item: item[0])
            merged: list[str] = []
            index = 0
            while index < len(symbols):
                if index + 1 < len(symbols) and (symbols[index], symbols[index + 1]) == best:
                    merged.append(symbols[index] + symbols[index + 1])
                    index += 2
                else:
                    merged.append(symbols[index])
                    index += 1
            symbols = merged
        for symbol in symbols:
            if symbol in vocabulary:
                tokens.append(vocabulary[symbol])
            elif symbol[:-5] in vocabulary:
                tokens.append(vocabulary[symbol[:-5]])
    tokens.append(end)
    tokens = tokens[:context_length]
    tokens.extend([0] * (context_length - len(tokens)))
    return tokens


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - logits.max(axis=-1, keepdims=True)
    exp = np.exp(shifted)
    return exp / np.maximum(exp.sum(axis=-1, keepdims=True), 1e-9)


def _decode_detector_outputs(outputs: list[np.ndarray], width: int, height: int) -> list[SubjectCandidate]:
    boxes = next((value for value in outputs if value.ndim == 3 and value.shape[-1] == 4), None)
    logits = next((value for value in outputs if value.ndim == 3 and value.shape[-1] > 4), None)
    if boxes is None or logits is None:
        return []
    boxes = boxes[0]
    probabilities = _softmax(logits[0]) if logits[0].shape[-1] > 1 else 1 / (1 + np.exp(-logits[0]))
    labels = probabilities.argmax(axis=-1)
    scores = probabilities.max(axis=-1)
    coco = {1: "person", 14: "bird", 15: "cat", 16: "dog"}
    result = []
    for index, (box, label, score) in enumerate(zip(boxes, labels, scores)):
        if float(score) < 0.25:
            continue
        cx, cy, bw, bh = [float(value) for value in box]
        if max(abs(cx), abs(cy), abs(bw), abs(bh)) <= 2.0:
            cx, cy, bw, bh = cx * width, cy * height, bw * width, bh * height
        x0, y0 = max(0.0, cx - bw / 2), max(0.0, cy - bh / 2)
        x1, y1 = min(float(width), cx + bw / 2), min(float(height), cy + bh / 2)
        if x1 <= x0 or y1 <= y0:
            continue
        result.append(SubjectCandidate(f"candidate-{index}", coco.get(int(label), str(label)), float(score), (x0, y0, x1, y1), int(label) in coco))
    return result


class DetectorFirstSubprocessProvider:
    """O5-gated RF-DETR/OWLv2 detector and SAM 2.1 prompted-mask provider."""

    def __init__(self, *, manifest: WeightManifest, timeout_s: float = STAGE1_TIMEOUT_S) -> None:
        self.manifest = manifest
        self.timeout_s = timeout_s

    def detect_candidates(self, image_rgb: np.ndarray, *, include_instruments: bool = False) -> list[SubjectCandidate]:
        models = [RF_DETR_MODEL, *([OWL_MODEL] if include_instruments else [])]
        paths = {name: self.manifest.verify(name) for name in models}
        root = _run_stage1_child({
            "provider": "detector-first", "operation": "detect", "include_instruments": include_instruments,
            "weights": {name: str(path) for name, path in paths.items()},
            "model_root": str(self.manifest.model_root),
        }, image_rgb, self.timeout_s)
        try:
            raw = read_json_regular(root / "candidates.json", 1024 * 1024)
            return [SubjectCandidate(**{**entry, "bbox_xyxy": tuple(entry["bbox_xyxy"])}) for entry in raw]
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def segment_from_prompts(self, image_rgb: np.ndarray, *, prompts: SubjectPrompts) -> np.ndarray:
        weight = self.manifest.verify(SAM_MODEL)
        weights = {SAM_MODEL: str(weight)}
        for component in ("encoder", "decoder"):
            model_id = f"{SAM_MODEL}-{component}"
            if model_id in self.manifest.entries:
                weights[model_id] = str(self.manifest.verify(model_id))
        root = _run_stage1_child({
            "provider": "detector-first", "operation": "segment", "weights": weights,
            "prompts": asdict(prompts),
        }, image_rgb, self.timeout_s)
        try:
            with Image.open(root / "mask.png") as mask_image:
                return np.array(mask_image.convert("L"), dtype=np.uint8)
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def generate_masks(
        self, image_rgb: np.ndarray, *, model_names: Sequence[str], multiscale_human: bool = False,
    ) -> dict[str, np.ndarray]:
        for name in model_names:
            if is_hard_excluded_provider(name):
                raise HardExcludedProviderError(name)
        candidates = self.detect_candidates(image_rgb, include_instruments=True)
        prompts = SubjectPrompts(include_boxes=tuple(candidate.bbox_xyxy for candidate in candidates if candidate.default_selected))
        return {"detector-first": self.segment_from_prompts(image_rgb, prompts=prompts)}


def _detector_child(root: Path, request: dict[str, Any]) -> None:
    with Image.open(root / "input.png") as source:
        image = source.convert("RGB")
    array = np.asarray(image, dtype=np.uint8)
    height, width = array.shape[:2]
    if request["operation"] == "detect":
        resized = image.resize((560, 560), Image.Resampling.BILINEAR)
        tensor = np.asarray(resized, dtype=np.float32) / 255.0
        tensor = (tensor - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array([0.229, 0.224, 0.225], dtype=np.float32)
        tensor = tensor.transpose(2, 0, 1)[None]
        session = _new_ort_session(Path(request["weights"][RF_DETR_MODEL]))
        input_name = session.get_inputs()[0].name
        candidates = _decode_detector_outputs(session.run(None, {input_name: tensor}), width, height)
        if request.get("include_instruments"):
            # OWLv2 exports vary in input names but share CLIP token and box outputs.
            owl = _new_ort_session(Path(request["weights"][OWL_MODEL]))
            input_map = {item.name: tensor for item in owl.get_inputs() if "pixel" in item.name or "image" in item.name}
            labels = ("guitar", "drum", "cymbal", "drumstick")
            vocab = Path(request["model_root"]) / "owlv2-vocab.json"
            merges = Path(request["model_root"]) / "owlv2-merges.txt"
            token_rows = np.array([tokenize_clip(label, vocab, merges) for label in labels], dtype=np.int64)
            for item in owl.get_inputs():
                if "input_ids" in item.name:
                    input_map[item.name] = token_rows
            if input_map:
                for offset, candidate in enumerate(_decode_detector_outputs(owl.run(None, input_map), width, height)):
                    label = labels[min(int(candidate.label) if candidate.label.isdigit() else 0, len(labels) - 1)]
                    candidates.append(SubjectCandidate(f"instrument-{offset}", label, candidate.score, candidate.bbox_xyxy, True))
        atomic_write_json(root / "candidates.json", [asdict(candidate) for candidate in candidates])
        return
    prompts = SubjectPrompts.from_value(request["prompts"])
    # SAM exports use either a single prompted ONNX graph or a separate image
    # encoder and prompt decoder. Both forms receive normalized box/point prompts.
    encoder_id, decoder_id = f"{SAM_MODEL}-encoder", f"{SAM_MODEL}-decoder"
    embedding: np.ndarray | None = None
    if encoder_id in request["weights"] and decoder_id in request["weights"]:
        encoder = _new_ort_session(Path(request["weights"][encoder_id]))
        session = _new_ort_session(Path(request["weights"][decoder_id]))
    else:
        encoder = None
        session = _new_ort_session(Path(request["weights"][SAM_MODEL]))
    resized = image.resize((1024, 1024), Image.Resampling.BILINEAR)
    tensor = np.asarray(resized, dtype=np.float32) / 255.0
    tensor = (tensor - np.array([0.485, 0.456, 0.406], dtype=np.float32)) / np.array([0.229, 0.224, 0.225], dtype=np.float32)
    tensor = tensor.transpose(2, 0, 1)[None]
    if encoder is not None:
        encoder_inputs = {item.name: tensor for item in encoder.get_inputs()}
        embedding = encoder.run(None, encoder_inputs)[0]
        del encoder
        gc.collect()
    boxes = np.array(prompts.include_boxes, dtype=np.float32).reshape(-1, 4)
    if boxes.size:
        boxes[:, (0, 2)] *= 1024.0 / width
        boxes[:, (1, 3)] *= 1024.0 / height
    points = np.array(prompts.positive_points + prompts.negative_points, dtype=np.float32).reshape(-1, 2)
    point_labels = [1] * len(prompts.positive_points) + [0] * len(prompts.negative_points)
    if points.size:
        points[:, 0] *= 1024.0 / width
        points[:, 1] *= 1024.0 / height
    if boxes.size:
        box_points = boxes.reshape(-1, 2, 2).reshape(-1, 2)
        points = np.concatenate([points, box_points], axis=0)
        point_labels.extend(label for _ in boxes for label in (2, 3))
    inputs: dict[str, np.ndarray] = {}
    for item in session.get_inputs():
        name = item.name.lower()
        if "embedding" in name and embedding is not None:
            inputs[item.name] = embedding
        elif "image" in name or "pixel" in name:
            inputs[item.name] = tensor
        elif "box" in name:
            inputs[item.name] = boxes[None] if len(item.shape or ()) == 3 else boxes
        elif "point_coords" in name or name == "coords":
            inputs[item.name] = points[None]
        elif "point_labels" in name or name == "labels":
            inputs[item.name] = np.array([point_labels], dtype=np.float32)
        elif "mask_input" in name or "has_mask" in name:
            inputs[item.name] = np.zeros(item.shape, dtype=np.float32) if "mask_input" in name and all(isinstance(value, int) for value in item.shape) else np.array([0], dtype=np.float32)
        elif "orig" in name and "size" in name:
            inputs[item.name] = np.array([height, width], dtype=np.float32)
    outputs = session.run(None, inputs)
    mask_output = next((output for output in outputs if output.ndim >= 2 and output.shape[-1] > 1), None)
    if mask_output is None:
        raise RuntimeError("SAM graph returned no mask raster")
    while mask_output.ndim > 2:
        mask_output = mask_output[0]
    mask_output = 1 / (1 + np.exp(-mask_output)) if mask_output.min() < 0 or mask_output.max() > 1 else mask_output
    mask_image = Image.fromarray(np.rint(np.clip(mask_output, 0, 1) * 255).astype(np.uint8), mode="L").resize((width, height), Image.Resampling.BILINEAR)
    atomic_save_image(root / "mask.png", mask_image, format="PNG")


def _stage1_child_main(root: Path) -> int:
    request = read_json_regular(root / "request.json", 1024 * 1024)
    if request["provider"] == "rembg":
        _rembg_child(root, request)
    elif request["provider"] == "detector-first":
        _detector_child(root, request)
    else:
        raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Unknown Stage-1 provider")
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument("--stage1-child", type=Path)
    args = parser.parse_args(argv)
    if args.stage1_child is None:
        return 2
    return _stage1_child_main(args.stage1_child)


if __name__ == "__main__":
    raise SystemExit(main())
