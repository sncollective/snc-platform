"""Pure-standard-library parity with the canonical TypeScript photo schemas.

The parser deliberately returns ordinary dictionaries so JSON round trips retain
exactly the shared contract. No third-party validation package is required in
the contained worker or in the weight-free unit suite.
"""
from __future__ import annotations

import copy
import hashlib
import math
import re
from dataclasses import dataclass
from typing import Any, Iterable, TypeAlias

from .errors import SchemaValidationError, ValidationIssue

BandPalette: TypeAlias = dict[str, Any]
LookRecipe: TypeAlias = dict[str, Any]
TreatmentDials: TypeAlias = dict[str, Any]

ASCII_SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
ASCII_IDENTIFIER_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
STRICT_HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")
SHA256_RE = re.compile(r"^[a-f0-9]{64}$")

PRINT_SWATCH_ROLES = (
    "xerox-stock", "riso-ink", "sunprint-ink", "matte", "screenprint", "paper-box",
)
CORE_TOKEN_REFS = ("ink.primary", "paper.stock", "paper.pulp")
MEDIUM_IDS = (
    "xerox-flyer", "riso-poster", "riso-2drum", "sunprint", "bw-newsprint",
    "bw-zine", "palette-screenprint", "pop-halftone", "cmyk-newsprint", "brand-photo",
)
TOKEN_PARAMETERIZED_MEDIUM_IDS = ("xerox-flyer", "riso-poster", "riso-2drum", "sunprint")
FIXED_COLOR_MEDIUM_IDS = (
    "bw-newsprint", "bw-zine", "palette-screenprint", "pop-halftone", "cmyk-newsprint", "brand-photo",
)
CUT_MODES = (
    "scissor", "ripped", "torn-rect", "paper-cut", "clean", "face-snip",
    "face-snip-2", "face-snip-3", "face-snip-4",
)
CUT_PROFILES = ("auto", "stage", "promo", "pet", "frame")
MODEL_PROFILES = ("fast-union", "union")
SEGMENTATION_PROVIDERS = ("rembg", "detector-first")
MEDIUM_ENGINES = ("auto", "numpy", "clean-room", "didder", "gimp-console", "gmic")
WEB_SAFE_FALLBACK_MEDIUM_IDS = ("brand-photo", "sunprint", "xerox-flyer")
HARD_EXCLUDED_PROVIDERS = (
    "bria-rmbg", "mixbox", "isnet-general-use", "@imgly/background-removal-node",
    "edgesam", "yolov8", "yolo11", "yolo26", "rfdetr-plus",
)

DEFAULT_TREATMENT_DIALS: dict[str, Any] = {
    "alpha_thresh": 56,
    "min_island": 0.08,
    "snip_scope": "balanced",
    "smooth_gaps": 60,
    "max_dent": None,
    "grow": 22,
    "snip": 21,
    "jitter": 3.2,
    "spread": 13,
    "pulp_offset": 5.5,
    "max_heads": None,
    "contrast": 0,
    "brightness": 0,
    "sat": 0.2,
    "gamma_target": 0.46,
    "tame_led": 0.22,
    "xerox_bias": None,
    "period": 7,
    "halftone_dot": None,
    "angle": 45,
    "pattern": "diamond",
    "dither_algo": "atkinson",
    "dither_strength": 0.58,
    "dither_width": 380,
    "upscale": None,
    "dot_mix": 0,
    "plate_drift": 1.6,
    "ra4_halation": False,
    "matte_edge": "ripped",
    "matte_pad": 24,
    "matte_tilt": -5.5,
    "matte_scale": 0.82,
}

DIAL_BOUNDS: dict[str, tuple[float, float, bool, bool]] = {
    # minimum, maximum, integer-only, nullable
    "alpha_thresh": (10, 200, True, False),
    "min_island": (0, 0.4, False, False),
    "smooth_gaps": (0, 100, False, False),
    "max_dent": (0.04, 0.45, False, True),
    "grow": (2, 45, False, False),
    "snip": (6, 40, False, False),
    "jitter": (0, 10, False, False),
    "spread": (4, 28, False, False),
    "pulp_offset": (0, 14, False, False),
    "max_heads": (1, 8, True, True),
    "contrast": (-0.6, 0.6, False, False),
    "brightness": (-0.5, 0.5, False, False),
    "sat": (-0.5, 0.8, False, False),
    "gamma_target": (0.3, 0.65, False, False),
    "tame_led": (0, 0.6, False, False),
    "xerox_bias": (-0.25, 0.25, False, True),
    "period": (3.5, 14, False, False),
    "halftone_dot": (4, 16, True, True),
    "angle": (0, 90, False, False),
    "dither_strength": (0.2, 1, False, False),
    "dither_width": (180, 900, True, False),
    "upscale": (1, 4, True, True),
    "dot_mix": (0, 0.65, False, False),
    "plate_drift": (0, 5, False, False),
    "matte_pad": (8, 60, False, False),
    "matte_tilt": (-20, 20, False, False),
    "matte_scale": (0.55, 1.15, False, False),
}
DIAL_ENUMS = {
    "snip_scope": ("tight", "balanced", "generous"),
    "pattern": ("diamond", "circle", "cross", "pssquare"),
    "dither_algo": ("atkinson", "sierra3", "floyd", "bayer4"),
    "matte_edge": ("scissor", "ripped"),
}
SURFACE_TIER_SPECS: dict[str, dict[str, Any]] = {
    "print_vinyl_12in": {
        "renderDefaultPx": 2400, "maxDimensionPx": 3600, "targetDpi": 300,
        "upscaleDefault": 3, "periodMult": 1.15, "requiresWebSafeFallback": False,
    },
    "print_promo_hero": {
        "renderDefaultPx": 1800, "maxDimensionPx": 2400, "targetDpi": 300,
        "upscaleDefault": 2, "periodMult": 1, "requiresWebSafeFallback": False,
    },
    "print_spot_cutout": {
        "renderDefaultPx": 950, "maxDimensionPx": 1200, "targetDpi": 300,
        "upscaleDefault": 2, "periodMult": 0.85, "requiresWebSafeFallback": False,
    },
    "web_responsive": {
        "renderDefaultPx": 1400, "maxDimensionPx": 1400, "targetDpi": None,
        "upscaleDefault": 2, "periodMult": 1, "requiresWebSafeFallback": True,
    },
}


class _Context:
    def __init__(self) -> None:
        self.issues: list[ValidationIssue] = []

    def add(self, code: str, path: Iterable[str | int], message: str) -> None:
        self.issues.append(ValidationIssue(code, tuple(path), message))


def _object(
    value: Any,
    path: list[str | int],
    required: Iterable[str],
    optional: Iterable[str],
    ctx: _Context,
) -> dict[str, Any] | None:
    if not isinstance(value, dict):
        ctx.add("invalid_type", path, "Expected an object")
        return None
    allowed = set(required) | set(optional)
    unknown = sorted(set(value) - allowed)
    if unknown:
        ctx.add("unrecognized_keys", path, f"Unrecognized keys: {', '.join(unknown)}")
    for key in required:
        if key not in value:
            ctx.add("invalid_type", [*path, key], "Required value is missing")
    return value


def _string(value: Any, path: list[str | int], ctx: _Context, *, maximum: int | None = None) -> str | None:
    if not isinstance(value, str):
        ctx.add("invalid_type", path, "Expected a string")
        return None
    if not value:
        ctx.add("too_small", path, "String must not be empty")
    if maximum is not None and len(value) > maximum:
        ctx.add("too_big", path, f"String must contain at most {maximum} characters")
    return value


def _literal(value: Any, expected: Any, path: list[str | int], ctx: _Context) -> Any:
    if value != expected or type(value) is not type(expected):
        ctx.add("invalid_value", path, f"Expected {expected!r}")
    return value


def _enum(value: Any, choices: Iterable[str], path: list[str | int], ctx: _Context) -> str | None:
    values = tuple(choices)
    if not isinstance(value, str) or value not in values:
        ctx.add("invalid_value", path, f"Expected one of {values!r}")
        return None
    return value


def _number(
    value: Any,
    path: list[str | int],
    ctx: _Context,
    minimum: float,
    maximum: float,
    *,
    integer: bool = False,
) -> float | int | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        ctx.add("invalid_type", path, "Expected a finite number")
        return None
    if integer and not isinstance(value, int):
        ctx.add("invalid_type", path, "Expected an integer")
        return None
    if value < minimum:
        ctx.add("too_small", path, f"Number must be at least {minimum}")
    if value > maximum:
        ctx.add("too_big", path, f"Number must be at most {maximum}")
    return value


def _slug(value: Any, path: list[str | int], ctx: _Context) -> str | None:
    text = _string(value, path, ctx, maximum=96)
    if text is not None and text and not ASCII_SLUG_RE.fullmatch(text):
        ctx.add("invalid_format", path, "Expected a lowercase ASCII slug")
    return text


def _swatch_id(value: Any, path: list[str | int], ctx: _Context) -> str | None:
    text = _string(value, path, ctx)
    if text is None:
        return None
    if not ASCII_IDENTIFIER_RE.fullmatch(text):
        ctx.add("invalid_format", path, "Expected an ASCII swatch identifier")
    if text == "auto":
        ctx.add("custom", path, "Swatch IDs must not shadow the auto color sentinel")
    return text


def _hex(value: Any, path: list[str | int], ctx: _Context) -> str | None:
    text = _string(value, path, ctx)
    if text is not None and not STRICT_HEX_RE.fullmatch(text):
        ctx.add("invalid_format", path, "Expected strict #RRGGBB")
    return text


def _token_ref(value: Any, path: list[str | int], ctx: _Context) -> str | None:
    if isinstance(value, str) and value in CORE_TOKEN_REFS:
        return value
    return _swatch_id(value, path, ctx)


def _dtcg_value(value: Any, path: list[str | int], ctx: _Context) -> dict[str, Any] | None:
    obj = _object(value, path, ("colorSpace", "components", "hex"), (), ctx)
    if obj is None:
        return None
    _literal(obj.get("colorSpace"), "srgb", [*path, "colorSpace"], ctx)
    components = obj.get("components")
    valid_components = False
    if not isinstance(components, list):
        ctx.add("invalid_type", [*path, "components"], "Expected a three-component tuple")
    else:
        if len(components) < 3:
            ctx.add("too_small", [*path, "components"], "Expected three components")
        if len(components) > 3:
            ctx.add("too_big", [*path, "components"], "Expected three components")
        for index, component in enumerate(components):
            _number(component, [*path, "components", index], ctx, 0, 1)
        valid_components = len(components) == 3 and all(
            isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and 0 <= v <= 1
            for v in components
        )
    color_hex = _hex(obj.get("hex"), [*path, "hex"], ctx)
    if valid_components and color_hex is not None and STRICT_HEX_RE.fullmatch(color_hex):
        channels = [int(color_hex[offset:offset + 2], 16) for offset in (1, 3, 5)]
        for index, component in enumerate(components):
            if abs(channels[index] - round(component * 255)) > 1:
                ctx.add(
                    "custom", [*path, "components", index],
                    "Normalized component must match the hex channel within one 8-bit step",
                )
    return obj


def _color_token(value: Any, path: list[str | int], ctx: _Context) -> dict[str, Any] | None:
    obj = _object(value, path, ("$type", "$value"), (), ctx)
    if obj is None:
        return None
    _literal(obj.get("$type"), "color", [*path, "$type"], ctx)
    _dtcg_value(obj.get("$value"), [*path, "$value"], ctx)
    return obj


def _swatch_extension(value: Any, path: list[str | int], ctx: _Context) -> None:
    obj = _object(value, path, ("roles",), ("deepInk", "dyedStock", "mattePair"), ctx)
    if obj is None:
        return
    roles = obj.get("roles")
    if not isinstance(roles, list):
        ctx.add("invalid_type", [*path, "roles"], "Expected print roles")
    else:
        if len(roles) < 1:
            ctx.add("too_small", [*path, "roles"], "At least one print role is required")
        if len(roles) > len(PRINT_SWATCH_ROLES):
            ctx.add("too_big", [*path, "roles"], "Too many print roles")
        for index, role in enumerate(roles):
            _enum(role, PRINT_SWATCH_ROLES, [*path, "roles", index], ctx)
        if len(set(roles)) != len(roles):
            ctx.add("custom", [*path, "roles"], "Print roles must be unique")
    for field in ("deepInk", "dyedStock"):
        if field in obj:
            _hex(obj[field], [*path, field], ctx)
    if "mattePair" in obj:
        _swatch_id(obj["mattePair"], [*path, "mattePair"], ctx)


def _parse_palette(value: Any, ctx: _Context) -> BandPalette | None:
    palette = _object(
        value, [], ("schema", "id", "label", "tokens", "swatches"), ("bindings",), ctx,
    )
    if palette is None:
        return None
    _literal(palette.get("schema"), "snc.band-palette/v1", ["schema"], ctx)
    _slug(palette.get("id"), ["id"], ctx)
    _string(palette.get("label"), ["label"], ctx, maximum=160)
    tokens = _object(palette.get("tokens"), ["tokens"], ("ink", "paper"), (), ctx)
    if tokens is not None:
        ink = _object(tokens.get("ink"), ["tokens", "ink"], ("primary",), (), ctx)
        if ink is not None:
            _color_token(ink.get("primary"), ["tokens", "ink", "primary"], ctx)
        paper = _object(tokens.get("paper"), ["tokens", "paper"], ("stock", "pulp"), (), ctx)
        if paper is not None:
            if "stock" in paper:
                _color_token(paper["stock"], ["tokens", "paper", "stock"], ctx)
            if "pulp" in paper:
                _color_token(paper["pulp"], ["tokens", "paper", "pulp"], ctx)

    swatches = palette.get("swatches")
    swatch_ids: set[str] = set()
    if not isinstance(swatches, list):
        ctx.add("invalid_type", ["swatches"], "Expected ordered swatches")
    else:
        if len(swatches) < 2:
            ctx.add("too_small", ["swatches"], "At least two swatches are required")
        if len(swatches) > 6:
            ctx.add("too_big", ["swatches"], "At most six swatches are allowed")
        for index, swatch in enumerate(swatches):
            path = ["swatches", index]
            obj = _object(swatch, path, ("id", "label", "$type", "$value"), ("$extensions",), ctx)
            if obj is None:
                continue
            swatch_id = _swatch_id(obj.get("id"), [*path, "id"], ctx)
            _string(obj.get("label"), [*path, "label"], ctx, maximum=160)
            _literal(obj.get("$type"), "color", [*path, "$type"], ctx)
            _dtcg_value(obj.get("$value"), [*path, "$value"], ctx)
            if swatch_id is not None:
                if swatch_id in CORE_TOKEN_REFS:
                    ctx.add("custom", [*path, "id"], "Swatch IDs must be disjoint from structural token references")
                if swatch_id in swatch_ids:
                    ctx.add("custom", [*path, "id"], "Swatch IDs must be unique")
                swatch_ids.add(swatch_id)
            if "$extensions" in obj:
                ext_obj = _object(obj["$extensions"], [*path, "$extensions"], ("snc.print",), (), ctx)
                if ext_obj is not None and "snc.print" in ext_obj:
                    _swatch_extension(ext_obj["snc.print"], [*path, "$extensions", "snc.print"], ctx)

    if "bindings" in palette:
        bind_obj = _object(palette["bindings"], ["bindings"], (), ("grade", "screenprint"), ctx)
        if bind_obj is not None:
            if "grade" in bind_obj:
                grade_obj = _object(bind_obj["grade"], ["bindings", "grade"], (), ("shadow", "highlight"), ctx)
                if grade_obj is not None:
                    for field in ("shadow", "highlight"):
                        if field in grade_obj:
                            ref = _token_ref(grade_obj[field], ["bindings", "grade", field], ctx)
                            if ref is not None and ref not in CORE_TOKEN_REFS and ref not in swatch_ids:
                                ctx.add("custom", ["bindings", "grade", field], f'Color reference "{ref}" is not declared')
            if "screenprint" in bind_obj:
                sp_obj = _object(bind_obj["screenprint"], ["bindings", "screenprint"], ("stops",), (), ctx)
                if sp_obj is not None:
                    stops = sp_obj.get("stops")
                    if not isinstance(stops, list):
                        ctx.add("invalid_type", ["bindings", "screenprint", "stops"], "Expected screenprint stops")
                    else:
                        if len(stops) < 4:
                            ctx.add("too_small", ["bindings", "screenprint", "stops"], "At least four stops are required")
                        if len(stops) > 8:
                            ctx.add("too_big", ["bindings", "screenprint", "stops"], "At most eight stops are allowed")
                        for index, value_ref in enumerate(stops):
                            path = ["bindings", "screenprint", "stops", index]
                            ref = _token_ref(value_ref, path, ctx)
                            if ref is not None and ref not in CORE_TOKEN_REFS and ref not in swatch_ids:
                                ctx.add("custom", path, f'Color reference "{ref}" is not declared')
    for index, swatch in enumerate(swatches) if isinstance(swatches, list) else ():
        if not isinstance(swatch, dict):
            continue
        try:
            pair = swatch["$extensions"]["snc.print"]["mattePair"]
        except (KeyError, TypeError):
            continue
        if isinstance(pair, str) and (pair == swatch.get("id") or pair not in swatch_ids):
            ctx.add(
                "custom", ["swatches", index, "$extensions", "snc.print", "mattePair"],
                "Matte pair must reference a different declared swatch",
            )
    return palette


def parse_band_palette(input_value: Any) -> BandPalette:
    """Validate and return a canonical band palette, raising typed issues."""
    ctx = _Context()
    palette = _parse_palette(input_value, ctx)
    if ctx.issues or palette is None:
        raise SchemaValidationError(ctx.issues)
    return palette


def parse_treatment_dials(input_value: Any) -> TreatmentDials:
    """Fill all 32 canonical dial defaults while rejecting aliases and drift."""
    ctx = _Context()
    result = _parse_dials(input_value, ctx)
    if ctx.issues:
        raise SchemaValidationError(ctx.issues)
    return result


def _parse_dials(value: Any, ctx: _Context) -> TreatmentDials:
    obj = _object(value, ["dials"], (), tuple(DEFAULT_TREATMENT_DIALS), ctx)
    result = copy.deepcopy(DEFAULT_TREATMENT_DIALS)
    if obj is None:
        return result
    for field, (minimum, maximum, integer, nullable) in DIAL_BOUNDS.items():
        if field not in obj:
            continue
        raw = obj[field]
        if raw is None and nullable:
            result[field] = None
            continue
        parsed = _number(raw, ["dials", field], ctx, minimum, maximum, integer=integer)
        if parsed is not None:
            result[field] = parsed
    for field, choices in DIAL_ENUMS.items():
        if field in obj:
            parsed = _enum(obj[field], choices, ["dials", field], ctx)
            if parsed is not None:
                result[field] = parsed
    if "ra4_halation" in obj:
        if not isinstance(obj["ra4_halation"], bool):
            ctx.add("invalid_type", ["dials", "ra4_halation"], "Expected a boolean")
        else:
            result["ra4_halation"] = obj["ra4_halation"]
    return result


def _seed_input(value: Any, ctx: _Context) -> dict[str, Any] | None:
    path = ["seed_input"]
    obj = _object(value, path, ("user_seed", "source_sha256", "canonical_variant_key"), (), ctx)
    if obj is None:
        return None
    _number(obj.get("user_seed"), [*path, "user_seed"], ctx, 0, 2_147_483_647, integer=True)
    source_hash = _string(obj.get("source_sha256"), [*path, "source_sha256"], ctx)
    if source_hash is not None and not SHA256_RE.fullmatch(source_hash):
        ctx.add("invalid_format", [*path, "source_sha256"], "Expected a lowercase SHA-256 digest")
    _slug(obj.get("canonical_variant_key"), [*path, "canonical_variant_key"], ctx)
    return obj


def _fallback(value: Any, ctx: _Context) -> dict[str, Any] | None:
    path = ["web_safe_fallback"]
    obj = _object(value, path, ("medium",), ("medium_color",), ctx)
    if obj is None:
        return None
    result = dict(obj)
    _enum(obj.get("medium"), WEB_SAFE_FALLBACK_MEDIUM_IDS, [*path, "medium"], ctx)
    color = obj.get("medium_color", "auto")
    result["medium_color"] = color
    if color != "auto":
        _token_ref(color, [*path, "medium_color"], ctx)
    if obj.get("medium") == "brand-photo" and color != "auto":
        ctx.add("custom", [*path, "medium_color"], "brand-photo is a fixed-color fallback and requires medium_color=auto")
    return result


def is_medium_web_safe(medium: str, dials: dict[str, Any]) -> bool:
    """Return whether a medium is safe for fluid responsive slots."""
    return medium in ("brand-photo", "xerox-flyer") or (
        medium == "sunprint" and dials.get("dot_mix", 0) <= 0.01
    )


def _parse_recipe(value: Any, ctx: _Context) -> LookRecipe | None:
    required = (
        "schema", "recipe_id", "tier", "model_profile", "cut_profile", "medium", "cut_mode", "matte_mode", "seed_input",
    )
    optional = (
        "execution_lane", "max_px", "segmentation_provider", "medium_color", "medium_engine", "matte_color",
        "web_safe_fallback", "dials", "emit_svg", "svg_delivery", "palette_ref", "palette",
    )
    recipe = _object(value, [], required, optional, ctx)
    if recipe is None:
        return None
    result = dict(recipe)
    _literal(recipe.get("schema"), "snc.look-recipe/v1", ["schema"], ctx)
    _slug(recipe.get("recipe_id"), ["recipe_id"], ctx)
    tier = _enum(recipe.get("tier"), SURFACE_TIER_SPECS, ["tier"], ctx)
    _enum(recipe.get("model_profile"), MODEL_PROFILES, ["model_profile"], ctx)
    _enum(recipe.get("cut_profile"), CUT_PROFILES, ["cut_profile"], ctx)
    medium = _enum(recipe.get("medium"), MEDIUM_IDS, ["medium"], ctx)
    _enum(recipe.get("cut_mode"), CUT_MODES, ["cut_mode"], ctx)
    _enum(recipe.get("matte_mode"), ("none", "silhouette", "scrap"), ["matte_mode"], ctx)
    result["execution_lane"] = _enum(
        recipe.get("execution_lane", "internal_service"), ("internal_service",), ["execution_lane"], ctx,
    )
    result["segmentation_provider"] = _enum(
        recipe.get("segmentation_provider", "rembg"), SEGMENTATION_PROVIDERS, ["segmentation_provider"], ctx,
    )
    result["medium_engine"] = _enum(
        recipe.get("medium_engine", "auto"), MEDIUM_ENGINES, ["medium_engine"], ctx,
    )
    result["emit_svg"] = recipe.get("emit_svg", False)
    if not isinstance(result["emit_svg"], bool):
        ctx.add("invalid_type", ["emit_svg"], "Expected a boolean")
    if "svg_delivery" in recipe:
        _literal(recipe["svg_delivery"], "attachment_only", ["svg_delivery"], ctx)
    if "palette_ref" in recipe:
        _slug(recipe["palette_ref"], ["palette_ref"], ctx)
    result["dials"] = _parse_dials(recipe.get("dials", {}), ctx)
    seed = _seed_input(recipe.get("seed_input"), ctx)
    result["seed_input"] = seed

    for field in ("medium_color", "matte_color"):
        color = recipe.get(field, "auto")
        result[field] = color
        if color != "auto":
            _token_ref(color, [field], ctx)
    fallback = None
    if "web_safe_fallback" in recipe:
        fallback = _fallback(recipe["web_safe_fallback"], ctx)
        result["web_safe_fallback"] = fallback
    inline_palette = None
    if "palette" in recipe:
        issue_start = len(ctx.issues)
        inline_palette = _parse_palette(recipe["palette"], ctx)
        ctx.issues[issue_start:] = [
            ValidationIssue(issue.code, ("palette", *issue.path), issue.message)
            for issue in ctx.issues[issue_start:]
        ]
        result["palette"] = inline_palette

    if "max_px" in recipe:
        _number(recipe["max_px"], ["max_px"], ctx, 256, 3600, integer=True)
    if "palette_ref" not in recipe and "palette" not in recipe:
        ctx.add("custom", ["palette"], "A palette_ref or inline palette is required")
    if tier is not None and isinstance(recipe.get("max_px"), int):
        max_allowed = SURFACE_TIER_SPECS[tier]["maxDimensionPx"]
        if recipe["max_px"] > max_allowed:
            ctx.add("custom", ["max_px"], f"max_px must not exceed {max_allowed} for {tier}")
    if medium in FIXED_COLOR_MEDIUM_IDS and result["medium_color"] != "auto":
        ctx.add("custom", ["medium_color"], f"{medium} is a fixed-color medium and requires medium_color=auto")
    if (
        tier == "web_responsive" and medium is not None
        and not is_medium_web_safe(medium, result["dials"]) and fallback is None
    ):
        ctx.add("custom", ["web_safe_fallback"], "A web-safe fallback is required for this medium and dial combination")
    if result["emit_svg"] and tier == "web_responsive" and recipe.get("svg_delivery") != "attachment_only":
        ctx.add("custom", ["svg_delivery"], "Web-tier SVG output must be attachment_only")
    if isinstance(inline_palette, dict):
        declared = {
            swatch.get("id") for swatch in inline_palette.get("swatches", []) if isinstance(swatch, dict)
        }
        for field, color in (
            ("medium_color", result["medium_color"]),
            ("matte_color", result["matte_color"]),
            ("web_safe_fallback", fallback.get("medium_color") if fallback else "auto"),
        ):
            path = [field] if field != "web_safe_fallback" else [field, "medium_color"]
            if color != "auto" and color not in CORE_TOKEN_REFS and color not in declared:
                ctx.add("custom", path, f'Color reference "{color}" is not declared')
    if "max_px" not in recipe and tier is not None:
        result["max_px"] = SURFACE_TIER_SPECS[tier]["renderDefaultPx"]
    return result


def parse_look_recipe(input_value: Any) -> LookRecipe:
    """Validate a canonical recipe and fill dial and tier defaults."""
    ctx = _Context()
    recipe = _parse_recipe(input_value, ctx)
    if ctx.issues or recipe is None:
        raise SchemaValidationError(ctx.issues)
    return recipe


def format_deterministic_seed_input(seed_input: Any) -> str:
    """Format the exact string hashed by the cross-language seed contract."""
    ctx = _Context()
    seed = _seed_input(seed_input, ctx)
    if ctx.issues or seed is None:
        raise SchemaValidationError(ctx.issues)
    return f"v1|{seed['user_seed']}|{seed['source_sha256']}|{seed['canonical_variant_key']}"


def derive_seed_u31(seed_input: Any) -> int:
    """Derive a stable positive 31-bit seed from content and variant identity."""
    formatted = format_deterministic_seed_input(seed_input)
    return int.from_bytes(hashlib.sha256(formatted.encode("utf-8")).digest()[:4], "big") & 0x7FFFFFFF


def normalize_legacy_medium_id(medium: str) -> str:
    return {"af6-screenprint": "palette-screenprint", "gmic-halftone": "pop-halftone"}.get(medium, medium)


def normalize_legacy_cut_mode(cut_mode: str) -> str:
    return "paper-cut" if cut_mode == "parchment-cut" else cut_mode


def normalize_legacy_cut_profile(cut_profile: str) -> str:
    return "stage" if cut_profile == "band" else cut_profile


def normalize_legacy_color_token(token: str, canonical_medium: str) -> str:
    if token == "parchment":
        return "paper.stock"
    if canonical_medium in FIXED_COLOR_MEDIUM_IDS and token in {"ink", "af6", "cmyk", "natural", "pop"}:
        return "auto"
    return token


def normalize_legacy_look_recipe(input_value: Any) -> Any:
    """Normalize only documented legacy aliases, retaining ambiguous duplicates."""
    if not isinstance(input_value, dict):
        return input_value
    recipe = dict(input_value)
    if isinstance(recipe.get("medium"), str):
        recipe["medium"] = normalize_legacy_medium_id(recipe["medium"])
    if isinstance(recipe.get("cut_mode"), str):
        recipe["cut_mode"] = normalize_legacy_cut_mode(recipe["cut_mode"])
    if isinstance(recipe.get("cut_profile"), str):
        recipe["cut_profile"] = normalize_legacy_cut_profile(recipe["cut_profile"])
    canonical_medium = recipe.get("medium", "")
    for field in ("medium_color",):
        if isinstance(recipe.get(field), str):
            recipe[field] = normalize_legacy_color_token(recipe[field], canonical_medium)
    if recipe.get("matte_color") == "parchment":
        recipe["matte_color"] = "paper.stock"
    if isinstance(recipe.get("web_safe_fallback"), dict):
        fallback = dict(recipe["web_safe_fallback"])
        if isinstance(fallback.get("medium"), str):
            fallback["medium"] = normalize_legacy_medium_id(fallback["medium"])
        if isinstance(fallback.get("medium_color"), str):
            fallback["medium_color"] = normalize_legacy_color_token(
                fallback["medium_color"], fallback.get("medium", ""),
            )
        recipe["web_safe_fallback"] = fallback
    if isinstance(recipe.get("dials"), dict):
        dials = dict(recipe["dials"])
        for legacy_key in ("gmic_dot", "gmic-dot"):
            if legacy_key not in dials:
                continue
            if "halftone_dot" not in dials:
                dials["halftone_dot"] = dials[legacy_key]
                del dials[legacy_key]
        recipe["dials"] = dials
    return recipe


def _normalize_provider_name(name: str) -> str:
    return re.sub(r"^-+|-+$", "", re.sub(r"[^a-z0-9]+", "-", name.strip().lower()))


def is_hard_excluded_provider(name: str) -> bool:
    """Match excluded provider variants using the shared normalization rule."""
    candidates = [_normalize_provider_name(part) for part in (name, *name.split("/"))]
    excluded = (*HARD_EXCLUDED_PROVIDERS, "briaai-rmbg")
    for candidate in filter(None, candidates):
        for blocked in excluded:
            normalized = _normalize_provider_name(blocked)
            if (
                candidate == normalized or candidate.startswith(normalized)
                or candidate.replace("-", "") == normalized.replace("-", "")
                or candidate.replace("-", "").startswith(normalized.replace("-", ""))
            ):
                return True
    return False


# OKLab/OKLCH conversion constants and routines follow the public closed-form
# sRGB definition; derived colors are gamut-mapped by deterministic chroma search.
def hex_to_rgb(color: str) -> tuple[int, int, int]:
    if not STRICT_HEX_RE.fullmatch(color):
        raise ValueError("Expected strict #RRGGBB")
    return tuple(int(color[offset:offset + 2], 16) for offset in (1, 3, 5))  # type: ignore[return-value]


def rgb_to_hex(rgb: Iterable[float]) -> str:
    channels = [max(0, min(255, int(math.floor(float(channel) + 0.5)))) for channel in rgb]
    return "#" + "".join(f"{channel:02X}" for channel in channels)


def _srgb_linear(channel: float) -> float:
    return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4


def _linear_srgb(channel: float) -> float:
    return 12.92 * channel if channel <= 0.0031308 else 1.055 * channel ** (1 / 2.4) - 0.055


def _linear_rgb(rgb: Iterable[float]) -> tuple[float, float, float]:
    return tuple(_srgb_linear(channel / 255.0) for channel in rgb)  # type: ignore[return-value]


def _oklab(rgb: Iterable[float]) -> tuple[float, float, float]:
    r, g, b = _linear_rgb(rgb)
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l_, m_, s_ = math.cbrt(l), math.cbrt(m), math.cbrt(s)
    return (
        0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
        1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
        0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
    )


def _oklch_to_rgb(lightness: float, chroma: float, hue: float) -> tuple[float, float, float]:
    a, b = chroma * math.cos(hue), chroma * math.sin(hue)
    l_ = lightness + 0.3963377774 * a + 0.2158037573 * b
    m_ = lightness - 0.1055613458 * a - 0.0638541728 * b
    s_ = lightness - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    linear = (
        +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    )
    return tuple(_linear_srgb(channel) * 255.0 for channel in linear)  # type: ignore[return-value]


def _derive_color(rgb: tuple[int, int, int], *, dark: bool) -> str:
    lab_l, lab_a, lab_b = _oklab(rgb)
    chroma = math.hypot(lab_a, lab_b)
    hue = math.atan2(lab_b, lab_a)
    target_l = min(lab_l, 0.24) if dark else max(lab_l, 0.86)
    target_c = min(chroma * (0.72 if dark else 0.35), 0.08 if dark else 0.055)
    low, high = 0.0, 1.0
    candidate = _oklch_to_rgb(target_l, 0.0, hue)
    for _ in range(24):
        scale = (low + high) / 2
        trial = _oklch_to_rgb(target_l, target_c * scale, hue)
        if all(-0.001 <= channel <= 255.001 for channel in trial):
            candidate = trial
            low = scale
        else:
            high = scale
    return rgb_to_hex(candidate)


@dataclass(frozen=True)
class ResolvedSwatch:
    id: str
    hex: str
    deep_ink: str
    dyed_stock: str
    matte_pair: str


@dataclass(frozen=True)
class ResolvedPalette:
    """Validated structural colors plus deterministic per-swatch print defaults."""

    source: BandPalette
    ink_primary: str
    paper_stock: str
    paper_pulp: str
    swatches: tuple[ResolvedSwatch, ...]

    def swatch(self, swatch_id: str) -> ResolvedSwatch:
        """Resolve a declared swatch or derive equivalent roles for a core token."""
        for swatch in self.swatches:
            if swatch.id == swatch_id:
                return swatch
        if swatch_id in CORE_TOKEN_REFS:
            color = self.token_hex(swatch_id)
            rgb = hex_to_rgb(color)
            lab = _oklab(rgb)
            pair = max(
                self.swatches,
                key=lambda swatch: math.sqrt(sum(
                    (lab[axis] - _oklab(hex_to_rgb(swatch.hex))[axis]) ** 2 for axis in range(3)
                )),
            )
            return ResolvedSwatch(
                id=swatch_id, hex=color,
                deep_ink=_derive_color(rgb, dark=True), dyed_stock=_derive_color(rgb, dark=False),
                matte_pair=pair.id,
            )
        raise KeyError(swatch_id)

    def token_hex(self, reference: str) -> str:
        if reference == "ink.primary":
            return self.ink_primary
        if reference == "paper.stock":
            return self.paper_stock
        if reference == "paper.pulp":
            return self.paper_pulp
        return self.swatch(reference).hex

    def token_rgb(self, reference: str) -> tuple[int, int, int]:
        return hex_to_rgb(self.token_hex(reference))

    def for_role(self, role: str) -> tuple[ResolvedSwatch, ...]:
        return tuple(
            swatch for swatch, raw in zip(self.swatches, self.source["swatches"])
            if role in raw.get("$extensions", {}).get("snc.print", {}).get("roles", ())
        )

    def color_for(self, reference: str, role: str, *, derived: str = "hex") -> str:
        if reference != "auto":
            return self.token_hex(reference)
        choices = self.for_role(role) or self.swatches
        if not choices:
            return self.paper_stock
        return getattr(choices[0], derived)


def resolve_palette(palette: BandPalette) -> ResolvedPalette:
    """Resolve omitted deep-ink, dyed-stock, and matte-pair extensions in OKLCH."""
    canonical = parse_band_palette(palette)
    raw_swatches = canonical["swatches"]
    labs = [_oklab(hex_to_rgb(swatch["$value"]["hex"])) for swatch in raw_swatches]
    resolved: list[ResolvedSwatch] = []
    for index, swatch in enumerate(raw_swatches):
        extension = swatch.get("$extensions", {}).get("snc.print", {})
        rgb = hex_to_rgb(swatch["$value"]["hex"])
        pair = extension.get("mattePair")
        if pair is None:
            distances = [
                math.sqrt(sum((labs[index][axis] - labs[other][axis]) ** 2 for axis in range(3)))
                if other != index else -1.0
                for other in range(len(raw_swatches))
            ]
            pair = raw_swatches[max(range(len(distances)), key=lambda other: distances[other])]["id"]
        resolved.append(ResolvedSwatch(
            id=swatch["id"],
            hex=swatch["$value"]["hex"],
            deep_ink=extension.get("deepInk") or _derive_color(rgb, dark=True),
            dyed_stock=extension.get("dyedStock") or _derive_color(rgb, dark=False),
            matte_pair=pair,
        ))
    return ResolvedPalette(
        source=canonical,
        ink_primary=canonical["tokens"]["ink"]["primary"]["$value"]["hex"],
        paper_stock=canonical["tokens"]["paper"]["stock"]["$value"]["hex"],
        paper_pulp=canonical["tokens"]["paper"]["pulp"]["$value"]["hex"],
        swatches=tuple(resolved),
    )


# Read-only aliases ease migration for callers that use the TypeScript names.
parseBandPalette = parse_band_palette
parseLookRecipe = parse_look_recipe
formatDeterministicSeedInput = format_deterministic_seed_input
isHardExcludedProvider = is_hard_excluded_provider
normalizeLegacyLookRecipe = normalize_legacy_look_recipe
