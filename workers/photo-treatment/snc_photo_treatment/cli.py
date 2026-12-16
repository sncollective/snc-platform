"""Streaming offline CLI for canonical recipes and legacy Records workflows."""
from __future__ import annotations

import argparse
import fnmatch
import json
import os
import re
from pathlib import Path
from typing import Any, Iterator, Sequence

import numpy as np

from .compose import compose_photo, emit_paper_box, stream_photo_results
from .errors import PhotoTreatmentError
from .io_safe import atomic_write_json, decode_image_safe, read_json_regular, sha256_file
from .mediums import MediumEngine
from .routing import filter_mediums, pack_mediums, route_segmentation, seed_for_variant
from .schema import (
    CUT_MODES,
    DEFAULT_TREATMENT_DIALS,
    DIAL_BOUNDS,
    MEDIUM_IDS,
    SURFACE_TIER_SPECS,
    derive_seed_u31,
    hex_to_rgb,
    normalize_legacy_look_recipe,
    parse_band_palette,
)
from .segment import DetectorFirstSubprocessProvider, RembgSubprocessProvider, WeightManifest

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"}
INTEGER_DIAL_FIELDS = frozenset(name for name, bounds in DIAL_BOUNDS.items() if bounds[2])


def build_parser() -> argparse.ArgumentParser:
    """Build the offline interface without probing user virtual environments."""
    parser = argparse.ArgumentParser(description="S/NC palette-agnostic four-stage photo-treatment CLI")
    parser.add_argument("--inputs", "-i")
    parser.add_argument("--out", "-o", default="photo-bundle")
    parser.add_argument("--palette", help="Canonical band-palette JSON")
    parser.add_argument("--recipe", help="Canonical or legacy look-recipe JSON")
    parser.add_argument("--save-recipe")
    parser.add_argument("--no-recursive", action="store_true")
    parser.add_argument("--filter")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--analyze-only", action="store_true")
    parser.add_argument("--list-styles", action="store_true")
    parser.add_argument("--list-dials", action="store_true")
    parser.add_argument("--routing", choices=("auto", "strict"), default="auto")
    parser.add_argument("--pack", choices=("shoebox", "web-safe", "bw-only", "riso-spread", "all"), default="shoebox")
    parser.add_argument("--tier", choices=tuple(SURFACE_TIER_SPECS), default=None)
    parser.add_argument("--max-px", type=int)
    parser.add_argument("--cut-profile", choices=("auto", "stage", "promo", "pet", "frame", "band"), default=None)
    parser.add_argument("--model", choices=("auto", "union", "fast-union", "birefnet-lite", "u2net"), default=None)
    parser.add_argument("--segmentation-provider", choices=("rembg", "detector-first"), default=None)
    parser.add_argument("--device", choices=("cpu",), default="cpu", help="Contained ONNX execution is CPU-only")
    parser.add_argument("--medium")
    parser.add_argument("--skip-medium")
    parser.add_argument("--ink")
    parser.add_argument("--stock")
    parser.add_argument("--cut", default="auto")
    parser.add_argument("--skip-cut")
    parser.add_argument("--matte", choices=("none", "silhouette", "scrap"), default=None)
    parser.add_argument("--matte-color", default="auto")
    parser.add_argument("--matte-edge", choices=("scissor", "ripped"), default="ripped")
    parser.add_argument("--matte-pad", type=float, default=None)
    parser.add_argument("--matte-tilt", type=float, default=None)
    parser.add_argument("--matte-scale", type=float, default=None)
    parser.add_argument("--medium-engine", choices=("auto", "numpy", "clean-room", "didder", "gimp-console", "gmic"), default=None)
    parser.add_argument("--strict-native-engines", action=argparse.BooleanOptionalAction, default=None)
    parser.add_argument("--emit-svg", action="store_true")
    parser.add_argument("--emit-paper-box", action="store_true")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--jobs", type=int, default=1, help="Offline rendering is serial to bound native and ONNX RSS")
    integer_dials = {name.replace("_", "-") for name in INTEGER_DIAL_FIELDS} | {"gmic-dot"}
    for name in (
        "alpha-thresh", "min-island", "smooth-gaps", "max-dent", "max-heads", "grow", "snip", "jitter", "spread", "pulp-offset",
        "contrast", "brightness", "sat", "gamma-target", "tame-led", "xerox-bias", "period", "halftone-dot", "gmic-dot",
        "angle", "dither-strength", "dither-width", "upscale", "dot-mix", "plate-drift",
    ):
        parser.add_argument(f"--{name}", type=int if name in integer_dials else float, default=None)
    parser.add_argument("--snip-scope", choices=("tight", "balanced", "generous"), default=None)
    parser.add_argument("--pattern", choices=("diamond", "circle", "cross", "pssquare"), default=None)
    parser.add_argument("--dither-algo", choices=("atkinson", "sierra3", "floyd", "bayer4"), default=None)
    parser.add_argument("--ra4-halation", action="store_true", default=None)
    return parser


def discover_inputs(input_arg: str, recursive: bool, filter_value: str | None, limit: int) -> Iterator[Path]:
    """Yield sorted candidate paths; image bytes are never retained as a batch."""
    source = Path(input_arg).expanduser().resolve()
    if not source.exists():
        raise ValueError(f"Input path does not exist: {source}")
    if source.is_file():
        candidates = [source]
        root = source.parent
    else:
        iterator = source.rglob("*") if recursive else source.iterdir()
        candidates = sorted(path for path in iterator if path.is_file() and path.suffix.lower() in IMAGE_EXTENSIONS and not path.name.startswith("."))
        root = source
    selected = []
    for path in candidates:
        relative = path.relative_to(root).as_posix()
        if filter_value and not (fnmatch.fnmatch(path.name, filter_value) or fnmatch.fnmatch(relative, filter_value) or filter_value.lower() in relative.lower()):
            continue
        selected.append(path)
    if limit > 0:
        selected = selected[:limit]
    yield from selected


def _dial_overrides(args: argparse.Namespace) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for name in DEFAULT_TREATMENT_DIALS:
        flag = name.replace("_", "-")
        value = getattr(args, name, None)
        if value is None and name == "halftone_dot":
            value = getattr(args, "gmic_dot", None)
        if value is None:
            continue
        default = DEFAULT_TREATMENT_DIALS[name]
        if isinstance(default, bool) or not isinstance(default, (int, float)) and default is not None:
            continue
        parsed = int(value) if name in INTEGER_DIAL_FIELDS else float(value)
        result[name] = parsed
    for name in ("snip_scope", "pattern", "dither_algo", "matte_edge"):
        value = getattr(args, name, None)
        if value is not None:
            result[name] = value
    if args.ra4_halation is not None:
        result["ra4_halation"] = args.ra4_halation
    return result


def _base_recipe(args: argparse.Namespace, palette: dict[str, Any]) -> dict[str, Any]:
    if args.recipe:
        recipe = normalize_legacy_look_recipe(read_json_regular(Path(args.recipe)))
        if not isinstance(recipe, dict):
            raise ValueError("Recipe must be an object")
        recipe = dict(recipe)
    else:
        recipe = {
            "schema": "snc.look-recipe/v1", "recipe_id": "offline-photo-treatment", "tier": args.tier or "print_promo_hero",
            "model_profile": "union" if args.model in ("union", "birefnet-lite") else "fast-union",
            "segmentation_provider": args.segmentation_provider or "rembg", "cut_profile": "stage" if args.cut_profile == "band" else (args.cut_profile or "auto"),
            "medium": "brand-photo", "cut_mode": "torn-rect", "matte_mode": args.matte or "none",
            "seed_input": {"user_seed": args.seed, "source_sha256": "0" * 64, "canonical_variant_key": "offline-photo-treatment"},
        }
    recipe["palette"] = palette
    recipe.pop("palette_ref", None)
    if args.tier:
        recipe["tier"] = args.tier
    if args.cut_profile is not None:
        recipe["cut_profile"] = "stage" if args.cut_profile == "band" else args.cut_profile
    if args.model is not None:
        recipe["model_profile"] = "union" if args.model in ("union", "birefnet-lite") else "fast-union"
    if args.segmentation_provider is not None:
        recipe["segmentation_provider"] = args.segmentation_provider
    if args.max_px is not None:
        recipe["max_px"] = args.max_px
    if args.matte:
        recipe["matte_mode"] = args.matte
    if args.matte_color != "auto":
        recipe["matte_color"] = args.matte_color
    if args.medium_engine is not None:
        recipe["medium_engine"] = args.medium_engine
    recipe["dials"] = {**recipe.get("dials", {}), **_dial_overrides(args)}
    if args.emit_svg:
        recipe["emit_svg"] = True
        if recipe["tier"] == "web_responsive":
            recipe["svg_delivery"] = "attachment_only"
    return recipe


def _selected_mediums(args: argparse.Namespace, *, is_bw: bool, led_wash: bool) -> list[str]:
    explicit = []
    if args.medium:
        explicit = list(MEDIUM_IDS) if args.medium == "all" else [part.strip() for part in args.medium.split(",") if part.strip()]
    mediums = explicit or pack_mediums(args.pack, is_bw=is_bw, led_wash=led_wash)
    return filter_mediums(mediums, (args.skip_medium or "").split(","))


def _selected_cuts(value: str, skip: str | None) -> list[str]:
    if value in ("auto", "all"):
        cuts = ["torn-rect"] if value == "auto" else list(CUT_MODES)
    else:
        cuts = [part.strip() for part in value.split(",") if part.strip()]
    aliases = {"parchment-cut": "paper-cut", "face-zoom": "face-snip", "torn-frame": "torn-rect"}
    cuts = [aliases.get(cut, cut) for cut in cuts]
    skipped = {aliases.get(part.strip(), part.strip()) for part in (skip or "").split(",") if part.strip()}
    unknown = (set(cuts) | skipped) - set(CUT_MODES)
    if unknown:
        raise ValueError(f"Unknown cut modes: {', '.join(sorted(unknown))}")
    return [cut for cut in cuts if cut not in skipped]


def _print_catalog(styles: bool, dials: bool) -> None:
    if styles:
        for medium in MEDIUM_IDS:
            print(medium)
        print("packs: shoebox, web-safe, bw-only, riso-spread, all")
    if dials:
        for name, value in DEFAULT_TREATMENT_DIALS.items():
            print(f"{name}={value!r}")


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.list_styles or args.list_dials:
        _print_catalog(args.list_styles, args.list_dials)
        return 0
    if not args.inputs:
        build_parser().print_help()
        return 1
    if not args.palette:
        raise ValueError("--palette is required for palette-agnostic offline rendering")
    if args.jobs != 1:
        raise ValueError("Offline execution is deliberately serial; use --jobs 1")
    palette = parse_band_palette(read_json_regular(Path(args.palette)))
    base = _base_recipe(args, palette)
    if args.save_recipe:
        atomic_write_json(Path(args.save_recipe), base)
    output = Path(args.out).expanduser().resolve()
    output.mkdir(parents=True, exist_ok=True)
    provider: RembgSubprocessProvider | DetectorFirstSubprocessProvider | None = None
    engine = MediumEngine(palette, strict_native_engines=bool(args.strict_native_engines))
    manifest_entries: list[dict[str, Any]] = []

    def process(path: Path) -> list[dict[str, Any]]:
        nonlocal provider
        source_hash = sha256_file(path)
        stock = hex_to_rgb(palette["tokens"]["paper"]["stock"]["$value"]["hex"])
        image = decode_image_safe(path, paper_rgb=stock, max_dim=args.max_px or SURFACE_TIER_SPECS[base["tier"]]["renderDefaultPx"])
        rgb = np.asarray(image, dtype=np.uint8)
        if args.dry_run:
            mediums = _selected_mediums(args, is_bw=False, led_wash=False)
            print(json.dumps({"path": str(path), "mediums": mediums, "cuts": _selected_cuts(args.cut, args.skip_cut)}))
            image.close()
            return []
        if provider is None and base["cut_profile"] != "frame":
            manifest_path = Path(os.environ.get("PHOTO_MODEL_MANIFEST", output / "models-manifest.json"))
            manifest = WeightManifest(manifest_path)
            provider_class = DetectorFirstSubprocessProvider if base.get("segmentation_provider") == "detector-first" else RembgSubprocessProvider
            provider = provider_class(manifest=manifest)
        # One segmentation result is shared by every medium and cut for this photo.
        segmented = route_segmentation(
            rgb, provider, cut_profile=base["cut_profile"], model_profile=base["model_profile"],
            segmentation_provider=base.get("segmentation_provider", "rembg"), alpha_thresh=base["dials"].get("alpha_thresh", 56),
        )
        telemetry = segmented.telemetry
        if args.analyze_only:
            print(json.dumps({"path": str(path), "telemetry": telemetry.__dict__}, sort_keys=True))
            return []
        mediums = _selected_mediums(args, is_bw=telemetry.is_bw, led_wash=telemetry.led_wash)
        cuts = _selected_cuts(args.cut, args.skip_cut)
        records = []
        for medium in mediums:
            color = "auto"
            if medium == "xerox-flyer" and args.stock:
                color = args.stock.split(",")[0].strip()
            elif medium in ("riso-poster", "riso-2drum", "sunprint") and args.ink:
                color = args.ink.split(",")[0].strip()
            for cut in cuts:
                photo_key = re.sub(r"[^a-z0-9]+", "-", path.stem.lower()).strip("-") or "photo"
                variant_key = f"{photo_key}-{medium}-{cut}"[:96].rstrip("-")
                recipe = {
                    **base, "recipe_id": variant_key[:96], "medium": medium, "medium_color": color,
                    "cut_mode": cut, "cut_profile": segmented.resolved_cut_profile,
                    "seed_input": {"user_seed": args.seed, "source_sha256": source_hash, "canonical_variant_key": variant_key[:96]},
                }
                # Re-validate every constructed variant at the same boundary as a service job.
                result = compose_photo(
                    rgb, segmented.mask, recipe, output_dir=output / path.stem,
                    engine=engine, seed=seed_for_variant(args.seed, source_hash, variant_key[:96]),
                    stem=f"{medium}-{cut}", overwrite=args.overwrite,
                )
                records.append(result.manifest)
                result.image.close()
        image.close()
        return records

    for records in stream_photo_results(discover_inputs(args.inputs, not args.no_recursive, args.filter, args.limit), process):
        manifest_entries.extend(records)
    atomic_write_json(output / "manifest.json", {"schema": "snc.photo-treatment-manifest/v1", "photos": manifest_entries})
    if args.emit_paper_box:
        for _ in emit_paper_box(output / "paper-box", palette, seed=args.seed):
            pass
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except PhotoTreatmentError as error:
        raise SystemExit(json.dumps({"error": error.as_dict()}))
