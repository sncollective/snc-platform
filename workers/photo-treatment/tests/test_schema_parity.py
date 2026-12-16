from __future__ import annotations

import json
import unittest
from pathlib import Path

from snc_photo_treatment.errors import SchemaValidationError
from snc_photo_treatment.schema import (
    CUT_MODES,
    DEFAULT_TREATMENT_DIALS,
    HARD_EXCLUDED_PROVIDERS,
    MEDIUM_IDS,
    SURFACE_TIER_SPECS,
    derive_seed_u31,
    format_deterministic_seed_input,
    is_hard_excluded_provider,
    is_medium_web_safe,
    normalize_legacy_look_recipe,
    parse_band_palette,
    parse_look_recipe,
    parse_treatment_dials,
    resolve_palette,
)

FIXTURES = Path(__file__).parents[3] / "packages" / "shared" / "fixtures" / "photo-treatment"
PACKAGE = Path(__file__).parents[1] / "snc_photo_treatment"


class SchemaParityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.valid = json.loads((FIXTURES / "valid-look-recipes.json").read_text())["vectors"]
        cls.normalization = json.loads((FIXTURES / "normalization-vectors.json").read_text())["vectors"]
        cls.invalid = json.loads((FIXTURES / "invalid-vectors.json").read_text())["vectors"]
        cls.palette = json.loads((FIXTURES / "animal-future-palette.dtcg.json").read_text())

    def test_palette_and_every_valid_recipe_match_shared_oracle(self) -> None:
        palette = parse_band_palette(self.palette)
        self.assertEqual(palette, self.palette)
        self.assertEqual(len(self.valid), 13)
        for vector in self.valid:
            with self.subTest(vector=vector["id"]):
                recipe = parse_look_recipe(vector["recipe"])
                self.assertEqual(recipe["recipe_id"], vector["id"])
                self.assertEqual(recipe["execution_lane"], "internal_service")
                self.assertEqual(set(recipe["dials"]), set(DEFAULT_TREATMENT_DIALS))
                self.assertEqual(format_deterministic_seed_input(recipe["seed_input"]), vector["expected_seed"])
                self.assertLessEqual(recipe["max_px"], SURFACE_TIER_SPECS[recipe["tier"]]["maxDimensionPx"])

    def test_every_legacy_normalization_matches_exact_json(self) -> None:
        self.assertEqual(len(self.normalization), 9)
        for vector in self.normalization:
            with self.subTest(vector=vector["id"]):
                normalized = normalize_legacy_look_recipe(vector["input"])
                self.assertEqual(parse_look_recipe(normalized), vector["expected_recipe"])
                self.assertEqual(format_deterministic_seed_input(vector["expected_recipe"]["seed_input"]), vector["expected_seed"])

    def test_every_invalid_vector_has_exact_issue_codes_and_paths(self) -> None:
        self.assertEqual(len(self.invalid), 47)
        for vector in self.invalid:
            with self.subTest(vector=vector["id"]):
                if vector["target"] == "provider":
                    self.assertTrue(is_hard_excluded_provider(vector["payload"]))
                    continue
                parser = parse_band_palette if vector["target"] == "band_palette" else parse_look_recipe
                with self.assertRaises(SchemaValidationError) as caught:
                    parser(vector["payload"])
                actual = [(issue.code, list(issue.path)) for issue in caught.exception.issues]
                expected = [(issue["code"], issue["path"]) for issue in vector["expected_issues"]]
                self.assertEqual(actual, expected)

    def test_optional_palette_objects_reject_null_and_require_print_extension(self) -> None:
        for field in ("bindings",):
            palette = json.loads(json.dumps(self.palette))
            palette[field] = None
            with self.assertRaises(SchemaValidationError) as caught:
                parse_band_palette(palette)
            self.assertIn(("invalid_type", [field]), [(issue.code, list(issue.path)) for issue in caught.exception.issues])
        for extensions, expected_path in (
            (None, ["swatches", 0, "$extensions"]),
            ({}, ["swatches", 0, "$extensions", "snc.print"]),
        ):
            palette = json.loads(json.dumps(self.palette))
            palette["swatches"][0]["$extensions"] = extensions
            with self.assertRaises(SchemaValidationError) as caught:
                parse_band_palette(palette)
            self.assertIn(("invalid_type", expected_path), [(issue.code, list(issue.path)) for issue in caught.exception.issues])

    def test_inline_palette_validation_paths_include_palette_prefix(self) -> None:
        recipe = json.loads(json.dumps(self.valid[0]["recipe"]))
        palette = json.loads(json.dumps(self.palette))
        palette["schema"] = "invalid"
        recipe.pop("palette_ref", None)
        recipe["palette"] = palette
        with self.assertRaises(SchemaValidationError) as caught:
            parse_look_recipe(recipe)
        self.assertIn(("invalid_value", ["palette", "schema"]), [(issue.code, list(issue.path)) for issue in caught.exception.issues])

    def test_dial_bounds_and_defaults_are_complete(self) -> None:
        self.assertEqual(len(DEFAULT_TREATMENT_DIALS), 32)
        self.assertEqual(parse_treatment_dials({}), DEFAULT_TREATMENT_DIALS)
        self.assertIsNot(parse_treatment_dials({}), DEFAULT_TREATMENT_DIALS)
        with self.assertRaises(SchemaValidationError):
            parse_treatment_dials({"contrast": 0.601})
        with self.assertRaises(SchemaValidationError):
            parse_treatment_dials({"alpha_thresh": 56.5})
        with self.assertRaises(SchemaValidationError):
            parse_treatment_dials({"gmic-dot": 8})

    def test_seed_derivation_is_sha256_u31_and_order_independent(self) -> None:
        seed_input = self.valid[0]["recipe"]["seed_input"]
        formatted = format_deterministic_seed_input(seed_input)
        import hashlib
        expected = int.from_bytes(hashlib.sha256(formatted.encode()).digest()[:4], "big") & 0x7FFFFFFF
        self.assertEqual(derive_seed_u31(seed_input), expected)
        self.assertEqual(derive_seed_u31(seed_input), derive_seed_u31(dict(reversed(list(seed_input.items())))))

    def test_oklch_derivations_are_pinned_and_explicit_extensions_win(self) -> None:
        palette = json.loads(json.dumps(self.palette))
        for swatch in palette["swatches"]:
            extension = swatch["$extensions"]["snc.print"]
            extension.pop("deepInk", None)
            extension.pop("mattePair", None)
        resolved = resolve_palette(palette)
        self.assertEqual([swatch.deep_ink for swatch in resolved.swatches], ["#1D2208", "#351500", "#2D1B00", "#142223"])
        self.assertEqual([swatch.dyed_stock for swatch in resolved.swatches], ["#CFD3C4", "#E6CBBB", "#E1CEB4", "#CAD3D4"])
        self.assertEqual([swatch.matte_pair for swatch in resolved.swatches], ["slate", "moss", "moss", "moss"])
        explicit = resolve_palette(self.palette)
        self.assertEqual(explicit.swatches[0].deep_ink, self.palette["swatches"][0]["$extensions"]["snc.print"]["deepInk"])

    def test_no_palette_specific_constants_leak_into_package(self) -> None:
        source = "\n".join(path.read_text().lower() for path in PACKAGE.glob("*.py"))
        for token in ("moss", "clay", "ochre", "slate"):
            self.assertNotIn(token, source)
        for swatch in self.palette["swatches"]:
            self.assertNotIn(swatch["$value"]["hex"].lower(), source)

    def test_container_ships_only_default_weights_and_no_environment_probes(self) -> None:
        dockerfile = (Path(__file__).parents[1] / "Dockerfile").read_text()
        for model in ("rf-detr", "owlv2", "sam2.1", "vitmatte"):
            self.assertNotIn(model, dockerfile.lower())
        for model in ("u2net.onnx", "u2netp.onnx", "u2net_human_seg.onnx"):
            self.assertIn(model, dockerfile)
        self.assertIn("PHOTO_STRICT_NATIVE_ENGINES=1", dockerfile)
        self.assertIn("USER 65532:65532", dockerfile)
        self.assertRegex(dockerfile, r"FROM \$\{BASE_IMAGE\}\nARG BASE_IMAGE")
        self.assertIn('*@sha256:*', dockerfile)
        source = "\n".join(path.read_text() for path in PACKAGE.glob("*.py"))
        for forbidden in ("Path.home", "shell=True", ".venv"):
            self.assertNotIn(forbidden, source)

    def test_surface_and_web_safety_helpers_match_contract(self) -> None:
        self.assertEqual(len(MEDIUM_IDS), 10)
        self.assertEqual(len(CUT_MODES), 9)
        self.assertEqual(len(HARD_EXCLUDED_PROVIDERS), 9)
        self.assertTrue(is_medium_web_safe("sunprint", {"dot_mix": 0.01}))
        self.assertFalse(is_medium_web_safe("sunprint", {"dot_mix": 0.0101}))
        for provider in ("BRIA_RMBG_2", "briaai/RMBG-2.0", "ultralytics/yolov8n", "rf-detr[plus]"):
            self.assertTrue(is_hard_excluded_provider(provider))
        for provider in ("rembg", "detector-first", "u2net", "rf-detr-seg-n", "didder"):
            self.assertFalse(is_hard_excluded_provider(provider))


if __name__ == "__main__":
    unittest.main()
