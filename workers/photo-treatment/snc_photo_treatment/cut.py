"""Stage-3 solid-mask preparation, physical cuts, and bounded safe SVG."""
from __future__ import annotations

import math
import re
from pathlib import Path
from typing import Any, Mapping, Sequence
from xml.sax.saxutils import escape, quoteattr

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_fill_holes, distance_transform_edt, gaussian_filter, label
from scipy.spatial import ConvexHull

from .errors import SegmentationError, SvgLimitError
from .io_safe import atomic_write_bytes
from .mediums import validate_hex_color
from .schema import CUT_MODES, DEFAULT_TREATMENT_DIALS, ResolvedPalette, resolve_palette
from .tone import paper_tex

MAX_SVG_DOTS = 25_000
MAX_SVG_BYTES = 2_097_152


def fast_close(mask: np.ndarray, radius: float) -> np.ndarray:
    """Close with Euclidean distance transforms rather than a large disk kernel."""
    rounded = int(round(radius))
    if rounded < 1:
        return mask.astype(bool)
    padding = min(rounded + 2, 64)
    padded = np.pad(mask.astype(bool), padding, mode="constant", constant_values=False)
    dilated = distance_transform_edt(~padded) <= radius
    closed = distance_transform_edt(dilated) > radius
    return closed[padding:-padding, padding:-padding]


def fast_open(mask: np.ndarray, radius: float) -> np.ndarray:
    if radius < 1:
        return mask.astype(bool)
    eroded = distance_transform_edt(mask) > radius
    if not eroded.any():
        return eroded
    return distance_transform_edt(~eroded) <= radius


def convex_hull_mask(mask: np.ndarray) -> np.ndarray:
    ys, xs = np.where(mask)
    if len(ys) < 16:
        return mask.copy()
    step = max(1, len(ys) // 6000)
    points = np.column_stack([xs[::step], ys[::step]])
    if len(points) < 4:
        return mask.copy()
    try:
        hull = ConvexHull(points)
    except Exception:
        return mask.copy()
    image = Image.new("L", (mask.shape[1], mask.shape[0]), 0)
    ImageDraw.Draw(image).polygon([tuple(points[index]) for index in hull.vertices], fill=255)
    return np.asarray(image) > 127


def _pet_mask(raw_alpha: np.ndarray, alpha_thresh: int, scale: float, max_dent: float | None) -> np.ndarray:
    raw = raw_alpha > max(145, alpha_thresh)
    labels, count = label(raw)
    if count == 0:
        return raw
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    largest = int(counts.max())
    candidates = [index for index in range(1, count + 1) if counts[index] >= max(16, int(largest * 0.12))]
    if len(candidates) > 1:
        crisp: list[int] = []
        scores: dict[int, float] = {}
        for index in candidates:
            component = labels == index
            interior = component & (distance_transform_edt(component) >= max(2.0, 5.0 * scale))
            if interior.sum() < 8:
                interior = component
            scores[index] = float((raw_alpha[interior] > 245).mean())
        best = max(scores.values())
        crisp = [index for index in candidates if scores[index] >= 0.96 or 1.0 - scores[index] <= 3.0 * max(0.005, 1.0 - best)]
        candidates = crisp or candidates
    output = np.zeros(raw.shape, dtype=bool)
    for index in candidates or [int(counts.argmax())]:
        component = labels == index
        radius = math.sqrt(max(1.0, float(component.sum())))
        core = binary_fill_holes(fast_close(component, float(np.clip(radius * 0.015, 1.0, 5.5 * scale))))
        near = distance_transform_edt(~core) <= max(2.0, radius * 0.26)
        with_whiskers = core | ((raw_alpha > 28) & near)
        hull = convex_hull_mask(with_whiskers)
        dent = 0.11 if max_dent is None else max_dent
        depth = distance_transform_edt(hull)
        short_side = max(1.0, min(np.ptp(np.where(with_whiskers)[0]), np.ptp(np.where(with_whiskers)[1])))
        output |= binary_fill_holes(fast_close(with_whiskers | (hull & (depth >= short_side * dent)), max(1.0, radius * 0.034)))
    return output


def prepare_solid_mask(
    raw_alpha: np.ndarray,
    *,
    cut_profile: str,
    alpha_thresh: int = 56,
    prune_px: float = 4.2,
    close_px: float = 60.0,
    face_collar: bool = False,
    ref_rgb: np.ndarray | None = None,
    raw_rgb: np.ndarray | None = None,
    min_island_rel: float = 0.08,
    snip_scope: str = "balanced",
    scale_1k: float = 1.0,
    max_dent: float | None = None,
    human_mask: np.ndarray | None = None,
) -> np.ndarray:
    """Prepare connected cut geometry without opening thin instruments or fur."""
    if cut_profile == "pet" or face_collar:
        return _pet_mask(raw_alpha, alpha_thresh, scale_1k, max_dent)
    threshold = 36 if snip_scope == "generous" else (72 if snip_scope == "tight" else alpha_thresh)
    if cut_profile == "promo":
        threshold = 76 if snip_scope == "generous" else max(88, threshold)
    raw = raw_alpha > threshold
    labels, count = label(raw)
    if count == 0:
        return raw
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    primary = int(counts.argmax())
    largest = float(counts[primary])
    relative = 0.022 if snip_scope == "generous" else (0.22 if snip_scope == "tight" else min_island_rel)
    distance = distance_transform_edt(~(labels == primary))
    keep = [primary]
    for index in range(1, count + 1):
        if index == primary:
            continue
        component = labels == index
        area = float(counts[index])
        if area < max(4, int(35 * scale_1k)):
            continue
        confirmed_human = human_mask is not None and float((human_mask[component] >= 140).mean()) >= 0.30
        if area / largest >= relative or float(distance[component].min()) <= 14.0 * scale_1k or confirmed_human:
            keep.append(index)
    cleaned = np.isin(labels, keep)
    multiplier = 0.18 if snip_scope == "tight" else (0.50 if snip_scope == "generous" else 0.26)
    return binary_fill_holes(fast_close(cleaned, close_px * multiplier))


def trace_boundary(mask_bool: np.ndarray) -> list[tuple[int, int]]:
    """Trace the largest component's outer boundary with Moore-neighbor walking."""
    labels, count = label(mask_bool)
    if count == 0:
        return []
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    component = labels == int(counts.argmax())
    padded = np.pad(component, 1, mode="constant", constant_values=False)
    ys, xs = np.where(padded)
    start = (int(ys[0]), int(xs[0]))
    directions = ((0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1))
    contour = [start]
    current = start
    back = 0
    for _ in range(int(component.sum()) * 4 + 2000):
        found = False
        for offset in range(1, 9):
            index = (back + offset) % 8
            ny, nx = current[0] + directions[index][0], current[1] + directions[index][1]
            if padded[ny, nx]:
                current = (ny, nx)
                back = (index + 4) % 8
                found = True
                break
        if not found or current == start:
            break
        contour.append(current)
    return [(x - 1, y - 1) for y, x in contour]


def rdp_simplify(points: Sequence[tuple[float, float]], epsilon: float) -> list[tuple[float, float]]:
    """Bound contour deviation with iterative Ramer-Douglas-Peucker simplification."""
    if len(points) < 3:
        return [(float(x), float(y)) for x, y in points]
    array = np.asarray(points, dtype=np.float64)
    keep = np.zeros(len(array), dtype=bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(array) - 1)]
    while stack:
        start, end = stack.pop()
        if end - start < 2:
            continue
        a, b = array[start], array[end]
        delta = b - a
        length = np.hypot(delta[0], delta[1])
        segment = array[start + 1:end]
        distances = (
            np.hypot(segment[:, 0] - a[0], segment[:, 1] - a[1]) if length < 1e-9
            else np.abs(delta[0] * (segment[:, 1] - a[1]) - delta[1] * (segment[:, 0] - a[0])) / length
        )
        relative = int(np.argmax(distances))
        if distances[relative] > epsilon:
            split = start + 1 + relative
            keep[split] = True
            stack.extend(((start, split), (split, end)))
    return [tuple(point) for point in array[keep]]  # type: ignore[misc]


def polygon_alpha_from_solid(
    solid: np.ndarray,
    grow_px: float,
    snip_eps: float,
    jitter_px: float,
    seed: int,
    single_island: bool = False,
) -> np.ndarray:
    """Grow and polygonize a mask with content-seeded vertex jitter."""
    grown = binary_fill_holes(distance_transform_edt(~solid) <= max(1.0, grow_px))
    labels, count = label(grown)
    if count == 0:
        return np.zeros(solid.shape, dtype=np.uint8)
    if single_island and count > 1:
        counts = np.bincount(labels.ravel())
        counts[0] = 0
        grown = labels == int(counts.argmax())
        labels, count = label(grown)
    scale = 2
    image = Image.new("L", (solid.shape[1] * scale, solid.shape[0] * scale), 0)
    draw = ImageDraw.Draw(image)
    rng = np.random.default_rng(seed)
    drew = False
    for index in range(1, count + 1):
        component = labels == index
        if count > 1 and not single_island and component.sum() < max(4, int(solid.size * 0.003)):
            continue
        points = trace_boundary(component)
        if len(points) < 4:
            continue
        simplified = rdp_simplify([*points, points[0]], snip_eps)[:-1]
        if len(simplified) < 3:
            continue
        polygon = [((x + rng.uniform(-jitter_px, jitter_px)) * scale, (y + rng.uniform(-jitter_px, jitter_px)) * scale) for x, y in simplified]
        draw.polygon(polygon, fill=255)
        drew = True
    if not drew:
        return grown.astype(np.uint8) * 255
    return np.asarray(image.resize((solid.shape[1], solid.shape[0]), Image.Resampling.BILINEAR), dtype=np.uint8)


def fractal_noise_2d(height: int, width: int, sigmas_amps: Sequence[tuple[float, float]], seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    result = np.zeros((height, width), dtype=np.float32)
    for sigma, amplitude in sigmas_amps:
        noise = rng.normal(0.0, 1.0, (height, width)).astype(np.float32)
        smooth = gaussian_filter(noise, sigma=max(0.5, sigma))
        smooth /= max(1e-5, float(smooth.std()))
        result += smooth * amplitude
    return result


def ripped_pulp_from_base(base_f: np.ndarray, spread_px: float, pulp_offset: float, seed: int) -> tuple[np.ndarray, np.ndarray]:
    """Create an opaque printed tear and a slightly wider exposed pulp bevel."""
    height, width = base_f.shape
    scale = max(height, width) / 1000.0
    base = base_f > 0.5
    signed = distance_transform_edt(base).astype(np.float32) - distance_transform_edt(~base).astype(np.float32)
    warp = fractal_noise_2d(height, width, ((26.0 * scale, spread_px * 0.36), (7.5 * scale, spread_px * 0.20), (1.3 * scale, max(0.9, 1.4 * scale))), seed)
    top_signed = signed + warp
    top = np.clip(top_signed * 1.30 + 0.5, 0.0, 1.0)
    peel = np.clip(fractal_noise_2d(height, width, ((34.0 * scale, 0.65), (9.0 * scale, 0.25)), seed + 17) + 0.28, 0.0, 1.25)
    fibers = fractal_noise_2d(height, width, ((1.1 * scale, max(0.8, 1.3 * scale)),), seed + 31)
    pulp = np.clip((top_signed + peel * max(2.0, pulp_offset * 0.90) + fibers) * 1.25 + 0.5, 0.0, 1.0)
    return np.rint(top * 255).astype(np.uint8), np.rint(pulp * 255).astype(np.uint8)


def trim_transparent_padding(image: Image.Image, pad: int) -> Image.Image:
    """Crop transparent padding and retain the original trim box as metadata."""
    alpha = np.asarray(image.getchannel("A"))
    ys, xs = np.where(alpha > 4)
    if len(ys) < 1:
        image.info["trim_box"] = (0, 0, image.width, image.height)
        return image
    box = (
        max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad),
        min(image.width, int(xs.max()) + pad + 1), min(image.height, int(ys.max()) + pad + 1),
    )
    output = image.crop(box)
    output.info["trim_box"] = box
    return output


def tear_pulp_base_rgb(palette: ResolvedPalette, medium: str, paper_color: str) -> np.ndarray:
    """Resolve both ripped and torn-rectangle pulp from ``paper.pulp`` only."""
    pulp = np.asarray(palette.token_rgb("paper.pulp"), dtype=np.float32)
    if medium == "xerox-flyer":
        stock = np.asarray(palette.token_rgb(paper_color) if paper_color != "auto" else palette.token_rgb("paper.stock"), dtype=np.float32)
        return stock * 0.52 + pulp * 0.48
    return pulp


def _face_solid(solid: np.ndarray, cut_mode: str) -> np.ndarray:
    labels, count = label(solid)
    if count == 0:
        return solid
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    ids = sorted((index for index in range(1, count + 1) if counts[index] >= max(2, counts.max() * 0.05)), key=lambda index: float(np.where(labels == index)[1].mean()))
    if not ids:
        ids = [int(counts.argmax())]
    suffix = int(cut_mode.rsplit("-", 1)[1]) if cut_mode.startswith("face-snip-") else 1
    component = labels == ids[min(suffix - 1, len(ids) - 1)]
    ys, _ = np.where(component)
    y0, y1 = int(ys.min()), int(ys.max())
    yy = np.arange(solid.shape[0])[:, None]
    return binary_fill_holes(fast_close(component & (yy <= y0 + max(2, (y1 - y0) * 0.58)), 2.0))


def cut_printed_sheet(
    printed_rgb: np.ndarray,
    raw_alpha: np.ndarray,
    cut_mode: str,
    cut_profile: str,
    dials: Mapping[str, Any] | None,
    scale_1k: float,
    seed: int,
    *,
    palette: ResolvedPalette | dict[str, Any],
    ref_rgb: np.ndarray | None = None,
    raw_rgb: np.ndarray | None = None,
    pre_isolated_face: bool = False,
    precomputed_solid: np.ndarray | None = None,
    exclude_halo_mask: np.ndarray | None = None,
    medium: str = "",
    paper_color: str = "auto",
) -> Image.Image:
    """Cut any canonical mode into an RGBA piece with persisted trim metadata."""
    if cut_mode not in CUT_MODES:
        raise ValueError(f"Unknown cut mode: {cut_mode}")
    resolved_palette = palette if isinstance(palette, ResolvedPalette) else resolve_palette(palette)
    values = {**DEFAULT_TREATMENT_DIALS, **dict(dials or {})}
    height, width = printed_rgb.shape[:2]
    scope = values["snip_scope"]
    grow_multiplier = 0.56 if cut_profile == "pet" else (0.76 if cut_profile == "promo" else (0.72 if scope == "tight" else 0.88 if scope == "balanced" else 1.0))
    grow = float(values["grow"]) * grow_multiplier * scale_1k
    snip = max(0.1, float(values["snip"]) * scale_1k)
    jitter = float(values["jitter"]) * scale_1k
    spread = float(values["spread"]) * scale_1k
    pulp_offset = float(values["pulp_offset"]) * scale_1k
    trim_pad = max(1, int(round(14 * scale_1k)))
    if cut_mode == "torn-rect":
        margin = min(max(1, int(round(16 * scale_1k))), max(1, min(height, width) // 4))
        base = np.zeros((height, width), dtype=np.float32)
        base[margin:height - margin, margin:width - margin] = 1.0
        top, pulp = ripped_pulp_from_base(base, spread, pulp_offset, seed)
        pulp_rgb = paper_tex(height, width, tear_pulp_base_rgb(resolved_palette, medium, paper_color), amp=7.0, seed=seed)
        amount = (top.astype(np.float32) / 255.0)[..., None]
        composite = pulp_rgb * (1.0 - amount) + printed_rgb * amount
        output = np.zeros((height, width, 4), dtype=np.uint8)
        output[..., :3] = np.clip(composite, 0, 255).astype(np.uint8)
        output[..., 3] = np.maximum(top, pulp)
        result = Image.fromarray(output, mode="RGBA")
        result.info["trim_box"] = (0, 0, width, height)
        return result
    solid = precomputed_solid if precomputed_solid is not None else prepare_solid_mask(
        raw_alpha, cut_profile=cut_profile, alpha_thresh=values["alpha_thresh"], close_px=float(values["smooth_gaps"]) * scale_1k,
        face_collar=cut_mode.startswith("face-snip"), ref_rgb=ref_rgb, raw_rgb=raw_rgb,
        min_island_rel=values["min_island"], snip_scope=scope, scale_1k=scale_1k, max_dent=values["max_dent"], human_mask=None,
    )
    if cut_mode.startswith("face-snip") and not pre_isolated_face:
        solid = _face_solid(solid, cut_mode)
    if not solid.any():
        raise SegmentationError("MASK_NEAR_EMPTY", "No solid cut geometry survived Stage-3 preparation")
    if exclude_halo_mask is not None:
        solid &= ~exclude_halo_mask
    if cut_mode == "clean":
        keep = distance_transform_edt(~solid) <= max(1.0, 8.0 * scale_1k)
        alpha = np.where(keep, raw_alpha, 0).astype(np.uint8)
    elif cut_mode in ("scissor",) or cut_mode.startswith("face-snip"):
        alpha = polygon_alpha_from_solid(solid, grow, snip, jitter, seed, single_island=cut_mode.startswith("face-snip"))
    elif cut_mode == "paper-cut":
        alpha = polygon_alpha_from_solid(solid, grow * 1.25, snip, jitter, seed)
    elif cut_mode == "ripped":
        grown = (distance_transform_edt(~solid) <= max(1.0, grow * 0.28)).astype(np.float32)
        top, pulp = ripped_pulp_from_base(grown, spread * 0.80, pulp_offset * 0.90, seed)
        pulp_rgb = paper_tex(height, width, tear_pulp_base_rgb(resolved_palette, medium, paper_color), amp=6.5, seed=seed)
        amount = (top.astype(np.float32) / 255.0)[..., None]
        printed_rgb = np.clip(pulp_rgb * (1.0 - amount) + printed_rgb * amount, 0, 255).astype(np.uint8)
        alpha = np.maximum(top, pulp)
    else:
        raise ValueError(f"Unknown cut mode: {cut_mode}")
    output = np.zeros((height, width, 4), dtype=np.uint8)
    output[..., :3] = np.clip(printed_rgb, 0, 255).astype(np.uint8)
    output[..., 3] = alpha
    if cut_mode == "paper-cut":
        stock = paper_tex(height, width, resolved_palette.token_rgb("paper.stock"), amp=7.5, seed=seed)
        subject = gaussian_filter(solid.astype(np.float32), sigma=0.8)[..., None]
        output[..., :3] = np.clip(stock * (1.0 - subject) + printed_rgb * subject, 0, 255).astype(np.uint8)
        output[..., 3] = np.maximum(alpha, np.rint(subject[..., 0] * 255).astype(np.uint8))
    return trim_transparent_padding(Image.fromarray(output, mode="RGBA"), trim_pad)


def mask_to_svg_path_d(mask_bool: np.ndarray, eps: float = 0.80) -> str:
    """Convert each non-trivial component to a compact even-odd path."""
    labels, count = label(mask_bool)
    parts: list[str] = []
    for index in range(1, count + 1):
        component = labels == index
        if component.sum() < 2:
            continue
        points = trace_boundary(component)
        if len(points) < 4:
            ys, xs = np.where(component)
            points = [(int(xs.min()), int(ys.min())), (int(xs.max()) + 1, int(ys.min())), (int(xs.max()) + 1, int(ys.max()) + 1), (int(xs.min()), int(ys.max()) + 1)]
        simplified = rdp_simplify([*points, points[0]], max(0.1, eps))[:-1]
        if len(simplified) < 3:
            continue
        parts.append("".join([f"M{simplified[0][0]:.1f},{simplified[0][1]:.1f}", *(f"L{x:.1f},{y:.1f}" for x, y in simplified[1:]), "Z"]))
    return " ".join(parts)


def parametric_halftone_svg_path_d(
    density_01: np.ndarray,
    active_mask: np.ndarray,
    period_px: float,
    angle_deg: float,
    shape: str = "diamond",
    shift_xy: tuple[float, float] = (0.0, 0.0),
) -> str:
    """Emit one compound path for a bounded rotated halftone dot screen."""
    height, width = density_01.shape
    period = max(3.0, float(period_px))
    theta = math.radians(angle_deg)
    cosine, sine = math.cos(theta), math.sin(theta)
    steps = int(math.ceil(math.hypot(width, height) / period)) + 2
    center_x, center_y = width * 0.5 + shift_xy[0], height * 0.5 + shift_xy[1]
    coordinates = np.arange(-steps, steps + 1, dtype=np.float32) * period
    uu, vv = np.meshgrid(coordinates, coordinates)
    px = (center_x + uu * cosine - vv * sine).ravel()
    py = (center_y + uu * sine + vv * cosine).ravel()
    ix, iy = np.rint(px).astype(int), np.rint(py).astype(int)
    inside = (ix >= 0) & (ix < width) & (iy >= 0) & (iy < height)
    px, py, ix, iy = px[inside], py[inside], ix[inside], iy[inside]
    keep = active_mask[iy, ix] & (density_01[iy, ix] >= 0.03)
    px, py, ix, iy = px[keep], py[keep], ix[keep], iy[keep]
    coverage = np.clip(density_01[iy, ix], 0.0, 1.0)
    radii = period * 0.64 * np.sqrt(coverage)
    parts = []
    for x, y, radius in zip(px, py, radii):
        if shape == "diamond":
            a1, b1, a2, b2 = cosine * radius, sine * radius, -sine * radius, cosine * radius
            parts.append(f"M{x+a1:.1f},{y+b1:.1f}L{x+a2:.1f},{y+b2:.1f}L{x-a1:.1f},{y-b1:.1f}L{x-a2:.1f},{y-b2:.1f}Z")
        else:
            radius = max(0.35, float(radius) * 0.88)
            parts.append(f"M{x-radius:.1f},{y:.1f}a{radius:.1f},{radius:.1f} 0 1,0 {2*radius:.1f},0a{radius:.1f},{radius:.1f} 0 1,0 {-2*radius:.1f},0Z")
    return "".join(parts)


def _svg_document(width: int, height: int, body: str, title: str) -> bytes:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">'
        f"<title>{escape(title)}</title>{body}</svg>\n"
    ).encode("utf-8")


def emit_cutpath_svg(
    final_rgba: Image.Image,
    output_path: Path,
    *,
    fill: str = "#000000",
    title: str = "Cut dieline",
    max_bytes: int = MAX_SVG_BYTES,
) -> Path:
    """Atomically emit a bounded, XML-escaped cut path attachment."""
    color = validate_hex_color(fill)
    array = np.asarray(final_rgba)
    alpha = array[..., 3] > 110
    data = b""
    for step in range(4):
        path = mask_to_svg_path_d(alpha, eps=0.75 * (1.8 ** step))
        body = f'<path id="cut-dieline" d={quoteattr(path)} fill="{color}" fill-rule="evenodd"/>'
        data = _svg_document(final_rgba.width, final_rgba.height, body, title)
        if len(data) <= max_bytes:
            atomic_write_bytes(output_path, data)
            return output_path
    raise SvgLimitError("SVG_BYTE_LIMIT_EXCEEDED", "Cut path exceeds the SVG byte bound", {"limit": max_bytes})


def emit_svg_assets(
    final_rgba: Image.Image,
    *,
    output_dir: Path,
    stem: str,
    recipe: Mapping[str, Any],
    palette: ResolvedPalette | dict[str, Any],
    src_norm_rgb: np.ndarray | None = None,
    max_svg_dots: int = MAX_SVG_DOTS,
    max_svg_bytes: int = MAX_SVG_BYTES,
) -> list[Path]:
    """Emit cutpaths and optional halftone layers within deterministic bounds."""
    resolved = palette if isinstance(palette, ResolvedPalette) else resolve_palette(palette)
    safe_stem = re.sub(r"[^a-z0-9-]+", "-", stem.lower()).strip("-") or "photo"
    output_dir.mkdir(parents=True, exist_ok=True)
    cutpath = emit_cutpath_svg(
        final_rgba, output_dir / f"{safe_stem}-{recipe['cut_mode']}-cutpath.svg",
        fill=resolved.paper_stock, title=f"{stem} {recipe['cut_mode']}", max_bytes=max_svg_bytes,
    )
    outputs = [cutpath]
    if recipe["medium"] not in ("bw-newsprint", "riso-2drum"):
        return outputs
    array = np.asarray(final_rgba)
    alpha = array[..., 3] > 110
    source = src_norm_rgb if src_norm_rgb is not None and src_norm_rgb.shape[:2] == alpha.shape else array[..., :3]
    luma = 0.299 * source[..., 0] / 255.0 + 0.587 * source[..., 1] / 255.0 + 0.114 * source[..., 2] / 255.0
    density = np.clip((0.90 - luma) / 0.84, 0.0, 1.0)
    period = max(3.0, float(recipe["dials"]["period"]) * max(final_rgba.size) / 1000.0)
    for step in range(4):
        dots = parametric_halftone_svg_path_d(density, alpha, period * (1.6 ** step), recipe["dials"]["angle"], recipe["dials"]["pattern"])
        cut = mask_to_svg_path_d(alpha, eps=1.0 + step * 0.5)
        body = (
            f'<defs><clipPath id="cut"><path d={quoteattr(cut)} fill-rule="evenodd"/></clipPath></defs>'
            f'<path d={quoteattr(cut)} fill="{validate_hex_color(resolved.paper_stock)}" fill-rule="evenodd"/>'
            f'<g clip-path="url(#cut)" fill="{validate_hex_color(resolved.ink_primary)}"><path d={quoteattr(dots)}/></g>'
        )
        data = _svg_document(final_rgba.width, final_rgba.height, body, f"{stem} halftone")
        if dots.count("M") > max_svg_dots:
            if step == 3:
                raise SvgLimitError("SVG_DOT_LIMIT_EXCEEDED", "Halftone exceeds the SVG dot bound", {"limit": max_svg_dots})
            continue
        if len(data) > max_svg_bytes:
            if step == 3:
                raise SvgLimitError("SVG_BYTE_LIMIT_EXCEEDED", "Halftone exceeds the SVG byte bound", {"limit": max_svg_bytes})
            continue
        path = output_dir / f"{safe_stem}-{recipe['medium']}.svg"
        atomic_write_bytes(path, data)
        outputs.append(path)
        return outputs
    raise SvgLimitError("SVG_DOT_LIMIT_EXCEEDED", "Halftone could not be bounded")
