"""Cut-profile routing, fail-closed masks, telemetry, and deterministic packs."""
from __future__ import annotations

import hashlib
from dataclasses import asdict, dataclass, field
from typing import Any, Iterable, Sequence

import numpy as np
from PIL import Image
from scipy.ndimage import sobel

from .errors import SegmentationError
from .schema import (
    MEDIUM_IDS,
    derive_seed_u31,
    is_hard_excluded_provider,
    normalize_legacy_medium_id,
)
from .segment import MaskProvider, SubjectCandidate, SubjectPrompts


@dataclass
class PhotoTelemetry:
    """Measured photo and mask signals persisted beside each Stage-1 result."""

    width: int
    height: int
    is_bw: bool
    chroma_mean: float
    luma_median: float
    luma_iqr: float
    local_grad: float
    lighting_class: str
    led_wash: bool
    high_texture: bool
    fg_frac: float
    cut_profile_used: str
    mask_source: str
    recommend_torn_rect: bool
    auto_xerox_bias: float
    notes: list[str] = field(default_factory=list)


@dataclass
class SegmentationResult:
    """The selected active mask plus raw models and observable routing evidence."""

    mask: np.ndarray
    raw_masks: dict[str, np.ndarray]
    resolved_cut_profile: str
    mask_source: str
    telemetry: PhotoTelemetry
    candidates: list[SubjectCandidate] = field(default_factory=list)


def _foreground_fraction(mask: np.ndarray, alpha_thresh: int) -> float:
    return float(np.count_nonzero(mask > alpha_thresh) / max(1, mask.size))


def _require_near_empty(mask: np.ndarray, alpha_thresh: int) -> None:
    if _foreground_fraction(mask, alpha_thresh) < 0.01:
        raise SegmentationError(
            "MASK_NEAR_EMPTY", "Segmentation selected less than one percent of the frame",
            {"foreground_fraction": _foreground_fraction(mask, alpha_thresh), "alpha_thresh": alpha_thresh},
        )


def _require_models(masks: dict[str, np.ndarray], model_names: Sequence[str], shape: tuple[int, int]) -> None:
    missing = [name for name in model_names if name not in masks]
    if missing:
        raise SegmentationError("MASK_MISSING", "A required segmentation mask was not returned", {"models": list(missing)})
    for name in model_names:
        if masks[name].shape != shape:
            raise SegmentationError("MASK_MISSING", "A segmentation mask has incompatible dimensions", {"model_id": name})


def measure_photo_telemetry(
    rgb: np.ndarray,
    mask: np.ndarray,
    *,
    cut_profile: str,
    mask_source: str,
) -> PhotoTelemetry:
    """Measure only the surviving subject; never infer safety from filenames."""
    arr = rgb.astype(np.float32) / 255.0
    luma = 0.299 * arr[..., 0] + 0.587 * arr[..., 1] + 0.114 * arr[..., 2]
    chroma = (arr.max(axis=2) - arr.min(axis=2)) * 255.0
    foreground = mask > 80
    if not foreground.any():
        foreground = np.ones(mask.shape, dtype=bool)
    values = luma[foreground]
    median = float(np.median(values))
    iqr = float(np.percentile(values, 75) - np.percentile(values, 25))
    chroma_mean = float(chroma[foreground].mean())
    gradient = np.hypot(sobel(luma, axis=0), sobel(luma, axis=1))
    local_grad = float(gradient[foreground].mean())
    fraction = float(foreground.mean())
    dark_weight = float(np.clip((0.32 - median) / 0.14, 0.0, 1.0))
    flat_weight = float(np.clip((0.25 - iqr) / 0.10, 0.0, 1.0))
    if dark_weight >= 0.35:
        lighting = "low_light"
    elif median > 0.64:
        lighting = "bright_key"
    elif flat_weight >= 0.35:
        lighting = "soft_midtone"
    else:
        lighting = "balanced"
    led = chroma_mean > 68.0 and chroma_mean >= 8.5
    return PhotoTelemetry(
        width=rgb.shape[1], height=rgb.shape[0], is_bw=chroma_mean < 8.5,
        chroma_mean=round(chroma_mean, 2), luma_median=round(median, 4),
        luma_iqr=round(iqr, 4), local_grad=round(local_grad, 4),
        lighting_class=lighting, led_wash=led, high_texture=local_grad > 0.22,
        fg_frac=round(fraction, 5), cut_profile_used=cut_profile, mask_source=mask_source,
        recommend_torn_rect=cut_profile == "frame" or fraction < 0.11 or fraction > 0.88,
        auto_xerox_bias=round(float(np.clip(-0.03 * dark_weight + 0.052 * flat_weight, -0.035, 0.06)), 4),
    )


def align_mask(mask: np.ndarray, shape: tuple[int, int]) -> np.ndarray:
    """Align an override or cached mask to the working raster with bilinear edges."""
    array = np.asarray(mask)
    if array.ndim == 3:
        array = array[..., 0]
    if array.ndim != 2:
        raise SegmentationError("MASK_MISSING", "Mask override must be a single-channel raster")
    if array.shape == shape:
        return array.astype(np.uint8, copy=True)
    return np.array(
        Image.fromarray(array.astype(np.uint8), mode="L").resize((shape[1], shape[0]), Image.Resampling.BILINEAR),
        dtype=np.uint8,
    )


def _auto_profile(human: np.ndarray, shape: tuple[int, int]) -> str:
    area = int(np.count_nonzero(human > 32))
    sharp = float(np.count_nonzero(human > 180) / max(1, area))
    return "stage" if area >= int(shape[0] * shape[1] * 0.01) and sharp >= 0.72 else "pet"


def route_segmentation(
    image_rgb: np.ndarray,
    provider: MaskProvider,
    *,
    cut_profile: str = "auto",
    model_profile: str = "fast-union",
    segmentation_provider: str = "rembg",
    alpha_thresh: int = 56,
    mask_override: np.ndarray | None = None,
    prompts: SubjectPrompts | None = None,
    detect_candidates: bool = False,
    include_instruments: bool = False,
) -> SegmentationResult:
    """Resolve one matrix cell and fail closed on missing or near-empty masks."""
    if image_rgb.ndim != 3 or image_rgb.shape[2] != 3:
        raise SegmentationError("MASK_MISSING", "Stage-1 input must be an RGB raster")
    shape = image_rgb.shape[:2]
    if mask_override is not None:
        mask = align_mask(mask_override, shape)
        _require_near_empty(mask, alpha_thresh)
        resolved = "frame" if cut_profile == "frame" else ("stage" if cut_profile == "auto" else cut_profile)
        return SegmentationResult(
            mask, {}, resolved, "mask-override",
            measure_photo_telemetry(image_rgb, mask, cut_profile=resolved, mask_source="mask-override"),
        )
    if cut_profile == "frame":
        mask = np.full(shape, 255, dtype=np.uint8)
        return SegmentationResult(
            mask, {}, "frame", "frame",
            measure_photo_telemetry(image_rgb, mask, cut_profile="frame", mask_source="frame"),
        )

    raw: dict[str, np.ndarray] = {}
    candidates: list[SubjectCandidate] = []
    if segmentation_provider == "rembg":
        if model_profile == "fast-union":
            if cut_profile == "promo":
                names = ["u2net_human_seg"]
            elif cut_profile == "pet":
                names = ["u2net", "u2netp"]
            else:
                names = ["u2net", "u2net_human_seg", "u2netp"]
        elif model_profile == "union":
            if cut_profile == "pet":
                names = ["birefnet-general-lite"]
            elif cut_profile == "promo":
                names = ["birefnet-general-lite", "u2net_human_seg"]
            else:
                names = ["birefnet-general-lite", "u2net_human_seg", "u2net"]
        else:
            raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Unknown model profile", {"model_profile": model_profile})
        for name in names:
            if is_hard_excluded_provider(name):
                raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Route requested an excluded model")
        raw = provider.generate_masks(
            image_rgb, model_names=names,
            multiscale_human="u2net_human_seg" in names and cut_profile != "pet",
        )
        _require_models(raw, names, shape)
        resolved = _auto_profile(raw["u2net_human_seg"], shape) if cut_profile == "auto" else cut_profile
        if model_profile == "fast-union":
            if resolved == "promo":
                mask = raw["u2net_human_seg"].copy()
                source = "human-seg"
            elif resolved == "pet":
                mask = np.maximum(raw["u2net"], raw["u2netp"])
                source = "u2net-pet"
            else:
                mask = np.maximum.reduce([raw["u2net"], raw["u2net_human_seg"], raw["u2netp"]])
                source = "fast-union"
        else:
            if resolved == "pet":
                mask = raw["birefnet-general-lite"].copy()
                source = "birefnet-pet"
            elif resolved == "promo":
                mask = np.maximum(raw["birefnet-general-lite"], raw["u2net_human_seg"])
                source = "union"
            else:
                mask = np.maximum.reduce([raw["birefnet-general-lite"], raw["u2net_human_seg"], raw["u2net"]])
                source = "union"
    elif segmentation_provider == "detector-first":
        candidates = provider.detect_candidates(image_rgb, include_instruments=include_instruments)
        resolved = cut_profile
        if resolved == "auto":
            labels = {candidate.label for candidate in candidates}
            resolved = "pet" if labels and labels <= {"cat", "dog", "bird"} else "stage"
        allowed = {
            "promo": {"person"}, "pet": {"cat", "dog", "bird"},
            "stage": {"person", "cat", "dog", "bird", "guitar", "drum", "cymbal", "drumstick"},
        }[resolved]
        selected = [candidate for candidate in candidates if candidate.label in allowed and candidate.default_selected]
        if not selected:
            raise SegmentationError(
                "MASK_MISSING", "Detector returned no boxes compatible with the requested cut profile",
                {"cut_profile": resolved, "labels": [candidate.label for candidate in candidates]},
            )
        supplied = prompts or SubjectPrompts()
        include_boxes = supplied.include_boxes or tuple(candidate.bbox_xyxy for candidate in selected)
        mask = provider.segment_from_prompts(image_rgb, prompts=SubjectPrompts(
            include_boxes=include_boxes, exclude_boxes=supplied.exclude_boxes,
            positive_points=supplied.positive_points, negative_points=supplied.negative_points,
        ))
        raw = {"detector-first": mask}
        source = "detector-first"
    else:
        raise SegmentationError("PROFILE_MODEL_UNAVAILABLE", "Unknown segmentation provider", {"provider": segmentation_provider})
    if detect_candidates and not candidates:
        candidates = provider.detect_candidates(image_rgb, include_instruments=include_instruments)
    _require_near_empty(mask, alpha_thresh)
    telemetry = measure_photo_telemetry(image_rgb, mask, cut_profile=resolved, mask_source=source)
    return SegmentationResult(mask, raw, resolved, source, telemetry, candidates)


def filter_mediums(mediums: Iterable[str], skip_mediums: Iterable[str] = ()) -> list[str]:
    """Apply one canonical skip filter to explicit lists and every pack/preset."""
    skipped = {normalize_legacy_medium_id(value.strip().lower()) for value in skip_mediums if value.strip()}
    unknown = skipped - set(MEDIUM_IDS)
    if unknown:
        raise ValueError(f"Unknown skipped mediums: {', '.join(sorted(unknown))}")
    result = []
    for medium in mediums:
        canonical = normalize_legacy_medium_id(medium)
        if canonical not in MEDIUM_IDS:
            raise ValueError(f"Unknown medium: {medium}")
        if canonical not in skipped and canonical not in result:
            result.append(canonical)
    return result


def pack_mediums(pack: str, *, is_bw: bool = False, led_wash: bool = False) -> list[str]:
    """Expand a preset without embedding any band-specific palette identity."""
    packs = {
        "shoebox": list(MEDIUM_IDS),
        "web-safe": ["xerox-flyer", "sunprint", "brand-photo"],
        "bw-only": ["bw-zine", "bw-newsprint", "xerox-flyer"],
        "riso-spread": ["riso-poster", "riso-2drum", "sunprint", "xerox-flyer"],
        "all": list(MEDIUM_IDS),
    }
    if pack not in packs:
        raise ValueError(f"Unknown medium pack: {pack}")
    result = packs[pack]
    if is_bw:
        result = [medium for medium in result if medium not in {"palette-screenprint", "cmyk-newsprint", "brand-photo"}]
    if led_wash:
        result = [medium for medium in result if medium != "brand-photo"]
    return result


def seed_for_variant(user_seed: int, source_sha256: str, canonical_variant_key: str) -> int:
    """Derive an order-invariant seed from source content and variant identity."""
    return derive_seed_u31({
        "user_seed": user_seed, "source_sha256": source_sha256,
        "canonical_variant_key": canonical_variant_key,
    })


def stable_source_digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def telemetry_dict(telemetry: PhotoTelemetry) -> dict[str, Any]:
    return asdict(telemetry)
