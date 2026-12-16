"""Stage-4 palette matting, composable artifacts, and streaming composition."""
from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Callable, Iterable, Iterator, Mapping, TypeVar

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt

from .cut import (
    cut_printed_sheet,
    emit_svg_assets,
    polygon_alpha_from_solid,
    ripped_pulp_from_base,
    trim_transparent_padding,
)
from .errors import ImageIngestError
from .io_safe import atomic_save_image, atomic_write_json, read_json_regular, read_regular_bounded
from .mediums import MediumEngine
from .schema import SURFACE_TIER_SPECS, ResolvedPalette, derive_seed_u31, parse_look_recipe, resolve_palette
from .tone import auto_tone_image, paper_tex


@dataclass
class CompositionResult:
    """Paths and resolved metadata for one completely rendered photo variant."""

    image_path: Path
    metadata_path: Path
    image: Image.Image
    trim_box: tuple[int, int, int, int]
    resolved_matte_color: str
    resolved_medium_engine: str
    svg_paths: tuple[Path, ...]
    manifest: dict[str, Any]


def choose_intentional_matte_color(recipe: Mapping[str, Any], palette: ResolvedPalette) -> str:
    """Use an explicit token or the selected swatch's OKLCH-derived matte pair."""
    requested = recipe.get("matte_color", "auto")
    if requested != "auto":
        return requested
    medium_color = recipe.get("medium_color", "auto")
    if medium_color != "auto" and medium_color not in ("ink.primary", "paper.stock", "paper.pulp"):
        return palette.swatch(medium_color).matte_pair
    choices = palette.for_role("matte") or palette.swatches
    if not choices:
        return "paper.stock"
    return choices[0].id


def make_torn_scrap_rgba(
    width: int,
    height: int,
    color_ref: str,
    *,
    palette: ResolvedPalette,
    scale_1k: float,
    seed: int,
    edge: str = "ripped",
) -> Image.Image:
    """Create a reusable scrap using only palette-owned stock and pulp colors."""
    body = paper_tex(height, width, palette.token_rgb(color_ref), amp=7.5, seed=seed)
    if edge == "scissor":
        base = np.ones((height, width), dtype=bool)
        alpha = polygon_alpha_from_solid(base, 1.0, max(0.1, 10 * scale_1k), 0.0, seed)
        output = np.dstack([np.clip(body, 0, 255).astype(np.uint8), alpha])
        return Image.fromarray(output, mode="RGBA")
    margin = min(max(1, int(round(14 * scale_1k))), max(1, min(height, width) // 4))
    base = np.zeros((height, width), dtype=np.float32)
    base[margin:height - margin, margin:width - margin] = 1.0
    top, pulp = ripped_pulp_from_base(base, 12.0 * scale_1k, 5.0 * scale_1k, seed)
    fiber = paper_tex(height, width, palette.token_rgb("paper.pulp"), amp=7.0, seed=seed + 3)
    amount = (top.astype(np.float32) / 255.0)[..., None]
    composite = fiber * (1.0 - amount) + body * amount
    output = np.zeros((height, width, 4), dtype=np.uint8)
    output[..., :3] = np.clip(composite, 0, 255).astype(np.uint8)
    output[..., 3] = np.maximum(top, pulp)
    return Image.fromarray(output, mode="RGBA")


def apply_matte_stage(
    piece: Image.Image,
    recipe: Mapping[str, Any],
    *,
    palette: ResolvedPalette,
    scale_1k: float,
    seed: int,
) -> tuple[Image.Image, str]:
    """Apply silhouette or independent scrap backing without band hardcoding."""
    mode = recipe["matte_mode"]
    if mode == "none":
        return piece, "none"
    color_ref = choose_intentional_matte_color(recipe, palette)
    color = palette.token_rgb(color_ref)
    dials = recipe["dials"]
    pad = max(1, int(round(float(dials["matte_pad"]) * scale_1k)))
    extra = pad * 2 + max(2, int(round(30 * scale_1k)))
    canvas = Image.new("RGBA", (piece.width + extra * 2, piece.height + extra * 2), (0, 0, 0, 0))
    canvas.paste(piece, (extra, extra), piece)
    full_alpha = np.asarray(canvas.getchannel("A")) > 90
    if mode == "silhouette":
        if dials["matte_edge"] == "ripped":
            grown = (distance_transform_edt(~full_alpha) <= pad).astype(np.float32)
            top, pulp = ripped_pulp_from_base(grown, 12.0 * scale_1k, 5.0 * scale_1k, seed)
            body = paper_tex(canvas.height, canvas.width, color, amp=7.5, seed=seed)
            fiber = paper_tex(canvas.height, canvas.width, palette.token_rgb("paper.pulp"), amp=7.0, seed=seed + 2)
            amount = (top.astype(np.float32) / 255.0)[..., None]
            composite = fiber * (1.0 - amount) + body * amount
            matte_array = np.zeros((canvas.height, canvas.width, 4), dtype=np.uint8)
            matte_array[..., :3] = np.clip(composite, 0, 255).astype(np.uint8)
            matte_array[..., 3] = np.maximum(top, pulp)
            matte = Image.fromarray(matte_array, mode="RGBA")
        else:
            alpha = polygon_alpha_from_solid(full_alpha, pad, float(dials["snip"]) * scale_1k, float(dials["jitter"]) * scale_1k, seed)
            body = paper_tex(canvas.height, canvas.width, color, amp=7.5, seed=seed)
            matte_array = np.dstack([np.clip(body, 0, 255).astype(np.uint8), alpha])
            matte = Image.fromarray(matte_array, mode="RGBA")
        matte.paste(piece, (extra, extra), piece)
        box = matte.getbbox()
        output = matte.crop(box) if box else matte
        output.info["trim_box"] = box or (0, 0, output.width, output.height)
        return output, color_ref
    if mode == "scrap":
        ys, xs = np.where(full_alpha)
        if len(ys) < 1:
            return piece, color_ref
        width, height = int(xs.max() - xs.min() + 1), int(ys.max() - ys.min() + 1)
        scale = float(dials["matte_scale"])
        scrap = make_torn_scrap_rgba(
            max(2, int(width * scale)), max(2, int(height * scale)), color_ref,
            palette=palette, scale_1k=scale_1k, seed=seed, edge=dials["matte_edge"],
        )
        tilt = float(dials["matte_tilt"])
        if abs(tilt) > 0.1:
            scrap = scrap.rotate(tilt, resample=Image.Resampling.BICUBIC, expand=True)
        center_x = extra + int((xs.min() + xs.max()) // 2)
        center_y = extra + int((ys.min() + ys.max()) // 2 + height * 0.04)
        output = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        output.paste(scrap, (center_x - scrap.width // 2, center_y - scrap.height // 2), scrap)
        output.paste(piece, (extra, extra), piece)
        box = output.getbbox()
        result = output.crop(box) if box else output
        result.info["trim_box"] = box or (0, 0, result.width, result.height)
        return result, color_ref
    raise ValueError(f"Unknown matte mode: {mode}")


def _load_cached_rgba(path: Path) -> Image.Image:
    data = read_regular_bounded(path)
    buffer = io.BytesIO(data)
    try:
        with Image.open(buffer) as opened:
            if getattr(opened, "is_animated", False) or getattr(opened, "n_frames", 1) != 1:
                raise ImageIngestError("IMAGE_ANIMATED_REJECTED", "Cached output must be a still image")
            return opened.convert("RGBA").copy()
    finally:
        buffer.close()


def compose_photo(
    rgb: np.ndarray,
    raw_mask: np.ndarray,
    recipe_input: Mapping[str, Any],
    *,
    output_dir: Path,
    engine: MediumEngine | None = None,
    seed: int | None = None,
    stem: str = "photo-treatment",
    overwrite: bool = True,
) -> CompositionResult:
    """Run Stages 2–4 for one photo and persist trim/matte cache metadata."""
    recipe = parse_look_recipe(dict(recipe_input))
    if not isinstance(recipe.get("palette"), dict):
        raise ValueError("Composition requires an inline palette")
    palette = resolve_palette(recipe["palette"])
    output_dir.mkdir(parents=True, exist_ok=True)
    image_path = output_dir / f"{stem}.png"
    metadata_path = output_dir / f"{stem}.json"
    if image_path.is_file() and metadata_path.is_file() and not overwrite:
        cached = _load_cached_rgba(image_path)
        metadata = read_json_regular(metadata_path)
        cached.info["trim_box"] = tuple(metadata["trim_box"])
        return CompositionResult(
            image_path, metadata_path, cached, tuple(metadata["trim_box"]), metadata["resolved_matte_color"],
            metadata["resolved_medium_engine"], tuple(output_dir / name for name in metadata.get("svg_paths", [])), metadata,
        )
    actual_seed = seed if seed is not None else derive_seed_u31(recipe["seed_input"])
    scale = max(rgb.shape[:2]) / 1000.0
    toned = auto_tone_image(
        rgb, raw_mask, gamma_target=recipe["dials"]["gamma_target"], tame_led=recipe["dials"]["tame_led"],
        contrast=recipe["dials"]["contrast"], brightness=recipe["dials"]["brightness"],
        protect_full_frame=recipe["cut_mode"] == "torn-rect",
    )
    medium_engine = engine or MediumEngine(palette, strict_native_engines=False)
    rendered = medium_engine.render(
        recipe["medium"], toned, dials=recipe["dials"], medium_color=recipe["medium_color"],
        medium_engine=recipe["medium_engine"], seed=actual_seed,
    )
    cut = cut_printed_sheet(
        rendered.image, raw_mask, recipe["cut_mode"], recipe["cut_profile"], recipe["dials"], scale, actual_seed + 1,
        palette=palette, ref_rgb=toned, raw_rgb=rgb, medium=recipe["medium"], paper_color=recipe["medium_color"],
    )
    final, matte_color = apply_matte_stage(cut, recipe, palette=palette, scale_1k=scale, seed=actual_seed + 2)
    dpi = SURFACE_TIER_SPECS[recipe["tier"]]["targetDpi"]
    options: dict[str, Any] = {"format": "PNG", "compress_level": 2}
    if dpi is not None:
        options["dpi"] = (dpi, dpi)
    atomic_save_image(image_path, final, **options)
    svg_paths: tuple[Path, ...] = ()
    if recipe["emit_svg"]:
        svg_paths = tuple(emit_svg_assets(
            final, output_dir=output_dir, stem=stem, recipe=recipe, palette=palette, src_norm_rgb=toned,
        ))
    trim_box = tuple(final.info.get("trim_box", (0, 0, final.width, final.height)))
    manifest = {
        "schema": "snc.photo-treatment-artifact/v1",
        "recipe_id": recipe["recipe_id"], "medium": recipe["medium"], "medium_color": recipe["medium_color"],
        "cut_mode": recipe["cut_mode"], "cut_profile": recipe["cut_profile"], "matte_mode": recipe["matte_mode"],
        "resolved_matte_color": matte_color, "resolved_medium_engine": rendered.resolved_engine,
        "trim_box": list(trim_box), "width": final.width, "height": final.height,
        "svg_paths": [path.name for path in svg_paths],
    }
    atomic_write_json(metadata_path, manifest)
    return CompositionResult(
        image_path, metadata_path, final, trim_box, matte_color, rendered.resolved_engine, svg_paths, manifest,
    )


def emit_paper_box(output_root: Path, palette_input: ResolvedPalette | dict[str, Any], *, seed: int = 0) -> Iterator[Path]:
    """Stream reusable scraps for every swatch declaring the paper-box role."""
    palette = palette_input if isinstance(palette_input, ResolvedPalette) else resolve_palette(palette_input)
    for index, swatch in enumerate(palette.for_role("paper-box")):
        for shape, width, height in (("scrap", 720, 920), ("strip", 1500, 360), ("block", 820, 680)):
            image = make_torn_scrap_rgba(width, height, swatch.id, palette=palette, scale_1k=1.0, seed=seed + index * 31)
            path = output_root / shape / f"{shape}-{swatch.id}.png"
            atomic_save_image(path, image, format="PNG", dpi=(300, 300))
            image.close()
            yield path


T = TypeVar("T")
R = TypeVar("R")


def stream_photo_results(photos: Iterable[T], process: Callable[[T], R]) -> Iterator[R]:
    """Process one photo at a time; no batch-wide frame or result list is built."""
    for photo in photos:
        yield process(photo)
