"""Stage-2 native engines and deterministic NumPy/SciPy print treatments."""
from __future__ import annotations

import json
import os
import shutil
import signal
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Mapping, Sequence

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, shift

from .errors import EngineSubprocessError
from .io_safe import atomic_save_image, decode_image_safe, read_regular_bounded
from .schema import DEFAULT_TREATMENT_DIALS, STRICT_HEX_RE, ResolvedPalette, resolve_palette
from .tone import fast_gaussian_2d, gray01, paper_tex

SUBPROCESS_TIMEOUT_S = 45.0
MAX_ENGINE_DIAGNOSTICS = 64 * 1024
NATIVE_ENGINE_FOR_MEDIUM = {
    "bw-newsprint": "gimp-console",
    "cmyk-newsprint": "gimp-console",
    "bw-zine": "didder",
    "riso-poster": "didder",
    "palette-screenprint": "didder",
    "pop-halftone": "gmic",
}


@dataclass(frozen=True)
class MediumResult:
    """A rendered RGB sheet and the engine that actually produced it."""

    image: np.ndarray
    resolved_engine: str


def validate_hex_color(value: str) -> str:
    """Permit only strict six-digit colors at native and SVG boundaries."""
    if not isinstance(value, str) or not STRICT_HEX_RE.fullmatch(value):
        raise EngineSubprocessError("INVALID_HEX_COLOR", "Native engines require strict #RRGGBB colors")
    return value.upper()


def rotated_am_screen(luma_01: np.ndarray, period: float, angle_deg: float, shape: str = "diamond") -> np.ndarray:
    """Return ink coverage (one is ink) for a rotated amplitude-modulated screen."""
    height, width = luma_01.shape
    yy, xx = np.mgrid[:height, :width].astype(np.float32)
    theta = np.deg2rad(angle_deg)
    u = (xx * np.cos(theta) + yy * np.sin(theta)) / max(2.0, period)
    v = (-xx * np.sin(theta) + yy * np.cos(theta)) / max(2.0, period)
    fu = (u - np.floor(u)) - 0.5
    fv = (v - np.floor(v)) - 0.5
    if shape == "diamond":
        spot = 1.0 - (np.abs(fu) + np.abs(fv))
    elif shape == "cross":
        spot = 1.0 - np.minimum(np.abs(fu), np.abs(fv)) * 2.0
    elif shape == "pssquare":
        spot = 1.0 - np.maximum(np.abs(fu), np.abs(fv)) * 2.0
    else:
        spot = 1.0 - np.hypot(fu, fv) * 1.414
    return ((1.0 - luma_01) > (1.0 - np.clip(spot, 0.0, 1.0))).astype(np.float32)


def _hex_rgb(color: str) -> np.ndarray:
    color = validate_hex_color(color)
    return np.array([int(color[offset:offset + 2], 16) for offset in (1, 3, 5)], dtype=np.float32)


def _bayer_quantize(rgb: np.ndarray, palette: np.ndarray, strength: float) -> np.ndarray:
    matrix = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], dtype=np.float32)
    tiled = np.tile(matrix, (rgb.shape[0] // 4 + 1, rgb.shape[1] // 4 + 1))[:rgb.shape[0], :rgb.shape[1], None]
    perturbed = np.clip(rgb.astype(np.float32) + (tiled / 16.0 - 0.5) * 42.0 * strength, 0, 255)
    distances = ((perturbed[:, :, None, :] - palette[None, None, :, :]) ** 2).sum(axis=-1)
    return palette[np.argmin(distances, axis=-1)].astype(np.uint8)


def error_diffusion_quantize(
    rgb: np.ndarray,
    palette: np.ndarray,
    *,
    algorithm: str = "atkinson",
) -> np.ndarray:
    """Quantize to exact palette members with deterministic clean-room diffusion."""
    if algorithm == "bayer4":
        return _bayer_quantize(rgb, palette, 0.58)
    source = rgb.astype(np.float32).copy()
    output = np.empty_like(source, dtype=np.uint8)
    if algorithm == "floyd":
        weights = ((0, 1, 7 / 16), (1, -1, 3 / 16), (1, 0, 5 / 16), (1, 1, 1 / 16))
        divisor = 1.0
    elif algorithm == "sierra3":
        weights = (
            (0, 1, 5), (0, 2, 3), (1, -2, 2), (1, -1, 4), (1, 0, 5), (1, 1, 3), (1, 2, 2),
            (2, -1, 2), (2, 0, 3), (2, 1, 2),
        )
        divisor = 32.0
    else:
        weights = ((0, 1, 1), (0, 2, 1), (1, -1, 1), (1, 0, 1), (1, 1, 1), (2, 0, 1))
        divisor = 8.0
    height, width = source.shape[:2]
    for y in range(height):
        for x in range(width):
            old = source[y, x]
            distances = ((palette - old) ** 2).sum(axis=1)
            selected = palette[int(np.argmin(distances))]
            output[y, x] = selected.astype(np.uint8)
            error = (old - selected) / divisor
            for dy, dx, weight in weights:
                yy, xx = y + dy, x + dx
                if 0 <= yy < height and 0 <= xx < width:
                    source[yy, xx] += error * weight
    return output


def beer_lambert_overprint(paper_rgb: np.ndarray, layers: Sequence[tuple[np.ndarray, np.ndarray]]) -> np.ndarray:
    """Composite translucent ink coverages multiplicatively in linear light."""
    output = np.power(np.clip(paper_rgb / 255.0, 0.0, 1.0), 2.2)
    for ink_rgb, coverage in layers:
        ink = np.power(np.clip(ink_rgb / 255.0, 0.01, 1.0), 2.2)[None, None, :]
        amount = np.clip(coverage * 0.85, 0.0, 0.85)[..., None]
        output *= 1.0 - amount * (1.0 - ink)
    return np.clip(np.power(np.clip(output, 0.0, 1.0), 1 / 2.2) * 255.0, 0, 255)


class MediumEngine:
    """Dispatch all ten media with explicit native-engine resolution."""

    def __init__(
        self,
        palette: ResolvedPalette | dict[str, Any],
        *,
        strict_native_engines: bool = False,
        timeout_s: float = SUBPROCESS_TIMEOUT_S,
        binaries: Mapping[str, str] | None = None,
    ) -> None:
        self.palette = palette if isinstance(palette, ResolvedPalette) else resolve_palette(palette)
        self.strict_native_engines = strict_native_engines
        self.timeout_s = timeout_s
        self.binaries = dict(binaries or {})

    def _color(self, reference: str, role: str, *, derived: str = "hex") -> str:
        return validate_hex_color(self.palette.color_for(reference, role, derived=derived))

    def _palette_for(self, medium: str, color: str) -> list[str]:
        if medium in ("bw-zine", "bw-newsprint"):
            return [self.palette.ink_primary, self.palette.paper_stock]
        if medium == "riso-poster":
            swatch = self.palette.swatch(color) if color != "auto" else (self.palette.for_role("riso-ink") or self.palette.swatches)[0]
            return [swatch.deep_ink, swatch.hex, self.palette.paper_stock]
        if medium == "palette-screenprint":
            stops = self.palette.source.get("bindings", {}).get("screenprint", {}).get("stops")
            if not stops:
                stops = ["ink.primary", *(swatch.id for swatch in self.palette.swatches), "paper.stock"]
            return [self.palette.token_hex(stop) for stop in stops]
        raise EngineSubprocessError("ENGINE_FAILED", "The requested medium has no ordered dither palette")

    def render(
        self,
        medium: str,
        rgb: np.ndarray,
        *,
        dials: Mapping[str, Any] | None = None,
        medium_color: str = "auto",
        medium_engine: str = "auto",
        seed: int = 0,
    ) -> MediumResult:
        """Render one sheet; strict native mode never silently selects NumPy."""
        merged = {**DEFAULT_TREATMENT_DIALS, **dict(dials or {})}
        native = NATIVE_ENGINE_FOR_MEDIUM.get(medium)
        selected = native if medium_engine == "auto" and native is not None else medium_engine
        if selected == "auto":
            selected = "numpy"
        if selected in ("didder", "gimp-console", "gmic"):
            if selected != native:
                raise EngineSubprocessError("ENGINE_FAILED", "The selected native engine does not back this medium", {"medium": medium, "engine": selected})
            try:
                image = self._render_native(selected, medium, rgb, merged, medium_color, seed)
            except EngineSubprocessError as error:
                automatic_fallback = (
                    error.code == "ENGINE_BINARY_MISSING"
                    and medium_engine == "auto"
                    and not self.strict_native_engines
                )
                if not automatic_fallback:
                    raise
            else:
                return MediumResult(image, selected)
            selected = "numpy"
        if selected not in ("numpy", "clean-room"):
            raise EngineSubprocessError("ENGINE_FAILED", "Unknown medium engine", {"engine": selected})
        image = self._render_numpy(medium, rgb, merged, medium_color, seed, clean_room=selected == "clean-room")
        return MediumResult(image, selected)

    def _find_binary(self, engine: str) -> str:
        configured = self.binaries.get(engine)
        if configured:
            if os.path.sep in configured:
                path = Path(configured)
                if path.is_file() and not path.is_symlink() and os.access(path, os.X_OK):
                    return str(path)
            else:
                found = shutil.which(configured)
                if found:
                    return found
            raise EngineSubprocessError("ENGINE_BINARY_MISSING", "Configured native print binary is unavailable", {"engine": engine})
        names = {"gimp-console": ("gimp-console", "gimp-console-3.0"), "didder": ("didder",), "gmic": ("gmic",)}[engine]
        for name in names:
            found = shutil.which(name)
            if found:
                return found
        raise EngineSubprocessError("ENGINE_BINARY_MISSING", "Required native print binary is not installed", {"engine": engine})

    def _run(self, command: Sequence[str], output: Path, *, engine: str) -> None:
        """Run one engine with no shell, bounded diagnostics, and a hard deadline."""
        environment = {
            "PATH": os.environ.get("PATH", "/usr/local/bin:/usr/bin:/bin"),
            "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8", "HOME": str(output.parent),
            "TMPDIR": str(output.parent),
        }
        with tempfile.TemporaryDirectory(prefix=f"{engine}-io-", dir=output.parent) as io_dir:
            stdout_path, stderr_path = Path(io_dir) / "stdout.log", Path(io_dir) / "stderr.log"
            with stdout_path.open("wb") as stdout, stderr_path.open("wb") as stderr:
                try:
                    child = subprocess.Popen(
                        list(command), stdin=subprocess.DEVNULL, stdout=stdout, stderr=stderr,
                        close_fds=True, start_new_session=True, env=environment,
                    )
                    try:
                        code = child.wait(timeout=self.timeout_s)
                    except subprocess.TimeoutExpired:
                        os.killpg(child.pid, signal.SIGKILL)
                        child.wait()
                        raise EngineSubprocessError("ENGINE_TIMEOUT", "Native print engine exceeded its timeout", {"engine": engine})
                except FileNotFoundError as error:
                    raise EngineSubprocessError("ENGINE_BINARY_MISSING", "Native print binary disappeared before launch", {"engine": engine}) from error
                except OSError as error:
                    raise EngineSubprocessError("ENGINE_FAILED", "Native print engine could not start", {"engine": engine}) from error
            if stdout_path.stat().st_size > MAX_ENGINE_DIAGNOSTICS or stderr_path.stat().st_size > MAX_ENGINE_DIAGNOSTICS:
                raise EngineSubprocessError("ENGINE_FAILED", "Native engine diagnostics exceeded their bound", {"engine": engine})
            diagnostic = " ".join(read_regular_bounded(stderr_path, MAX_ENGINE_DIAGNOSTICS).decode("utf-8", errors="replace").split())[:4096]
            if code != 0:
                raise EngineSubprocessError("ENGINE_FAILED", "Native print engine failed", {"engine": engine, "diagnostic": diagnostic})
        if not output.is_file() or output.is_symlink():
            raise EngineSubprocessError("ENGINE_FAILED", "Native engine did not produce a regular output", {"engine": engine})

    def _render_native(
        self,
        engine: str,
        medium: str,
        rgb: np.ndarray,
        dials: dict[str, Any],
        color: str,
        seed: int,
    ) -> np.ndarray:
        binary = self._find_binary(engine)
        with tempfile.TemporaryDirectory(prefix="photo-medium-") as temporary:
            root = Path(temporary)
            source, partial, completed = root / "input.png", root / "output.partial.png", root / "output.png"
            atomic_save_image(source, Image.fromarray(rgb, mode="RGB"), format="PNG")
            if engine == "didder":
                palette = " ".join(validate_hex_color(value) for value in self._palette_for(medium, color))
                algorithm = {
                    "atkinson": "Atkinson", "sierra3": "Sierra3", "floyd": "FloydSteinberg",
                }.get(dials["dither_algo"])
                command = [
                    binary, "-i", str(source), "-o", str(partial), "-p", palette,
                    "-x", str(dials["dither_width"]), "-u", str(dials["upscale"] or 1),
                    "-s", f"{float(dials['dither_strength']):.3f}",
                ]
                command += ["bayer", "4x4"] if algorithm is None else ["edm", "-s", algorithm]
            elif engine == "gmic":
                dot = int(dials["halftone_dot"] or 8)
                command = [binary, str(source), "-fx_halftone", f"{dot},5,0,{float(dials['angle'])},0.5", "-output", str(partial)]
            else:
                model = "cmyk" if medium == "cmyk-newsprint" else "black-on-white"
                config = root / "gimp-job.json"
                config.write_text(json.dumps({
                    "input": str(source), "output": str(partial), "color-model": model,
                    "period": float(dials["period"]), "angle": float(dials["angle"]), "pattern": dials["pattern"],
                }), encoding="utf-8")
                script = (
                    "import json,gi;gi.require_version('Gimp','3.0');gi.require_version('Gio','2.0');"
                    "from gi.repository import Gimp,Gio;"
                    f"j=json.load(open({str(config)!r}));"
                    "im=Gimp.file_load(Gimp.RunMode.NONINTERACTIVE,Gio.File.new_for_path(j['input']));"
                    "layer=im.get_layers()[0];f=Gimp.DrawableFilter.new(layer,'gegl:newsprint','Newsprint');c=f.get_config();"
                    "[c.set_property(k,j[k]) for k in ('color-model','pattern')];"
                    "c.set_property('period',float(j['period']));c.set_property('angle',float(j['angle']));"
                    "layer.merge_filter(f);Gimp.file_save(Gimp.RunMode.NONINTERACTIVE,im,Gio.File.new_for_path(j['output']),None);im.delete()"
                )
                command = [binary, "-i", "--batch-interpreter=python-fu-eval", "-b", script, "--quit"]
            self._run(command, partial, engine=engine)
            os.replace(partial, completed)
            image = decode_image_safe(completed)
            array = np.asarray(image.resize((rgb.shape[1], rgb.shape[0]), Image.Resampling.NEAREST), dtype=np.uint8)
            image.close()
            return array.copy()

    def _render_numpy(
        self,
        medium: str,
        rgb: np.ndarray,
        dials: dict[str, Any],
        color: str,
        seed: int,
        *,
        clean_room: bool,
    ) -> np.ndarray:
        height, width = rgb.shape[:2]
        scale = max(height, width) / 1000.0
        period = max(3.0, float(dials["period"]) * scale)
        angle = float(dials["angle"])
        stock = _hex_rgb(self.palette.paper_stock)
        ink = _hex_rgb(self.palette.ink_primary)
        luma = gray01(rgb)
        if medium in ("bw-zine", "riso-poster", "palette-screenprint"):
            palette = np.array([_hex_rgb(value) for value in self._palette_for(medium, color)], dtype=np.float32)
            if clean_room:
                return error_diffusion_quantize(rgb, palette, algorithm=dials["dither_algo"])
            return _bayer_quantize(rgb, palette, float(dials["dither_strength"]))
        if medium == "bw-newsprint":
            screen = rotated_am_screen(luma, period, angle, dials["pattern"])
            screen = gaussian_filter(screen, sigma=0.35)
            paper = paper_tex(height, width, stock, amp=6.0, seed=seed)
            return np.clip(paper * (1.0 - screen[..., None]) + ink[None, None, :] * screen[..., None], 0, 255).astype(np.uint8)
        if medium == "xerox-flyer":
            smooth = fast_gaussian_2d(luma, max(0.85, 1.30 * scale))
            edge = smooth - fast_gaussian_2d(smooth, max(3.0, 6.0 * scale))
            bias = float(dials["xerox_bias"] or 0.0)
            threshold = 0.382 - bias * 0.65
            toner = (smooth + edge * 0.55 < threshold).astype(np.float32)
            toner = gaussian_filter(toner, sigma=0.48)
            swatch = self.palette.swatch(color) if color != "auto" else (self.palette.for_role("xerox-stock") or self.palette.swatches)[0]
            dyed = _hex_rgb(swatch.dyed_stock)
            paper = paper_tex(height, width, dyed, amp=8.2, seed=seed)
            return np.clip(paper * (1.0 - toner[..., None] * 0.92) + ink[None, None, :] * toner[..., None] * 0.92, 0, 255).astype(np.uint8)
        if medium == "riso-2drum":
            swatch = self.palette.swatch(color) if color != "auto" else (self.palette.for_role("riso-ink") or self.palette.swatches)[0]
            spot, dark = _hex_rgb(swatch.hex), _hex_rgb(swatch.deep_ink)
            dark_density = np.clip(1.0 - luma / 0.60, 0.0, 1.0)
            light_density = np.clip(1.0 - (luma - 0.14) / 0.82, 0.0, 1.0)
            first = rotated_am_screen(1.0 - dark_density, period, angle, "diamond")
            second = rotated_am_screen(1.0 - light_density, period, (angle - 30.0) % 90.0, "circle")
            drift = float(dials["plate_drift"]) * scale
            second = shift(second, shift=(drift * 0.85, -drift), order=1, mode="constant", cval=0.0)
            paper = paper_tex(height, width, stock, amp=6.5, seed=seed)
            return beer_lambert_overprint(paper, ((spot, second), (dark, first))).astype(np.uint8)
        if medium == "sunprint":
            swatch = self.palette.swatch(color) if color != "auto" else (self.palette.for_role("sunprint-ink") or self.palette.swatches)[0]
            middle, deep = _hex_rgb(swatch.hex), _hex_rgb(swatch.deep_ink)
            exposure = np.clip((1.0 - luma - 0.05) / 0.90, 0.0, 1.0)
            density = exposure ** 1.65
            density = density / np.maximum(1e-5, density + 0.35 * (1.0 - density))
            noise = np.random.default_rng(seed).normal(0, 0.075, (height, width)).astype(np.float32)
            density = np.clip(density + gaussian_filter(noise, sigma=max(2.0, 3.5 * scale)) * (0.3 + 0.7 * density), 0.0, 1.0)
            first = np.clip(density * 2.0, 0.0, 1.0)[..., None]
            second = np.clip((density - 0.5) * 2.0, 0.0, 1.0)[..., None]
            paper = paper_tex(height, width, stock, amp=5.8, seed=seed)
            continuous = (paper * (1.0 - first) + middle * first) * (1.0 - second) + deep * second
            dot_mix = float(dials["dot_mix"])
            if dot_mix > 0.01:
                dots = rotated_am_screen(luma, period, angle, "diamond")[..., None]
                screened = paper * (1.0 - dots) + deep * dots
                continuous = continuous * (1.0 - dot_mix) + screened * dot_mix
            return np.clip(continuous, 0, 255).astype(np.uint8)
        if medium == "pop-halftone":
            normalized = rgb.astype(np.float32) / 255.0
            channels = []
            for index, channel_angle in enumerate((angle, (angle + 15) % 90, (angle + 45) % 90)):
                coverage = rotated_am_screen(normalized[..., index], max(4.0, float(dials["halftone_dot"] or 8) * scale), channel_angle, "circle")
                channels.append(1.0 - coverage)
            return np.rint(np.stack(channels, axis=-1) * 255.0).astype(np.uint8)
        if medium == "cmyk-newsprint":
            # Each channel screens its own ink coverage. Dark source pixels thus
            # produce dark plates; the retired fallback screened the inverse.
            normalized = rgb.astype(np.float32) / 255.0
            cyan, magenta, yellow = 1.0 - normalized[..., 0], 1.0 - normalized[..., 1], 1.0 - normalized[..., 2]
            black = np.minimum(np.minimum(cyan, magenta), yellow)
            denominator = np.maximum(1.0 - black, 1e-5)
            cyan, magenta, yellow = (cyan - black) / denominator, (magenta - black) / denominator, (yellow - black) / denominator
            drift = float(dials["plate_drift"]) * scale
            plates = (
                (cyan, 15.0, (0.0, 0.0)), (magenta, 75.0, (drift * 0.45, drift * 0.75)),
                (yellow, 0.0, (-drift * 0.40, -drift * 0.65)), (black, 45.0, (0.0, 0.0)),
            )
            coverage = []
            for density, plate_angle, offset in plates:
                screened = rotated_am_screen(1.0 - density, period * 1.06, plate_angle, "diamond")
                coverage.append(shift(screened, shift=offset, order=0, mode="nearest") if offset != (0.0, 0.0) else screened)
            c, m, y, k = coverage
            paper = paper_tex(height, width, stock, amp=5.8, seed=seed) / 255.0
            printed = paper.copy()
            printed[..., 0] *= 1.0 - c
            printed[..., 1] *= 1.0 - m
            printed[..., 2] *= 1.0 - y
            printed *= 1.0 - k[..., None]
            return np.rint(np.clip(printed, 0.0, 1.0) * 255.0).astype(np.uint8)
        if medium == "brand-photo":
            array = normalized = rgb.astype(np.float32) / 255.0
            if dials["ra4_halation"]:
                linear = np.power(array, 2.2)
                highlights = np.clip((0.299 * linear[..., 0] + 0.587 * linear[..., 1] + 0.114 * linear[..., 2] - 0.72) / 0.28, 0.0, 1.0)
                halo = gaussian_filter(highlights, sigma=max(3.0, 7.0 * scale))
                linear[..., 0] = np.clip(linear[..., 0] + halo * 0.25, 0.0, 1.0)
                array = np.power(linear, 1 / 2.2)
            luminance = (0.299 * array[..., 0] + 0.587 * array[..., 1] + 0.114 * array[..., 2])[..., None]
            bindings = self.palette.source.get("bindings", {}).get("grade", {})
            shadow = _hex_rgb(self.palette.token_hex(bindings.get("shadow", "ink.primary"))) / 255.0
            highlight = _hex_rgb(self.palette.token_hex(bindings.get("highlight", "paper.stock"))) / 255.0
            low = np.clip((0.45 - luminance) / 0.45, 0.0, 1.0)
            high = np.clip((luminance - 0.58) / 0.42, 0.0, 1.0)
            graded = array * (1.0 - 0.24 * low) + shadow * (0.24 * low)
            graded = graded * (1.0 - 0.26 * high) + highlight * (0.26 * high)
            grain = np.random.default_rng(seed).normal(0, 0.023, (height, width, 1))
            return np.rint(np.clip(graded + grain, 0.0, 1.0) * 255.0).astype(np.uint8)
        raise EngineSubprocessError("ENGINE_FAILED", "Unknown print medium", {"medium": medium})
