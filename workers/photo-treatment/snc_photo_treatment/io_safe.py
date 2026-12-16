"""Confined paths, bounded single-pass image decoding, and atomic outputs."""
from __future__ import annotations

import errno
import hashlib
import io
import json
import os
import stat
import tempfile
from pathlib import Path, PurePosixPath
from typing import Any

import numpy as np
from PIL import Image, ImageCms, ImageOps, UnidentifiedImageError

from .errors import ImageIngestError

MAX_IMAGE_PIXELS = 36_000_000
MAX_STAGED_JSON_BYTES = 256 * 1024
MAX_IMAGE_BYTES = 128 * 1024 * 1024


def resolve_confined_path(root: Path, rel_path: str) -> Path:
    """Resolve a relative staged path without traversal or symlink escapes."""
    if not isinstance(rel_path, str) or not rel_path or "\x00" in rel_path:
        raise ImageIngestError("IMAGE_PATH_TRAVERSAL", "A non-empty relative path is required")
    relative = PurePosixPath(rel_path)
    if relative.is_absolute() or any(part in ("", ".", "..") for part in relative.parts):
        raise ImageIngestError("IMAGE_PATH_TRAVERSAL", "Path traversal is not permitted", {"path": rel_path})
    root = root.resolve()
    candidate = root.joinpath(*relative.parts)
    current = root
    for part in relative.parts:
        current = current / part
        try:
            if stat.S_ISLNK(os.lstat(current).st_mode):
                raise ImageIngestError("IMAGE_SYMLINK_REJECTED", "Symlinks are not accepted in staged paths", {"path": rel_path})
        except FileNotFoundError:
            break
    try:
        candidate.resolve(strict=False).relative_to(root)
    except (OSError, ValueError) as error:
        raise ImageIngestError("IMAGE_PATH_TRAVERSAL", "Path escapes the staged root", {"path": rel_path}) from error
    return candidate


def open_regular_nofollow(path: Path) -> int:
    """Open one regular file without following a final-component symlink."""
    try:
        descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
    except OSError as error:
        code = "IMAGE_SYMLINK_REJECTED" if error.errno == errno.ELOOP else "IMAGE_DECODE_FAILED"
        raise ImageIngestError(code, "Staged file could not be opened safely", {"path": str(path)}) from error
    try:
        details = os.fstat(descriptor)
        if not stat.S_ISREG(details.st_mode):
            raise ImageIngestError("IMAGE_DECODE_FAILED", "Staged input is not a regular file", {"path": str(path)})
    except Exception:
        os.close(descriptor)
        raise
    return descriptor


def read_regular_bounded(path: Path, limit: int = MAX_IMAGE_BYTES) -> bytes:
    """Read at most ``limit`` bytes from one already-confined regular file."""
    descriptor = open_regular_nofollow(path)
    try:
        details = os.fstat(descriptor)
        if details.st_size > limit:
            raise ImageIngestError("IMAGE_TOO_LARGE", "Staged file exceeds its byte bound", {"limit": limit})
        chunks: list[bytes] = []
        remaining = limit + 1
        while remaining > 0:
            chunk = os.read(descriptor, min(64 * 1024, remaining))
            if not chunk:
                break
            chunks.append(chunk)
            remaining -= len(chunk)
        data = b"".join(chunks)
        if len(data) > limit:
            raise ImageIngestError("IMAGE_TOO_LARGE", "Staged file exceeds its byte bound", {"limit": limit})
        return data
    finally:
        os.close(descriptor)


def read_json_regular(path: Path, limit: int = MAX_STAGED_JSON_BYTES) -> Any:
    """Read a bounded UTF-8 JSON document from a no-follow regular file."""
    try:
        return json.loads(read_regular_bounded(path, limit).decode("utf-8"))
    except (UnicodeError, json.JSONDecodeError) as error:
        raise ImageIngestError("IMAGE_DECODE_FAILED", "Staged JSON is invalid") from error


def _normalize_numeric_image(image: Image.Image) -> Image.Image:
    """Normalize Pillow integer/float scientific modes to visible 8-bit range."""
    if image.mode not in ("I;16", "I;16B", "I;16L", "I", "F"):
        return image
    array = np.asarray(image)
    finite = np.asarray(array[np.isfinite(array)], dtype=np.float64)
    if finite.size == 0:
        return Image.new("L", image.size, 0)
    if image.mode in ("I;16", "I;16B", "I;16L"):
        low, high = 0.0, 65535.0
    else:
        low, high = float(finite.min()), float(finite.max())
        if high <= low:
            high = low + 1.0
    normalized = np.clip((array.astype(np.float64) - low) / (high - low), 0.0, 1.0)
    return Image.fromarray(np.rint(normalized * 255.0).astype(np.uint8), mode="L")


def _apply_icc_to_srgb(image: Image.Image) -> Image.Image:
    profile = image.info.get("icc_profile")
    if not profile:
        return image
    try:
        source = ImageCms.ImageCmsProfile(io.BytesIO(profile))
        target = ImageCms.createProfile("sRGB")
        converted = ImageCms.profileToProfile(image, source, target, outputMode="RGB")
        converted.info["icc_profile"] = ImageCms.ImageCmsProfile(target).tobytes()
        return converted
    except (ImageCms.PyCMSError, OSError, ValueError, TypeError) as error:
        raise ImageIngestError("IMAGE_COLOR_PROFILE_FAILED", "The embedded ICC profile is invalid") from error


def decode_image_safe(
    source: Path | bytes,
    *,
    paper_rgb: tuple[int, int, int] = (255, 255, 255),
    max_pixels: int = MAX_IMAGE_PIXELS,
    max_dim: int | None = None,
    max_bytes: int = MAX_IMAGE_BYTES,
) -> Image.Image:
    """Decode one still image once, normalize color, and return an owned RGB image.

    Pixel dimensions are checked before ``load`` so decompression bombs fail
    before allocating their full raster. Alpha is composited over the declared
    paper color rather than an implicit black background.
    """
    data = read_regular_bounded(source, max_bytes) if isinstance(source, Path) else source
    if len(data) > max_bytes:
        raise ImageIngestError("IMAGE_TOO_LARGE", "Encoded image exceeds its byte bound", {"limit": max_bytes})
    buffer = io.BytesIO(data)
    try:
        with Image.open(buffer) as opened:
            if bool(getattr(opened, "is_animated", False)) or int(getattr(opened, "n_frames", 1)) > 1:
                raise ImageIngestError("IMAGE_ANIMATED_REJECTED", "Animated or multi-frame images are not accepted")
            if opened.width <= 0 or opened.height <= 0 or opened.width * opened.height > max_pixels:
                raise ImageIngestError(
                    "IMAGE_TOO_LARGE", "Image exceeds the decoded pixel bound",
                    {"width": opened.width, "height": opened.height, "max_pixels": max_pixels},
                )
            transposed = ImageOps.exif_transpose(opened)
            try:
                normalized = _normalize_numeric_image(transposed)
                if normalized is not transposed:
                    normalized.info.update(transposed.info)
                has_alpha = normalized.mode in ("RGBA", "LA") or "transparency" in normalized.info
                if normalized.info.get("icc_profile"):
                    alpha = normalized.convert("RGBA").getchannel("A") if has_alpha else None
                    color_managed = _apply_icc_to_srgb(normalized.convert("RGB"))
                    if alpha is not None:
                        color_managed.putalpha(alpha)
                    normalized = color_managed
                if has_alpha:
                    rgba = normalized.convert("RGBA")
                    paper = Image.new("RGBA", rgba.size, (*paper_rgb, 255))
                    image = Image.alpha_composite(paper, rgba).convert("RGB")
                else:
                    image = normalized.convert("RGB")
                image.load()
                result = image.copy()
            finally:
                if transposed is not opened:
                    transposed.close()
        if max_dim is not None:
            if max_dim <= 0:
                raise ValueError("max_dim must be positive")
            if max(result.size) > max_dim:
                result.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
        return result
    except ImageIngestError:
        raise
    except Image.DecompressionBombError as error:
        raise ImageIngestError("IMAGE_TOO_LARGE", "Image exceeds Pillow's decoded pixel safety bound") from error
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as error:
        raise ImageIngestError("IMAGE_DECODE_FAILED", "Image decoding failed") from error
    finally:
        buffer.close()


def atomic_write_bytes(path: Path, data: bytes) -> None:
    """Write a sibling temporary file, fsync it, and atomically replace the target."""
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
    temporary = Path(temporary_name)
    try:
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
        try:
            directory_fd = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
            try:
                os.fsync(directory_fd)
            finally:
                os.close(directory_fd)
        except OSError:
            pass
    finally:
        temporary.unlink(missing_ok=True)


def atomic_write_json(path: Path, value: Any) -> None:
    """Serialize stable UTF-8 JSON and commit it atomically."""
    atomic_write_bytes(path, (json.dumps(value, indent=2, sort_keys=True, allow_nan=False) + "\n").encode("utf-8"))


def atomic_save_image(path: Path, image: Image.Image, **save_options: Any) -> None:
    """Encode an image completely before atomically exposing its output path."""
    buffer = io.BytesIO()
    try:
        image.save(buffer, **save_options)
        atomic_write_bytes(path, buffer.getvalue())
    finally:
        buffer.close()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    return sha256_bytes(read_regular_bounded(path))


def image_to_array(image: Image.Image) -> np.ndarray:
    """Copy a PIL raster into an immutable-by-convention uint8 RGB array."""
    return np.array(image, dtype=np.uint8, copy=True)
