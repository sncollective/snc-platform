"""Subject-only exposure, white balance, LED taming, and print paper texture."""
from __future__ import annotations

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


def gray01(rgb_u8: np.ndarray) -> np.ndarray:
    """Return Rec.601 luminance in the closed unit interval."""
    array = rgb_u8.astype(np.float32) / 255.0
    return 0.299 * array[..., 0] + 0.587 * array[..., 1] + 0.114 * array[..., 2]


def fast_gaussian_2d(array: np.ndarray, sigma: float) -> np.ndarray:
    """Blur large fields at reduced resolution without a spatial halo base."""
    if sigma < 12.0:
        return gaussian_filter(array, sigma=sigma)
    height, width = array.shape
    downsample = min(8, max(2, int(sigma // 5.0)))
    small_size = (max(8, width // downsample), max(8, height // downsample))
    small = np.asarray(Image.fromarray(array.astype(np.float32)).resize(small_size, Image.Resampling.BILINEAR), dtype=np.float32)
    blurred = gaussian_filter(small, sigma=sigma / downsample)
    return np.asarray(Image.fromarray(blurred).resize((width, height), Image.Resampling.BILINEAR), dtype=np.float32)


def auto_tone_image(
    rgb_u8: np.ndarray,
    mask_u8: np.ndarray,
    *,
    enabled: bool = True,
    gamma_target: float = 0.46,
    tame_led: float = 0.22,
    contrast: float = 0.0,
    brightness: float = 0.0,
    led_detected: bool = False,
    protect_full_frame: bool = False,
    surviving_mask: np.ndarray | None = None,
) -> np.ndarray:
    """Tone only from subject statistics while preserving the surviving cut halo."""
    array = rgb_u8.astype(np.float32) / 255.0
    subject = mask_u8 > 90
    if subject.sum() < 16:
        subject = np.ones(mask_u8.shape, dtype=bool)
    if enabled:
        luma = gray01(rgb_u8)
        raw_median = float(np.median(luma[subject]))
        raw_p82 = float(np.percentile(luma[subject], 82))
        raw_chroma = float(((array.max(axis=2) - array.min(axis=2))[subject]).mean() * 255.0)
        led_weight = float(np.clip((raw_chroma - 56.0) / 22.0, 0.0, 1.0))
        if led_detected:
            led_weight = max(led_weight, 0.75)
        dim_weight = (
            (1.0 - led_weight)
            * float(np.clip((0.32 - raw_median) / 0.12, 0.0, 1.0))
            * float(np.clip((0.50 - raw_p82) / 0.14, 0.0, 1.0))
            * float(np.clip((54.0 - raw_chroma) / 18.0, 0.0, 1.0))
        )
        if dim_weight > 0.02:
            channel_medians = np.array([max(0.02, float(np.median(array[..., channel][subject]))) for channel in range(3)])
            gains = np.clip(channel_medians.mean() / channel_medians, 0.78, 1.28)
            gains = 1.0 + 0.60 * dim_weight * (gains - 1.0)
            array = np.clip(array * gains[None, None, :], 0.0, 1.0)
        luma = 0.299 * array[..., 0] + 0.587 * array[..., 1] + 0.114 * array[..., 2]
        effective = 0.72 * luma + 0.28 * array.max(axis=2)
        low = max(0.022, min(0.11, float(np.percentile(effective[subject], 5)) * 0.90))
        high = min(1.0, max(low + 0.30, float(np.percentile(effective[subject], 98.5)) + 0.02 + 0.02 * dim_weight))
        scaled = np.clip((effective - low) / (high - low), 0.0, 1.0)
        median = float(np.median(scaled[subject]))
        target = gamma_target * (1.0 - dim_weight) + min(gamma_target, 0.41) * dim_weight
        gamma = 1.0
        if 0.01 < median < 0.99:
            raw_gamma = float(np.clip(np.log(target) / np.log(median), 0.56, 1.25))
            p82 = float(np.percentile(scaled[subject], 82))
            headroom = float(np.clip((0.58 - p82) / 0.16, 0.0, 1.0)) if median < 0.38 else 1.0
            gamma = 1.0 - (1.0 - raw_gamma) * headroom if median < 0.38 else raw_gamma
        powered = np.power(np.clip(scaled, 1e-5, 1.0), gamma)
        toe = np.clip(scaled / 0.13, 0.0, 1.0)
        toe = toe * toe * (3.0 - 2.0 * toe)
        adjusted = scaled * 0.35 * (1.0 - toe) + powered * toe
        if dim_weight > 0.02:
            over = np.maximum(0.0, adjusted - 0.74)
            rolled = np.where(adjusted > 0.74, 0.74 + 0.18 * (1.0 - np.exp(-over / 0.18)), adjusted)
            adjusted = adjusted * (1.0 - dim_weight) + rolled * dim_weight
        ratio = np.clip(adjusted / np.maximum(effective, 0.025), 0.0, 2.55)
        array = np.clip(array * ratio[..., None], 0.0, 1.0)
        surviving = np.ones(mask_u8.shape, dtype=bool) if protect_full_frame else surviving_mask
        if surviving is not None and surviving.any():
            current_luma = 0.299 * array[..., 0] + 0.587 * array[..., 1] + 0.114 * array[..., 2]
            values = current_luma[surviving]
            if float(np.median(values)) > 0.66 or float((values > 0.78).mean()) > 0.28:
                highlight = np.clip((current_luma - 0.62) / 0.38, 0.0, 1.0)
                reduced = current_luma - 0.060 * highlight ** 1.35
                array = np.clip(array * (reduced / np.maximum(current_luma, 1e-4))[..., None], 0.0, 1.0)
        if led_weight > 0.02 and tame_led > 0:
            neutral = (0.299 * array[..., 0] + 0.587 * array[..., 1] + 0.114 * array[..., 2])[..., None]
            amount = tame_led * led_weight
            array = np.clip(array * (1.0 - amount) + neutral * amount, 0.0, 1.0)
    if abs(brightness) > 1e-4:
        array = np.clip(array + brightness, 0.0, 1.0)
    if abs(contrast) > 1e-4:
        factor = (1.0 + contrast) / max(0.15, 1.0 - contrast * 0.65)
        array = np.clip((array - 0.5) * factor + 0.5, 0.0, 1.0)
    return np.rint(array * 255.0).astype(np.uint8)


def paper_tex(
    height: int,
    width: int,
    base_rgb: np.ndarray | tuple[int, int, int],
    *,
    amp: float = 6.5,
    seed: int = 11,
) -> np.ndarray:
    """Generate deterministic fine and coarse paper variation around any stock."""
    rng = np.random.default_rng(seed)
    fine = rng.normal(0, amp, (height, width, 1)).astype(np.float32)
    coarse_shape = (max(2, height // 3), max(2, width // 3))
    coarse = gaussian_filter(rng.normal(0, amp * 0.85, coarse_shape).astype(np.float32), sigma=2.0)
    coarse = np.asarray(Image.fromarray(coarse).resize((width, height), Image.Resampling.BILINEAR))[..., None]
    base = np.asarray(base_rgb, dtype=np.float32)
    return np.clip(base[None, None, :] + fine + coarse, 0, 255).astype(np.float32)
