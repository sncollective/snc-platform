from __future__ import annotations

import hashlib
import json
import tempfile
import unittest
from pathlib import Path

import numpy as np

from snc_photo_treatment.errors import HardExcludedProviderError, SegmentationError
from snc_photo_treatment.routing import route_segmentation
from snc_photo_treatment.segment import FakeMaskProvider, SubjectCandidate, SubjectPrompts, WeightManifest, tokenize_clip

from support import synthetic_photo


class RoutingTests(unittest.TestCase):
    def setUp(self) -> None:
        self.rgb, self.mask = synthetic_photo(1)

    def candidate(self, label: str = "person") -> SubjectCandidate:
        return SubjectCandidate("one", label, 0.99, (4.0, 3.0, 30.0, 28.0), True)

    def test_every_rembg_matrix_cell_and_model_selection(self) -> None:
        expected = {
            ("fast-union", "stage"): ["u2net", "u2net_human_seg", "u2netp"],
            ("fast-union", "promo"): ["u2net_human_seg"],
            ("fast-union", "pet"): ["u2net", "u2netp"],
            ("fast-union", "auto"): ["u2net", "u2net_human_seg", "u2netp"],
            ("union", "stage"): ["birefnet-general-lite", "u2net_human_seg", "u2net"],
            ("union", "promo"): ["birefnet-general-lite", "u2net_human_seg"],
            ("union", "pet"): ["birefnet-general-lite"],
            ("union", "auto"): ["birefnet-general-lite", "u2net_human_seg", "u2net"],
        }
        for (model, profile), names in expected.items():
            with self.subTest(model=model, profile=profile):
                provider = FakeMaskProvider()
                result = route_segmentation(self.rgb, provider, cut_profile=profile, model_profile=model)
                self.assertEqual(list(provider.calls[0]["model_names"]), names)
                self.assertGreater(result.telemetry.fg_frac, 0.01)
        provider = FakeMaskProvider()
        result = route_segmentation(self.rgb, provider, cut_profile="frame")
        self.assertTrue(np.all(result.mask == 255))
        self.assertEqual(provider.calls, [])

    def test_promo_fast_union_never_merges_background_saliency(self) -> None:
        provider = FakeMaskProvider(masks={
            "u2net_human_seg": self.mask,
            "u2net": np.full_like(self.mask, 255),
            "u2netp": np.full_like(self.mask, 255),
        })
        result = route_segmentation(self.rgb, provider, cut_profile="promo", model_profile="fast-union")
        self.assertTrue(np.array_equal(result.mask, self.mask))
        self.assertEqual(result.mask_source, "human-seg")
        self.assertTrue(provider.calls[0]["multiscale_human"])

    def test_pet_union_requires_birefnet_without_fallback(self) -> None:
        provider = FakeMaskProvider(available_models=("u2net", "u2netp"))
        with self.assertRaises(SegmentationError) as caught:
            route_segmentation(self.rgb, provider, cut_profile="pet", model_profile="union")
        self.assertEqual(caught.exception.code, "PROFILE_MODEL_UNAVAILABLE")
        self.assertNotIn("u2net", provider.calls[0]["model_names"])

    def test_missing_and_near_empty_masks_fail_closed(self) -> None:
        class MissingProvider(FakeMaskProvider):
            def generate_masks(self, image_rgb, *, model_names, multiscale_human=False):
                return {}
        with self.assertRaises(SegmentationError) as caught:
            route_segmentation(self.rgb, MissingProvider(), cut_profile="stage")
        self.assertEqual(caught.exception.code, "MASK_MISSING")
        near_empty = np.zeros_like(self.mask)
        near_empty[0, 0] = 255
        provider = FakeMaskProvider(masks={name: near_empty for name in ("u2net", "u2net_human_seg", "u2netp")})
        with self.assertRaises(SegmentationError) as caught:
            route_segmentation(self.rgb, provider, cut_profile="stage")
        self.assertEqual(caught.exception.code, "MASK_NEAR_EMPTY")
        self.assertNotEqual(route_segmentation(self.rgb, FakeMaskProvider(), cut_profile="stage").mask_source, "none")

    def test_mask_override_bypasses_ml_and_is_near_empty_checked(self) -> None:
        provider = FakeMaskProvider()
        result = route_segmentation(self.rgb, provider, mask_override=self.mask, cut_profile="pet")
        self.assertEqual(result.mask_source, "mask-override")
        self.assertEqual(provider.calls, [])
        with self.assertRaises(SegmentationError):
            route_segmentation(self.rgb, provider, mask_override=np.zeros_like(self.mask))

    def test_detector_first_all_profiles_and_failure_classes(self) -> None:
        for profile, label in (("stage", "person"), ("promo", "person"), ("pet", "cat"), ("auto", "cat")):
            with self.subTest(profile=profile):
                provider = FakeMaskProvider(candidates=[self.candidate(label)])
                result = route_segmentation(self.rgb, provider, cut_profile=profile, segmentation_provider="detector-first")
                self.assertEqual(result.mask_source, "detector-first")
                self.assertTrue(provider.prompt_calls)
        for profile, label in (("promo", "cat"), ("pet", "person"), ("stage", "unknown")):
            with self.subTest(profile=profile, label=label), self.assertRaises(SegmentationError) as caught:
                route_segmentation(self.rgb, FakeMaskProvider(candidates=[self.candidate(label)]), cut_profile=profile, segmentation_provider="detector-first")
            self.assertEqual(caught.exception.code, "MASK_MISSING")
        with self.assertRaises(SegmentationError):
            route_segmentation(self.rgb, FakeMaskProvider(candidates=[]), cut_profile="stage", segmentation_provider="detector-first")
        empty = np.zeros_like(self.mask)
        with self.assertRaises(SegmentationError) as caught:
            route_segmentation(self.rgb, FakeMaskProvider(prompted_mask=empty), cut_profile="stage", segmentation_provider="detector-first")
        self.assertEqual(caught.exception.code, "MASK_NEAR_EMPTY")

    def test_candidate_prompt_and_instrument_hooks(self) -> None:
        candidates = [self.candidate("person"), self.candidate("guitar")]
        provider = FakeMaskProvider(candidates=candidates)
        result = route_segmentation(
            self.rgb, provider, cut_profile="stage", segmentation_provider="detector-first",
            detect_candidates=True, include_instruments=True,
            prompts=SubjectPrompts(negative_points=((1.0, 1.0),)),
        )
        self.assertEqual(result.candidates, candidates)
        self.assertEqual(provider.calls[0]["include_instruments"], True)
        self.assertEqual(provider.prompt_calls[0].negative_points, ((1.0, 1.0),))

    def test_hard_excluded_provider_is_rejected_before_fake_dispatch(self) -> None:
        provider = FakeMaskProvider()
        with self.assertRaises(HardExcludedProviderError):
            provider.generate_masks(self.rgb, model_names=["isnet-general-use"])


class DetectorPreprocessingTests(unittest.TestCase):
    def test_clip_bpe_uses_end_of_word_tokens_without_transformers(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            vocab = root / "vocab.json"
            merges = root / "merges.txt"
            vocab.write_text(json.dumps({"<|startoftext|>": 0, "<|endoftext|>": 1, "a": 2, "ab</w>": 3}))
            merges.write_text("#version: 0.2\na b</w>\n")
            self.assertEqual(tokenize_clip("ab", vocab, merges, context_length=5), [0, 3, 1, 0, 0])


class ManifestTests(unittest.TestCase):
    def test_malformed_manifest_fails_with_model_hash_mismatch(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "models-manifest.json"
            path.write_text("not json")
            with self.assertRaises(SegmentationError) as caught:
                WeightManifest(path)
            self.assertEqual(caught.exception.code, "MODEL_HASH_MISMATCH")

    def test_hash_pinning_accepts_valid_and_rejects_mismatch_or_unpinned(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            weight = root / "model.onnx"
            weight.write_bytes(b"weight")
            digest = hashlib.sha256(b"weight").hexdigest()
            entry = {"model_id": "u2net", "filename": "model.onnx", "sha256": digest, "license": "Apache-2.0", "dataset_terms_ref": "study"}
            manifest_path = root / "models-manifest.json"
            manifest_path.write_text(json.dumps({"models": [entry]}))
            manifest = WeightManifest(manifest_path)
            self.assertEqual(manifest.verify("u2net"), weight)
            with self.assertRaises(SegmentationError) as caught:
                manifest.verify("other")
            self.assertEqual(caught.exception.code, "PROFILE_MODEL_UNAVAILABLE")
            weight.unlink()
            with self.assertRaises(SegmentationError) as caught:
                manifest.verify("u2net")
            self.assertEqual(caught.exception.code, "PROFILE_MODEL_UNAVAILABLE")
            weight.write_bytes(b"tampered")
            with self.assertRaises(SegmentationError) as caught:
                manifest.verify("u2net")
            self.assertEqual(caught.exception.code, "MODEL_HASH_MISMATCH")
            with self.assertRaises(HardExcludedProviderError):
                manifest.verify("isnet-general-use")


if __name__ == "__main__":
    unittest.main()
