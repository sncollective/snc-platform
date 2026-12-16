"""Shared synthetic palettes and images; no external model or native binary."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

FIXTURES = Path(__file__).parent / "fixtures"


def color(hex_value: str) -> dict[str, Any]:
    channels = [int(hex_value[index:index + 2], 16) for index in (1, 3, 5)]
    return {"$type": "color", "$value": {"colorSpace": "srgb", "components": [channel / 255 for channel in channels], "hex": hex_value}}


def make_palette() -> dict[str, Any]:
    roles = ["xerox-stock", "riso-ink", "sunprint-ink", "matte", "screenprint", "paper-box"]
    return {
        "schema": "snc.band-palette/v1", "id": "synthetic-test-band", "label": "Synthetic <Test> Band",
        "tokens": {"ink": {"primary": color("#17202A")}, "paper": {"stock": color("#F2E8D5"), "pulp": color("#FFF8E7")}},
        "swatches": [
            {"id": "river", "label": "River", **color("#28648C"), "$extensions": {"snc.print": {"roles": roles}}},
            {"id": "coral", "label": "Coral", **color("#C65D45"), "$extensions": {"snc.print": {"roles": roles}}},
            {"id": "gold", "label": "Gold", **color("#D5A02E"), "$extensions": {"snc.print": {"roles": roles}}},
        ],
        "bindings": {"grade": {"shadow": "river", "highlight": "paper.stock"}, "screenprint": {"stops": ["ink.primary", "river", "coral", "gold", "paper.stock"]}},
    }


def make_recipe(**overrides: Any) -> dict[str, Any]:
    recipe = {
        "schema": "snc.look-recipe/v1", "recipe_id": "synthetic-proof", "tier": "print_promo_hero",
        "max_px": 256, "model_profile": "fast-union", "segmentation_provider": "rembg", "cut_profile": "stage",
        "medium": "brand-photo", "medium_color": "auto", "medium_engine": "numpy", "cut_mode": "scissor",
        "matte_mode": "none", "matte_color": "auto", "emit_svg": False,
        "seed_input": {"user_seed": 42, "source_sha256": "ab" * 32, "canonical_variant_key": "synthetic-proof"},
        "dials": {"grow": 4, "snip": 6, "spread": 4, "pulp_offset": 0, "matte_pad": 8, "period": 3.5},
        "palette": make_palette(),
    }
    for key, value in overrides.items():
        if key == "dials":
            recipe["dials"] = {**recipe["dials"], **value}
        else:
            recipe[key] = value
    return recipe


def synthetic_photo(index: int, size: tuple[int, int] = (40, 32)) -> tuple[np.ndarray, np.ndarray]:
    width, height = size
    yy, xx = np.mgrid[:height, :width]
    rgb = np.zeros((height, width, 3), dtype=np.uint8)
    rgb[..., 0] = np.clip(35 + xx * 4 + index * 13, 0, 255)
    rgb[..., 1] = np.clip(45 + yy * 5 + index * 7, 0, 255)
    rgb[..., 2] = np.clip(70 + (xx + yy) * 2, 0, 255)
    subject = ((xx - width * 0.5) / (width * 0.30)) ** 2 + ((yy - height * 0.52) / (height * 0.38)) ** 2 <= 1
    rgb[subject] = np.clip(rgb[subject].astype(int) + np.array([45, 30, -15]), 0, 255)
    mask = np.where(subject, 255, 0).astype(np.uint8)
    return rgb, mask


def write_png(path: Path, array: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(array).save(path)


def load_fixture(index: int) -> tuple[np.ndarray, np.ndarray]:
    with Image.open(FIXTURES / f"photo-{index}-rgb.png") as image:
        rgb = np.asarray(image.convert("RGB"), dtype=np.uint8)
    with Image.open(FIXTURES / f"photo-{index}-mask.png") as image:
        mask = np.asarray(image.convert("L"), dtype=np.uint8)
    return rgb.copy(), mask.copy()


def ssim(expected: np.ndarray, actual: np.ndarray) -> float:
    """Global deterministic SSIM on luminance, sufficient for exact goldens."""
    a = expected.astype(np.float64) / 255.0
    b = actual.astype(np.float64) / 255.0
    if a.ndim == 3:
        a = a[..., :3].mean(axis=2)
        b = b[..., :3].mean(axis=2)
    c1, c2 = 0.01 ** 2, 0.03 ** 2
    mu_a, mu_b = a.mean(), b.mean()
    variance_a, variance_b = a.var(), b.var()
    covariance = ((a - mu_a) * (b - mu_b)).mean()
    return float(((2 * mu_a * mu_b + c1) * (2 * covariance + c2)) / ((mu_a ** 2 + mu_b ** 2 + c1) * (variance_a + variance_b + c2)))


def mae(expected: np.ndarray, actual: np.ndarray) -> float:
    return float(np.abs(expected.astype(np.float64) - actual.astype(np.float64)).mean() / 255.0)


def alpha_iou(expected: np.ndarray, actual: np.ndarray) -> float:
    a = expected[..., 3] > 127 if expected.ndim == 3 else expected > 127
    b = actual[..., 3] > 127 if actual.ndim == 3 else actual > 127
    return float((a & b).sum() / max(1, (a | b).sum()))
