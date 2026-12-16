from __future__ import annotations

import io
import json
import os
import struct
import tempfile
import unittest
import zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms

from snc_photo_treatment.errors import ImageIngestError
from snc_photo_treatment.io_safe import (
    MAX_IMAGE_PIXELS,
    atomic_save_image,
    atomic_write_bytes,
    atomic_write_json,
    decode_image_safe,
    read_regular_bounded,
    resolve_confined_path,
)


class SafeImageTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)

    def tearDown(self) -> None:
        self.temporary.cleanup()

    def test_path_traversal_absolute_and_symlink_are_rejected(self) -> None:
        for value in ("../secret.png", "/etc/passwd", "a/../../b.png", ""):
            with self.subTest(value=value), self.assertRaises(ImageIngestError) as caught:
                resolve_confined_path(self.root, value)
            self.assertEqual(caught.exception.code, "IMAGE_PATH_TRAVERSAL")
        outside = self.root.parent / "outside-photo.png"
        Image.new("RGB", (2, 2)).save(outside)
        (self.root / "link.png").symlink_to(outside)
        with self.assertRaises(ImageIngestError) as caught:
            resolve_confined_path(self.root, "link.png")
        self.assertEqual(caught.exception.code, "IMAGE_SYMLINK_REJECTED")
        with self.assertRaises(ImageIngestError):
            read_regular_bounded(self.root / "link.png")

    def test_pixel_cap_is_checked_before_decode(self) -> None:
        path = self.root / "large.png"
        Image.new("RGB", (40, 30), (1, 2, 3)).save(path)
        with self.assertRaises(ImageIngestError) as caught:
            decode_image_safe(path, max_pixels=100)
        self.assertEqual(caught.exception.code, "IMAGE_TOO_LARGE")
        self.assertEqual(MAX_IMAGE_PIXELS, 36_000_000)

    def test_animated_gif_is_rejected(self) -> None:
        path = self.root / "animated.gif"
        frames = [Image.new("RGB", (8, 8), color) for color in ((255, 0, 0), (0, 255, 0))]
        frames[0].save(path, save_all=True, append_images=frames[1:], duration=10, loop=0)
        with self.assertRaises(ImageIngestError) as caught:
            decode_image_safe(path)
        self.assertEqual(caught.exception.code, "IMAGE_ANIMATED_REJECTED")

    def test_exif_orientation_is_applied(self) -> None:
        path = self.root / "oriented.jpg"
        image = Image.new("RGB", (7, 3), (100, 100, 100))
        exif = Image.Exif()
        exif[274] = 6
        image.save(path, exif=exif)
        decoded = decode_image_safe(path)
        self.assertEqual(decoded.size, (3, 7))

    def test_icc_conversion_and_corrupt_profile_failure(self) -> None:
        valid = self.root / "icc.jpg"
        profile = ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes()
        Image.new("RGB", (4, 4), (20, 100, 180)).save(valid, icc_profile=profile)
        self.assertEqual(decode_image_safe(valid).mode, "RGB")
        corrupt = self.root / "corrupt.jpg"
        Image.new("RGB", (4, 4)).save(corrupt, icc_profile=b"not-an-icc-profile")
        with self.assertRaises(ImageIngestError) as caught:
            decode_image_safe(corrupt)
        self.assertEqual(caught.exception.code, "IMAGE_COLOR_PROFILE_FAILED")

    def test_pillow_decompression_bomb_is_typed_as_too_large(self) -> None:
        def chunk(kind: bytes, payload: bytes) -> bytes:
            return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", zlib.crc32(kind + payload))

        header = struct.pack(">IIBBBBB", 20_000, 10_000, 8, 2, 0, 0, 0)
        path = self.root / "bomb.png"
        path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IEND", b""))
        with self.assertRaises(ImageIngestError) as caught:
            decode_image_safe(path)
        self.assertEqual(caught.exception.code, "IMAGE_TOO_LARGE")

    def test_incompatible_icc_transform_is_typed_as_color_failure(self) -> None:
        path = self.root / "lab-profile.jpg"
        profile = ImageCms.ImageCmsProfile(ImageCms.createProfile("LAB")).tobytes()
        Image.new("RGB", (4, 4), (20, 100, 180)).save(path, icc_profile=profile)
        with self.assertRaises(ImageIngestError) as caught:
            decode_image_safe(path)
        self.assertEqual(caught.exception.code, "IMAGE_COLOR_PROFILE_FAILED")

    def test_16_bit_png_normalizes_full_range(self) -> None:
        path = self.root / "sixteen.png"
        array = np.array([[0, 32768], [65535, 16384]], dtype=np.uint16)
        Image.fromarray(array, mode="I;16").save(path)
        decoded = decode_image_safe(path)
        values = np.asarray(decoded)
        self.assertEqual(decoded.mode, "RGB")
        self.assertEqual(int(values[0, 0, 0]), 0)
        self.assertEqual(int(values[1, 0, 0]), 255)
        self.assertTrue(126 <= int(values[0, 1, 0]) <= 129)

    def test_rgba_composites_over_declared_paper(self) -> None:
        path = self.root / "alpha.png"
        Image.fromarray(np.array([[[255, 0, 0, 0], [255, 0, 0, 128]]], dtype=np.uint8), mode="RGBA").save(path)
        decoded = decode_image_safe(path, paper_rgb=(10, 200, 30))
        pixels = np.asarray(decoded)
        self.assertEqual(tuple(pixels[0, 0]), (10, 200, 30))
        self.assertTrue(125 <= int(pixels[0, 1, 0]) <= 135)
        self.assertTrue(95 <= int(pixels[0, 1, 1]) <= 105)

    def test_corrupt_image_and_nonregular_input_fail_closed(self) -> None:
        path = self.root / "bad.png"
        path.write_bytes(b"not an image")
        with self.assertRaises(ImageIngestError) as caught:
            decode_image_safe(path)
        self.assertEqual(caught.exception.code, "IMAGE_DECODE_FAILED")
        with self.assertRaises(ImageIngestError):
            read_regular_bounded(self.root)

    def test_atomic_bytes_json_and_image_replace_complete_files(self) -> None:
        target = self.root / "nested" / "output.bin"
        atomic_write_bytes(target, b"first")
        atomic_write_bytes(target, b"second")
        self.assertEqual(target.read_bytes(), b"second")
        self.assertEqual(list(target.parent.glob("*.tmp")), [])
        json_path = self.root / "report.json"
        atomic_write_json(json_path, {"b": 1, "a": 2})
        self.assertEqual(json.loads(json_path.read_text()), {"a": 2, "b": 1})
        image_path = self.root / "image.png"
        atomic_save_image(image_path, Image.new("RGB", (3, 2), (1, 2, 3)), format="PNG")
        with Image.open(image_path) as image:
            self.assertEqual(image.size, (3, 2))


if __name__ == "__main__":
    unittest.main()
