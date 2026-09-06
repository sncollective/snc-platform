import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("idml_probe_run", ROOT / "run.py")
probe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(probe)


def receipt():
    return {"ok": True, "scribus_version": "1.6.6", "page_count": 2, "pages": [
        {"page": 1, "size_pt": [612, 792], "items": []},
        {"page": 2, "size_pt": [612, 792], "items": []},
    ]}


class ReceiptTests(unittest.TestCase):
    def test_pdf_total_must_match_the_native_receipt(self):
        # Real 20-page fixture: querying only its first page must not validate
        # a native receipt that falsely claims the exported PDF has one page.
        with self.assertRaisesRegex(RuntimeError, "page count"):
            probe.page_sizes(ROOT / "fixtures/reference.pdf", 1)
        _, sizes = probe.page_sizes(ROOT / "fixtures/reference.pdf", 20)
        self.assertEqual(len(sizes), 20)

    def test_native_receipt_count_is_a_positive_integer(self):
        for value in [True, False, 0, -1, 1.5, "2", None]:
            with self.subTest(value=value):
                invalid = receipt()
                invalid["page_count"] = value
                with self.assertRaises(RuntimeError):
                    probe.validate_native_receipt(invalid)

    def test_native_receipt_shape_and_page_sequence(self):
        self.assertEqual(probe.validate_native_receipt(receipt()), 2)
        invalids = []
        for key, value in [("ok", "true"), ("scribus_version", ""), ("pages", [])]:
            invalid = receipt()
            invalid[key] = value
            invalids.append(invalid)
        invalid = receipt()
        invalid["pages"][1]["page"] = 1
        invalids.append(invalid)
        for size in [[612], [True, 792], [float("nan"), 792], [612, 0]]:
            invalid = receipt()
            invalid["pages"][0]["size_pt"] = size
            invalids.append(invalid)
        invalid = receipt()
        invalid["pages"][0]["items"] = None
        invalids.append(invalid)
        for invalid in invalids:
            with self.subTest(invalid=invalid):
                with self.assertRaises(RuntimeError):
                    probe.validate_native_receipt(invalid)

    def test_consistent_short_candidate_is_not_a_verification_failure(self):
        # Reference has twenty pages, but receipt1 + actualPDF1 is consistent
        # candidate evidence. Its difference from the reference is a fidelity
        # failure, not corruption of the candidate's own receipt.
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "page-%d.pdf"
            subprocess.run(["pdfseparate", "-f", "1", "-l", "1",
                            str(ROOT / "fixtures/reference.pdf"), str(output)],
                           check=True, capture_output=True, timeout=15)
            native = receipt()
            native["page_count"] = 1
            native["pages"] = native["pages"][:1]
            count = probe.validate_native_receipt(native)
            _, sizes = probe.page_sizes(Path(directory) / "page-1.pdf", count)
            self.assertEqual(len(sizes), 1)
            self.assertEqual(probe.pdf_page_count(ROOT / "fixtures/reference.pdf"), 20)


if __name__ == "__main__":
    unittest.main()
