from __future__ import annotations

import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image

from snc_photo_treatment.cli import _dial_overrides, build_parser, main as cli_main
from snc_photo_treatment.compose import compose_photo
from snc_photo_treatment.cut import (
    cut_printed_sheet,
    emit_cutpath_svg,
    emit_svg_assets,
    tear_pulp_base_rgb,
)
from snc_photo_treatment.errors import EngineSubprocessError, SvgLimitError
from snc_photo_treatment.mediums import MediumEngine, error_diffusion_quantize
from snc_photo_treatment.routing import filter_mediums, seed_for_variant
from snc_photo_treatment.schema import (
    CORE_TOKEN_REFS,
    CUT_MODES,
    MEDIUM_IDS,
    STRICT_HEX_RE,
    TOKEN_PARAMETERIZED_MEDIUM_IDS,
    parse_look_recipe,
    resolve_palette,
)

from support import make_palette, make_recipe, synthetic_photo


class MediumTests(unittest.TestCase):
    def setUp(self) -> None:
        self.rgb, self.mask = synthetic_photo(0)
        self.palette = make_palette()
        self.engine = MediumEngine(self.palette)

    def test_all_ten_mediums_render_deterministically_without_binaries(self) -> None:
        for medium in MEDIUM_IDS:
            with self.subTest(medium=medium):
                color = "river" if medium in ("xerox-flyer", "riso-poster", "riso-2drum", "sunprint") else "auto"
                first = self.engine.render(medium, self.rgb, medium_color=color, medium_engine="numpy", seed=9)
                second = self.engine.render(medium, self.rgb, medium_color=color, medium_engine="numpy", seed=9)
                self.assertEqual(first.image.shape, self.rgb.shape)
                self.assertEqual(first.image.dtype, np.uint8)
                self.assertEqual(first.resolved_engine, "numpy")
                self.assertTrue(np.array_equal(first.image, second.image))

    def test_cmyk_fallback_is_not_inverted(self) -> None:
        dark = np.zeros((16, 16, 3), dtype=np.uint8)
        light = np.full((16, 16, 3), 255, dtype=np.uint8)
        dark_result = self.engine.render("cmyk-newsprint", dark, medium_engine="numpy").image
        light_result = self.engine.render("cmyk-newsprint", light, medium_engine="numpy").image
        self.assertLess(float(dark_result.mean()), 30.0)
        self.assertGreater(float(light_result.mean()), 180.0)
        self.assertLess(float(dark_result.mean()), float(light_result.mean()))

    def test_clean_room_quantization_uses_exact_palette_members(self) -> None:
        result = self.engine.render("palette-screenprint", self.rgb, medium_engine="clean-room")
        colors = {tuple(pixel) for pixel in result.image.reshape(-1, 3)}
        expected = {tuple(int(value) for value in resolve_palette(self.palette).token_rgb(ref)) for ref in self.palette["bindings"]["screenprint"]["stops"]}
        self.assertTrue(colors <= expected)
        self.assertGreater(len(colors), 1)

    def test_strict_auto_native_engine_fails_closed_when_missing(self) -> None:
        engine = MediumEngine(self.palette, strict_native_engines=True, binaries={"didder": "/definitely/missing/didder"})
        with self.assertRaises(EngineSubprocessError) as caught:
            engine.render("bw-zine", self.rgb, medium_engine="auto")
        self.assertEqual(caught.exception.code, "ENGINE_BINARY_MISSING")
        fallback = engine.render("bw-zine", self.rgb, medium_engine="numpy")
        self.assertEqual(fallback.resolved_engine, "numpy")

    def test_non_strict_auto_falls_back_only_for_a_missing_binary(self) -> None:
        engine = MediumEngine(self.palette, strict_native_engines=False, binaries={"didder": "/definitely/missing/didder"})
        fallback = engine.render("bw-zine", self.rgb, medium_engine="auto")
        self.assertEqual(fallback.resolved_engine, "numpy")
        with self.assertRaises(EngineSubprocessError) as caught:
            engine.render("bw-zine", self.rgb, medium_engine="didder")
        self.assertEqual(caught.exception.code, "ENGINE_BINARY_MISSING")

    def test_core_color_tokens_derive_print_roles_for_parameterized_mediums(self) -> None:
        resolved = resolve_palette(self.palette)
        for reference in CORE_TOKEN_REFS:
            structural = resolved.swatch(reference)
            self.assertEqual(structural.hex, resolved.token_hex(reference))
            self.assertRegex(structural.deep_ink, STRICT_HEX_RE)
            self.assertRegex(structural.dyed_stock, STRICT_HEX_RE)
            for medium in TOKEN_PARAMETERIZED_MEDIUM_IDS:
                with self.subTest(reference=reference, medium=medium):
                    result = self.engine.render(medium, self.rgb, medium_color=reference, medium_engine="numpy")
                    self.assertEqual(result.image.shape, self.rgb.shape)

    def test_gimp_native_job_and_batch_script_share_color_model_key(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            binary = root / "gimp-console-stub"
            log = root / "models.log"
            binary.write_text(
                f"#!{sys.executable}\n"
                "import ast,json,re,shutil,sys\n"
                "script=sys.argv[sys.argv.index('-b')+1]\n"
                "config=ast.literal_eval(re.search(r'j=json.load\\(open\\((.+?)\\)\\)',script).group(1))\n"
                "with open(config,encoding='utf-8') as handle: job=json.load(handle)\n"
                "assert job['color-model'] in ('black-on-white','cmyk')\n"
                "assert \"'color-model'\" in script and \"j['model']\" not in script\n"
                f"with open({str(log)!r},'a',encoding='utf-8') as handle: handle.write(job['color-model']+'\\n')\n"
                "shutil.copyfile(job['input'],job['output'])\n"
            )
            binary.chmod(0o700)
            engine = MediumEngine(self.palette, binaries={"gimp-console": str(binary)})
            for medium in ("bw-newsprint", "cmyk-newsprint"):
                result = engine.render(medium, self.rgb, medium_engine="gimp-console")
                self.assertEqual(result.resolved_engine, "gimp-console")
                self.assertEqual(result.image.shape, self.rgb.shape)
            self.assertEqual(log.read_text().splitlines(), ["black-on-white", "cmyk"])

    def test_cli_integer_dials_include_nullable_integer_fields(self) -> None:
        args = build_parser().parse_args(["--halftone-dot", "8", "--upscale", "2", "--max-heads", "3"])
        self.assertEqual(_dial_overrides(args), {"max_heads": 3, "halftone_dot": 8, "upscale": 2, "matte_edge": "ripped"})
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            build_parser().parse_args(["--halftone-dot", "8.5"])

    def test_cli_frame_profile_does_not_require_weight_manifest(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "source.png"
            Image.fromarray(self.rgb).save(source)
            palette = root / "palette.json"
            palette.write_text(json.dumps(self.palette))
            output = root / "out"
            status = cli_main([
                "--inputs", str(source), "--palette", str(palette), "--out", str(output),
                "--cut-profile", "frame", "--medium", "brand-photo", "--medium-engine", "numpy",
            ])
            self.assertEqual(status, 0)
            self.assertFalse((output / "models-manifest.json").exists())
            self.assertTrue((output / "source" / "brand-photo-torn-rect.png").is_file())

    def test_explicit_native_engine_has_mandatory_timeout(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            binary = Path(temporary) / "didder-stall"
            binary.write_text(f"#!{sys.executable}\nimport signal\nsignal.pause()\n")
            binary.chmod(0o700)
            engine = MediumEngine(self.palette, timeout_s=0.05, binaries={"didder": str(binary)})
            with self.assertRaises(EngineSubprocessError) as caught:
                engine.render("bw-zine", self.rgb, medium_engine="didder")
            self.assertEqual(caught.exception.code, "ENGINE_TIMEOUT")

    def test_cli_dry_run_filters_packs_without_weights_or_binaries(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "source.png"
            Image.fromarray(self.rgb).save(source)
            palette = root / "palette.json"
            palette.write_text(json.dumps(self.palette))
            output = io.StringIO()
            with contextlib.redirect_stdout(output):
                status = cli_main([
                    "--inputs", str(source), "--palette", str(palette), "--out", str(root / "out"),
                    "--pack", "all", "--skip-medium", "cmyk-newsprint,bw-zine", "--dry-run",
                ])
            self.assertEqual(status, 0)
            plan = json.loads(output.getvalue())
            self.assertNotIn("cmyk-newsprint", plan["mediums"])
            self.assertNotIn("bw-zine", plan["mediums"])
            self.assertFalse((root / "out" / "models-manifest.json").exists())

    def test_native_diagnostic_flood_is_a_typed_bounded_failure(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            binary = Path(temporary) / "didder-flood"
            binary.write_text(f"#!{sys.executable}\nimport sys;sys.stderr.write('x'*70000)\n")
            binary.chmod(0o700)
            engine = MediumEngine(self.palette, binaries={"didder": str(binary)})
            with self.assertRaises(EngineSubprocessError) as caught:
                engine.render("bw-zine", self.rgb, medium_engine="didder")
            self.assertEqual(caught.exception.code, "ENGINE_FAILED")

    def test_invalid_hex_is_rejected_before_native_or_svg_use(self) -> None:
        palette = make_palette()
        palette["tokens"]["paper"]["stock"]["$value"]["hex"] = '#FFFFFF"><script>alert(1)</script>'
        with self.assertRaises(Exception):
            MediumEngine(palette).render("bw-zine", self.rgb)


class CutAndSvgTests(unittest.TestCase):
    def setUp(self) -> None:
        self.rgb, self.mask = synthetic_photo(2)
        self.palette = resolve_palette(make_palette())
        self.recipe = make_recipe()

    def test_all_nine_cut_modes_return_rgba_with_trim_metadata(self) -> None:
        for mode in CUT_MODES:
            with self.subTest(mode=mode):
                piece = cut_printed_sheet(
                    self.rgb, self.mask, mode, "stage", self.recipe["dials"], 0.04, 3,
                    palette=self.palette, medium="brand-photo",
                )
                array = np.asarray(piece)
                self.assertEqual(array.shape[2], 4)
                self.assertGreater(int((array[..., 3] > 0).sum()), 0)
                self.assertIn("trim_box", piece.info)
                self.assertEqual(len(piece.info["trim_box"]), 4)

    def test_ripped_and_torn_rect_share_pulp_resolution(self) -> None:
        direct = tear_pulp_base_rgb(self.palette, "brand-photo", "auto")
        self.assertTrue(np.array_equal(direct, np.asarray(self.palette.token_rgb("paper.pulp"), dtype=np.float32)))
        dyed = tear_pulp_base_rgb(self.palette, "xerox-flyer", "river")
        self.assertFalse(np.array_equal(dyed, direct))

    def test_skip_medium_filter_is_uniform_and_content_seeded(self) -> None:
        skipped = ["palette-screenprint"]
        self.assertEqual(filter_mediums(["af6-screenprint", "bw-zine", "cmyk-newsprint"], skipped), ["bw-zine", "cmyk-newsprint"])
        self.assertEqual(filter_mediums(MEDIUM_IDS, skipped), filter_mediums(reversed(MEDIUM_IDS), skipped)[::-1])
        first = seed_for_variant(42, "ab" * 32, "photo-a")
        second = seed_for_variant(42, "ab" * 32, "photo-b")
        self.assertEqual(first, seed_for_variant(42, "ab" * 32, "photo-a"))
        self.assertNotEqual(first, second)

    def test_svg_is_xml_valid_escaped_and_bounded(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            piece = cut_printed_sheet(self.rgb, self.mask, "scissor", "stage", self.recipe["dials"], 0.04, 3, palette=self.palette)
            path = emit_cutpath_svg(piece, root / "cut.svg", title='Band <script>alert("x")</script>')
            text = path.read_text()
            self.assertNotIn("<script>", text)
            self.assertIn("&lt;script&gt;", text)
            ET.fromstring(text)
            with self.assertRaises(EngineSubprocessError):
                emit_cutpath_svg(piece, root / "bad.svg", fill='#FFFFFF"><script/>')
            with self.assertRaises(SvgLimitError) as caught:
                emit_cutpath_svg(piece, root / "small.svg", max_bytes=20)
            self.assertEqual(caught.exception.code, "SVG_BYTE_LIMIT_EXCEEDED")
            recipe = parse_look_recipe(make_recipe(medium="bw-newsprint", emit_svg=True))
            with self.assertRaises(SvgLimitError) as caught:
                emit_svg_assets(piece, output_dir=root, stem="svg", recipe=recipe, palette=self.palette, src_norm_rgb=self.rgb, max_svg_dots=1)
            self.assertEqual(caught.exception.code, "SVG_DOT_LIMIT_EXCEEDED")

    def test_cached_rerun_preserves_trim_and_matte_metadata(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            recipe = make_recipe(matte_mode="silhouette", matte_color="auto", medium_color="river", medium="riso-poster")
            first = compose_photo(self.rgb, self.mask, recipe, output_dir=root, seed=17, stem="cached")
            first_manifest = dict(first.manifest)
            first.image.close()
            second = compose_photo(self.rgb, self.mask, recipe, output_dir=root, seed=999, stem="cached", overwrite=False)
            self.assertEqual(second.trim_box, first.trim_box)
            self.assertEqual(second.resolved_matte_color, first.resolved_matte_color)
            self.assertEqual(second.manifest, first_manifest)
            self.assertEqual(second.resolved_medium_engine, "numpy")
            second.image.close()


if __name__ == "__main__":
    unittest.main()
