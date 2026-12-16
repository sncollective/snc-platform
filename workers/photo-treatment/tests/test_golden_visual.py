from __future__ import annotations

import hashlib
import json
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image

from snc_photo_treatment.compose import compose_photo, stream_photo_results
from snc_photo_treatment.cut import MAX_SVG_BYTES
from snc_photo_treatment.mediums import MediumEngine
from snc_photo_treatment.schema import resolve_palette

from support import FIXTURES, alpha_iou, load_fixture, mae, make_palette, make_recipe, ssim


class GoldenVisualTests(unittest.TestCase):
    maxDiff = None

    def test_five_synthetic_golden_rgb_mask_pairs(self) -> None:
        expected_metrics = json.loads((FIXTURES / "golden-metrics.json").read_text())
        recipes = (
            make_recipe(medium="brand-photo", cut_mode="clean"),
            make_recipe(medium="palette-screenprint", medium_engine="clean-room", cut_mode="scissor"),
            make_recipe(medium="cmyk-newsprint", cut_mode="ripped"),
            make_recipe(medium="bw-newsprint", cut_mode="paper-cut", emit_svg=True),
            make_recipe(medium="riso-2drum", medium_color="river", cut_mode="torn-rect", matte_mode="silhouette", matte_color="auto"),
        )
        for index, recipe in enumerate(recipes):
            with self.subTest(fixture=index):
                rgb, mask = load_fixture(index)
                golden_path = FIXTURES / f"golden-{index}.png"
                self.assertEqual(hashlib.sha256(golden_path.read_bytes()).hexdigest(), expected_metrics[str(index)]["sha256"])
                with Image.open(golden_path) as golden_image:
                    expected = np.asarray(golden_image.convert("RGBA"), dtype=np.uint8).copy()
                recipe["seed_input"]["canonical_variant_key"] = f"golden-{index}"
                with tempfile.TemporaryDirectory() as temporary:
                    result = compose_photo(rgb, mask, recipe, output_dir=Path(temporary), seed=100 + index, overwrite=True)
                    actual = np.asarray(result.image.convert("RGBA"), dtype=np.uint8).copy()
                    if recipe["emit_svg"]:
                        self.assertGreaterEqual(len(result.svg_paths), 1)
                        for svg_path in result.svg_paths:
                            self.assertLessEqual(svg_path.stat().st_size, MAX_SVG_BYTES)
                            ET.fromstring(svg_path.read_text(encoding="utf-8"))
                    result.image.close()
                self.assertEqual(actual.shape, expected.shape)
                measured = {"ssim": ssim(expected, actual), "mae": mae(expected, actual), "alpha_iou": alpha_iou(expected, actual)}
                self.assertGreaterEqual(measured["ssim"], 0.999999)
                self.assertLessEqual(measured["mae"], 0.000001)
                self.assertEqual(measured["alpha_iou"], 1.0)
                self.assertEqual(measured["ssim"], expected_metrics[str(index)]["ssim"])
                self.assertLessEqual(measured["mae"], expected_metrics[str(index)]["mae"])


    def test_quantized_golden_contains_only_declared_palette(self) -> None:
        palette = resolve_palette(make_palette())
        rgb, mask = load_fixture(1)
        rendered = MediumEngine(palette).render("palette-screenprint", rgb, medium_engine="clean-room")
        actual = {tuple(pixel) for pixel in rendered.image.reshape(-1, 3)}
        expected = {palette.token_rgb(reference) for reference in palette.source["bindings"]["screenprint"]["stops"]}
        self.assertTrue(actual <= expected)

    def test_streaming_processes_one_item_at_a_time(self) -> None:
        events = []
        def process(value):
            events.append(value)
            return value * 2
        stream = stream_photo_results((1, 2, 3), process)
        self.assertEqual(events, [])
        self.assertEqual(next(stream), 2)
        self.assertEqual(events, [1])
        self.assertEqual(list(stream), [4, 6])


if __name__ == "__main__":
    unittest.main()
