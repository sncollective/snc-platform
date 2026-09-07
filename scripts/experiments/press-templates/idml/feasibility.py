"""Run the bounded IDML feasibility gate.

This is fixture evidence, not a production IDML reader.  A completed native
import is recorded independently from fidelity.  In particular, missing
operator-provisioned positive pairs always produce a non-zero exit.
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import time
import unicodedata
import zipfile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parent
PROJECT_ROOT = ROOT.parents[3]
FIXTURES = ROOT / "fixtures"
SUPPORTED = FIXTURES / "supported"
RUN = ROOT / "run.py"
MANIFEST = SUPPORTED / "manifest.json"
RECEIPT = ROOT / "feasibility.json"
GATE_WALL_SECONDS = 20 * 60
MAX_TOOL_SECONDS = 30
MAX_LOG_BYTES = 1 * 1024 * 1024
PDF_MAX_BYTES = 16 * 1024 * 1024
PDF_MAX_PAGES = 100
RASTER_DPI = 150
RASTER_MAX_PIXELS = 4_000_000
BOX_TOLERANCE_PT = 0.02
FRAME_TOLERANCE_PT = 0.5
TEXT_LINE_TOLERANCE_PT = 1.0


class GateError(RuntimeError):
    """A gate machinery or tooling error."""


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _bounded(value: str, limit: int = MAX_LOG_BYTES) -> str:
    if len(value) <= limit:
        return value
    return value[:limit] + "\n[gate output truncated at 1 MiB]\n"


def _run(argv, *, timeout=MAX_TOOL_SECONDS, cwd=PROJECT_ROOT):
    try:
        return subprocess.run(argv, cwd=cwd, check=False, capture_output=True,
                              text=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired) as error:
        raise GateError(f"command failed: {' '.join(map(str, argv))}: {error}") from error


def _xml_local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _float_list(value: str | None, expected: int | None = None) -> list[float]:
    if not isinstance(value, str):
        return []
    try:
        result = [float(part) for part in value.replace(",", " ").split()]
    except ValueError:
        return []
    if expected is not None and len(result) != expected:
        return []
    return result


def _zip_xml(entries: dict[str, bytes], path: str) -> ET.Element:
    try:
        return ET.fromstring(entries[path])
    except (KeyError, ET.ParseError, UnicodeDecodeError) as error:
        raise GateError(f"cannot inspect IDML XML {path}: {error}") from error


def _idml_entries(path: Path) -> tuple[list[dict], dict[str, bytes]]:
    if path.stat().st_size > 8 * 1024 * 1024:
        raise GateError("IDML exceeds the 8 MiB fixture carrier limit")
    try:
        with zipfile.ZipFile(path) as archive:
            infos = archive.infolist()
            entries = []
            data = {}
            for info in infos:
                if info.is_dir() or info.file_size > 8 * 1024 * 1024:
                    raise GateError(f"unsupported IDML entry: {info.filename}")
                blob = archive.read(info)
                data[info.filename] = blob
                entries.append({"path": info.filename, "sha256": hashlib.sha256(blob).hexdigest(),
                                "byte_length": len(blob)})
            return entries, data
    except (OSError, zipfile.BadZipFile, zipfile.LargeZipFile) as error:
        raise GateError(f"cannot inspect IDML archive: {error}") from error


def _path_box(element: ET.Element) -> tuple[float, float, float, float] | None:
    bounds = _float_list(element.attrib.get("GeometricBounds"), 4)
    if bounds:
        top, left, bottom, right = bounds
        if bottom > top and right > left:
            return (left, top, right - left, bottom - top)
    anchors = []
    for child in element.iter():
        if _xml_local(child.tag) == "PathPointType":
            point = _float_list(child.attrib.get("Anchor"), 2)
            if len(point) == 2:
                anchors.append((point[0], point[1]))
    if len(anchors) >= 4:
        xs = [point[0] for point in anchors]
        ys = [point[1] for point in anchors]
        left, right, top, bottom = min(xs), max(xs), min(ys), max(ys)
        if right > left and bottom > top:
            return (left, top, right - left, bottom - top)
    return None


def _transform(element: ET.Element) -> tuple[float, float, float, float, float, float]:
    values = _float_list(element.attrib.get("ItemTransform"), 6)
    return tuple(values or [1.0, 0.0, 0.0, 1.0, 0.0, 0.0])  # type: ignore[return-value]


def inspect_idml_geometry(path: Path) -> dict:
    """Inspect only the known negative corpus shape for diagnostics.

    This deliberately does not mutate or re-emit the archive.  It is not the
    future production parser and does not convert unsupported transforms.
    """
    entries, data = _idml_entries(path)
    designmap = _zip_xml(data, "designmap.xml")
    spread_paths = [element.attrib.get("src") for element in designmap.iter()
                    if _xml_local(element.tag) == "Spread"]
    spreads = []
    pages = []
    frames = []
    for spread_path in spread_paths:
        if not spread_path or spread_path not in data:
            continue
        spread = _zip_xml(data, spread_path)
        spread_record = next((element for element in list(spread)
                              if _xml_local(element.tag) == "Spread"), spread)
        spread_id = spread_record.attrib.get("Self", spread_path)
        spread_transform = _transform(spread_record)
        page_elements = [element for element in spread_record.iter() if _xml_local(element.tag) == "Page"]
        for page in page_elements:
            page_id = page.attrib.get("Self", "")
            page_box = _path_box(page)
            page_transform = _transform(page)
            pages.append({"id": page_id, "spread": spread_id, "box": page_box,
                          "transform": page_transform})
            for element in list(spread_record):
                kind = _xml_local(element.tag)
                if kind not in {"Rectangle", "TextFrame"}:
                    continue
                frame_box = _path_box(element)
                if frame_box is None:
                    continue
                transform = _transform(element)
                frames.append({"id": element.attrib.get("Self", ""), "page": page_id,
                               "spread": spread_id, "kind": kind, "box": frame_box,
                               "transform": transform,
                               "story": element.attrib.get("ParentStory")})
        spreads.append({"path": spread_path, "id": spread_id, "transform": spread_transform,
                        "pages": len(page_elements)})
    story_paths = [element.attrib.get("src") for element in designmap.iter()
                   if _xml_local(element.tag) == "Story"]
    label_count = 0
    for story_path in story_paths:
        if story_path and story_path in data:
            story = _zip_xml(data, story_path)
            label_count += sum(1 for element in story.iter() if _xml_local(element.tag) == "Content")
    first_page_frames = [frame for frame in frames if pages and frame["page"] == pages[0]["id"]]
    return {
        "source_sha256": sha256_file(path),
        "archive_entries": len(entries),
        "expanded_bytes": sum(item["byte_length"] for item in entries),
        "entry_hashes": entries,
        "spread_count": len(spreads),
        "spreads": spreads,
        "page_count": len(pages),
        "pages": pages,
        "frame_count": len(frames),
        "story_count": len(story_paths),
        "content_count": label_count,
        "first_page_frames": first_page_frames,
        "known_structure": {
            "designmap": True,
            "spreads": True,
            "pages": True,
            "rectangular_path_geometry": True,
            "standalone_stories": True,
            "resources": ["Graphic.xml", "Fonts.xml", "Styles.xml", "Preferences.xml"],
            "opaque_scaffolding": ["XML/BackingStory.xml", "XML/Tags.xml", "XML/Mapping.xml"],
        },
    }


def _expected_frame_geometry(inspection: dict) -> dict[str, dict]:
    expected = {}
    for frame in inspection["first_page_frames"]:
        box = frame["box"]
        transform = frame["transform"]
        if box is None:
            continue
        x, y, width, height = box
        tx, ty = transform[4], transform[5]
        expected[frame["id"]] = {"page_box": [x + tx, y + ty, width, height],
                                 "kind": frame["kind"]}
    return expected


def negative_geometry_deltas(inspection: dict, native: dict) -> dict:
    expected = _expected_frame_geometry(inspection)
    observed = {item.get("name"): item for item in native.get("pages", [{}])[0].get("items", [])}
    deltas = []
    missing = []
    for frame_id, frame in expected.items():
        item = observed.get(frame_id)
        if not isinstance(item, dict):
            missing.append(frame_id)
            continue
        actual = list(item.get("position_pt", [])) + list(item.get("size_pt", []))
        if len(actual) != 4:
            missing.append(frame_id)
            continue
        delta = [actual[index] - frame["page_box"][index] for index in range(4)]
        deltas.append({"id": frame_id, "kind": frame["kind"],
                       "expected_page_box_pt": frame["page_box"],
                       "observed_native_box_pt": actual, "delta_pt": delta,
                       "max_abs_delta_pt": max(abs(value) for value in delta)})
    return {"first_page": deltas, "missing_frames": missing,
            "max_abs_delta_pt": max((item["max_abs_delta_pt"] for item in deltas), default=None)}


def _owner_pdf_geometry(path: Path) -> dict:
    """Call the artifact owner's TypeScript inspector, never parse PDF bytes here."""
    script = (
        'import { readFile } from "node:fs/promises"; '
        'import { inspectTemplatePdf } from "./apps/api/src/services/template-pdf-inspection.ts"; '
        'const bytes = new Uint8Array(await readFile(process.argv[1])); '
        'const result = await inspectTemplatePdf(bytes, {maxOutputBytes: 16777216, maxPdfPages: 100}); '
        'console.log(JSON.stringify(result));'
    )
    process = _run(["bun", "-e", script, str(path)], timeout=MAX_TOOL_SECONDS)
    if process.returncode != 0:
        raise GateError(f"inspectTemplatePdf failed for {path}: {_bounded(process.stderr)}")
    try:
        result = json.loads(process.stdout.strip())
    except json.JSONDecodeError as error:
        raise GateError(f"inspectTemplatePdf returned invalid JSON: {error}") from error
    if not isinstance(result, dict) or result.get("ok") is not True:
        raise GateError(f"inspectTemplatePdf rejected {path}: {result}")
    return result["value"]


def _text_lines(path: Path) -> dict:
    process = _run(["pdftotext", "-bbox-layout", str(path), "-"], timeout=MAX_TOOL_SECONDS)
    if process.returncode != 0:
        raise GateError(f"pdftotext -bbox-layout failed for {path}: {_bounded(process.stderr)}")
    if len(process.stdout.encode()) > MAX_LOG_BYTES:
        raise GateError("captured text layout exceeds the 1 MiB evidence limit")
    try:
        root = ET.fromstring(process.stdout)
    except ET.ParseError as error:
        raise GateError(f"pdftotext bbox XML is invalid: {error}") from error
    pages = []
    for page in [element for element in root.iter() if _xml_local(element.tag) == "page"]:
        lines = []
        for line in [element for element in page.iter() if _xml_local(element.tag) == "line"]:
            words = [element for element in line.iter() if _xml_local(element.tag) == "word"]
            text = " ".join("".join(word.itertext()) for word in words)
            box = [float(line.attrib[name]) for name in ("xMin", "yMin", "xMax", "yMax")]
            lines.append({"text": _normalize_text(text), "bbox": box})
        pages.append(lines)
    return {"pages": pages, "text": _normalize_text(" ".join(
        line["text"] for page in pages for line in page))}


def _normalize_text(value: str) -> str:
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", value.replace("\r", " "))).strip()


def compare_text_lines(reference: dict, candidate: dict) -> dict:
    ref_lines = [line for page in reference["pages"] for line in page]
    candidate_lines = [line for page in candidate["pages"] for line in page]
    deltas = []
    for ref, actual in zip(ref_lines, candidate_lines):
        deltas.extend(abs(left - right) for left, right in zip(ref["bbox"], actual["bbox"]))
    max_delta = max(deltas, default=0.0)
    passed = (reference["text"] == candidate["text"] and
              len(ref_lines) == len(candidate_lines) and max_delta <= TEXT_LINE_TOLERANCE_PT)
    return {"passed": passed, "maxDelta": max_delta,
            "lineCount": {"reference": len(ref_lines), "candidate": len(candidate_lines)},
            "textEqual": reference["text"] == candidate["text"],
            "tolerance": TEXT_LINE_TOLERANCE_PT}


def _raster_pair(reference_png: Path, candidate_png: Path, boxes: list[list[float]] | None = None) -> dict:
    try:
        from PIL import Image, ImageChops
    except ImportError as error:
        return {"passed": False, "maxDelta": None, "tolerance": 2,
                "reason": f"Pillow 11.1.0 unavailable: {error}"}
    with Image.open(reference_png).convert("RGB") as reference, Image.open(candidate_png).convert("RGB") as candidate:
        if reference.size != candidate.size:
            return {"passed": False, "maxDelta": None, "tolerance": 1,
                    "reason": "raster dimensions differ; no alignment or resizing is permitted"}
        if reference.width * reference.height > RASTER_MAX_PIXELS:
            return {"passed": False, "maxDelta": None, "tolerance": 2,
                    "reason": "raster exceeds 4 million pixels per page"}
        difference = ImageChops.difference(reference, candidate)
        extrema = difference.getextrema()
        full_page_delta = max(item[1] for item in extrema)
        interior_delta = None
        if boxes:
            scale = RASTER_DPI / 72.0
            interior_delta = 0
            for x, y, width, height in boxes:
                left = max(0, math.floor(x * scale) + 2)
                top = max(0, math.floor(y * scale) + 2)
                right = min(reference.width, math.ceil((x + width) * scale) - 2)
                bottom = min(reference.height, math.ceil((y + height) * scale) - 2)
                if right <= left or bottom <= top:
                    return {"passed": False, "maxDelta": None, "tolerance": 2,
                            "reason": "rectangle is too small for the required inset-2px measurement"}
                crop_delta = ImageChops.difference(
                    reference.crop((left, top, right, bottom)),
                    candidate.crop((left, top, right, bottom)),
                ).getextrema()
                interior_delta = max(interior_delta, *(item[1] for item in crop_delta))
        edge_displacements = []
        unmatched_edges = 0
        if boxes:
            scale = RASTER_DPI / 72.0
            for x, y, width, height in boxes:
                left = max(0, math.floor(x * scale))
                top = max(0, math.floor(y * scale))
                right = min(reference.width - 1, math.ceil((x + width) * scale) - 1)
                bottom = min(reference.height - 1, math.ceil((y + height) * scale) - 1)
                edge_pixels = {(px, py) for px in range(left, right + 1)
                               for py in (top, bottom)}
                edge_pixels.update({(px, py) for py in range(top, bottom + 1)
                                    for px in (left, right)})
                for px, py in edge_pixels:
                    expected = reference.getpixel((px, py))
                    if candidate.getpixel((px, py)) == expected:
                        edge_displacements.append(0)
                        continue
                    matches = []
                    for radius in range(1, 3):
                        for dx in range(-radius, radius + 1):
                            for dy in range(-radius, radius + 1):
                                nx, ny = px + dx, py + dy
                                if (0 <= nx < candidate.width and 0 <= ny < candidate.height and
                                        candidate.getpixel((nx, ny)) == expected):
                                    matches.append(max(abs(dx), abs(dy)))
                    if matches:
                        edge_displacements.append(min(matches))
                    else:
                        unmatched_edges += 1
        edge_displacement = (max(edge_displacements) if boxes and not unmatched_edges else
                             None if boxes else None)
        passed = (interior_delta is not None and interior_delta <= 2 and
                  edge_displacement is not None and edge_displacement <= 1)
        return {"passed": passed, "maxDelta": interior_delta,
                "fullPageMaxDelta": full_page_delta, "tolerance": 2,
                "edgeMaxDisplacementPixels": edge_displacement,
                "edgeUnmatchedPixels": unmatched_edges, "edgeTolerancePixels": 1,
                "boxes": boxes or [],
                "note": "Inset measurement is only meaningful for operator-supplied rectangle masks."}


def _native_boxes_comparison(candidate_native: dict, boxes: list[list[float]]) -> dict:
    actual = [item for page in candidate_native.get("pages", [])
              for item in page.get("items", []) if item.get("kind") == 6]
    deltas = []
    for expected in boxes:
        match = next((item for item in actual if len(item.get("position_pt", [])) == 2 and
                      len(item.get("size_pt", [])) == 2), None)
        if match is None:
            return {"passed": False, "maxDelta": None, "tolerance": FRAME_TOLERANCE_PT,
                    "reason": "native rectangle for the independent frame proof is missing"}
        observed = list(match["position_pt"]) + list(match["size_pt"])
        deltas.extend(abs(left - right) for left, right in zip(expected, observed))
        actual.remove(match)
    max_delta = max(deltas, default=None)
    return {"passed": not actual and max_delta is not None and max_delta <= FRAME_TOLERANCE_PT,
            "maxDelta": max_delta, "tolerance": FRAME_TOLERANCE_PT}


def _native_frame_comparison(reference_native: dict, candidate_native: dict) -> dict:
    reference_items = {item.get("name"): item for page in reference_native.get("pages", [])
                       for item in page.get("items", [])}
    candidate_items = {item.get("name"): item for page in candidate_native.get("pages", [])
                       for item in page.get("items", [])}
    deltas = []
    missing = []
    for name, expected in reference_items.items():
        actual = candidate_items.get(name)
        if not isinstance(actual, dict):
            missing.append(name)
            continue
        expected_box = list(expected.get("position_pt", [])) + list(expected.get("size_pt", []))
        actual_box = list(actual.get("position_pt", [])) + list(actual.get("size_pt", []))
        if len(expected_box) != 4 or len(actual_box) != 4:
            missing.append(name)
            continue
        deltas.extend(abs(left - right) for left, right in zip(expected_box, actual_box))
    max_delta = max(deltas, default=None)
    return {"passed": not missing and len(reference_items) == len(candidate_items)
            and max_delta is not None and max_delta <= FRAME_TOLERANCE_PT,
            "maxDelta": max_delta, "tolerance": FRAME_TOLERANCE_PT,
            "missing": missing, "referenceItems": len(reference_items),
            "candidateItems": len(candidate_items)}


def fidelity_measurement(candidate_pdf: Path, reference_pdf: Path, native: dict,
                         reference_native: dict | None = None,
                         reference_png: Path | None = None,
                         candidate_png: Path | None = None,
                         frame_boxes: list[list[float]] | None = None) -> dict:
    """Measure the fixed receipt checks; absent independent evidence stays unknown."""
    candidate_geometry = _owner_pdf_geometry(candidate_pdf)
    reference_geometry = _owner_pdf_geometry(reference_pdf)
    pages_equal = candidate_geometry["pageCount"] == reference_geometry["pageCount"]
    box_deltas = []
    rotations_equal = pages_equal
    if pages_equal:
        for ref, actual in zip(reference_geometry["pages"], candidate_geometry["pages"]):
            for key in ("mediaBox", "cropBox"):
                for field in ("x", "y", "width", "height"):
                    box_deltas.append(abs(ref[key][field] - actual[key][field]))
            rotations_equal = rotations_equal and ref["rotationDegrees"] == actual["rotationDegrees"]
    text = compare_text_lines(_text_lines(reference_pdf), _text_lines(candidate_pdf))
    overflow = all("overflow" in item and item.get("overflow") in (0, False)
                    for page in native.get("pages", [])
                    for item in page.get("items", []) if item.get("kind") == 4)
    clipping = all(
        len(item.get("position_pt", [])) == 2 and len(item.get("size_pt", [])) == 2 and
        item["position_pt"][0] >= 0 and item["position_pt"][1] >= 0 and
        item["position_pt"][0] + item["size_pt"][0] <= page["size_pt"][0] and
        item["position_pt"][1] + item["size_pt"][1] <= page["size_pt"][1]
        for page in native.get("pages", []) for item in page.get("items", [])
    )
    checks = {
        "pages": {"passed": pages_equal, "maxDelta": None, "tolerance": 0},
        "boxes": {"passed": pages_equal and max(box_deltas, default=0) <= BOX_TOLERANCE_PT,
                   "maxDelta": max(box_deltas, default=0), "tolerance": BOX_TOLERANCE_PT},
        "rotation": {"passed": rotations_equal, "maxDelta": None, "tolerance": 0},
        "frames": ({"passed": False, "maxDelta": None,
                     "tolerance": FRAME_TOLERANCE_PT,
                     "reason": "independent reference frame observation required"}
                    if reference_native is None else _native_frame_comparison(reference_native, native)),

        "text": {"passed": text["textEqual"], "maxDelta": 0 if text["textEqual"] else None,
                 "tolerance": 0},
        "text-lines": text,
        "overflow": {"passed": overflow, "maxDelta": None, "tolerance": 0},
        "clipping": {"passed": clipping, "maxDelta": None, "tolerance": 0},
        "fill": {"passed": False if reference_png is None or candidate_png is None else None,
                 "maxDelta": None, "tolerance": 2,
                 "reason": "paired PNGs and rectangle masks are required"},
        "font-readiness": {"passed": not bool(native.get("font_preflight", {}).get("missing")),
                           "maxDelta": None, "tolerance": 0},
        "repeat-layout": {"passed": False, "maxDelta": None, "tolerance": 0,
                           "reason": "two positive repeat receipts are required"},
    }
    if frame_boxes is not None:
        checks["frames"] = _native_boxes_comparison(native, frame_boxes)
    if reference_png is not None and candidate_png is not None:
        checks["fill"] = _raster_pair(reference_png, candidate_png, frame_boxes)
    return {"checks": checks, "candidatePdf": candidate_geometry,
            "referencePdf": reference_geometry,
            "limitations": [
                "Paired-PNG vision review is recorded but not executable by this non-vision gate worker.",
                "Text/font metadata corroborates readiness; it is not glyph-to-font instrumentation.",
                "No positive source/reference pair is available, so no passing fidelity receipt is emitted.",
            ]}


def _manifest_pair(name: str) -> dict:
    try:
        manifest = json.loads(MANIFEST.read_text())
    except (OSError, json.JSONDecodeError) as error:
        raise GateError(f"candidate manifest is unreadable: {error}") from error
    pair = manifest.get("pairs", {}).get(name)
    return pair if isinstance(pair, dict) else {}


def _pair_path(value, field, reasons):
    if not isinstance(value, dict) or not isinstance(value.get("path"), str) or not value["path"]:
        reasons.append(f"{field} path is missing")
        return None
    candidate = (SUPPORTED / value["path"]).resolve()
    try:
        candidate.relative_to(SUPPORTED.resolve())
    except ValueError:
        reasons.append(f"{field} path must remain under fixtures/supported/")
        return None
    if not candidate.is_file():
        reasons.append(f"{field} file is not present: {value['path']}")
        return None
    return candidate


def validate_positive_pair(name: str) -> dict:
    pair = _manifest_pair(name)
    reasons = []
    source = _pair_path(pair.get("source"), f"{name}.source", reasons)
    reference = _pair_path(pair.get("referencePdf"), f"{name}.referencePdf", reasons)
    source_meta = pair.get("source") if isinstance(pair.get("source"), dict) else {}
    ref_meta = pair.get("referencePdf") if isinstance(pair.get("referencePdf"), dict) else {}
    if source is not None:
        actual = sha256_file(source)
        if source_meta.get("sha256") != actual:
            reasons.append(f"{name}.source sha256 does not match the supplied bytes")
        if source_meta.get("hashRecordedAtReferenceExport") is not True:
            reasons.append(f"{name}.source hash must be recorded at reference export")
    if reference is not None:
        actual = sha256_file(reference)
        if ref_meta.get("sha256") != actual:
            reasons.append(f"{name}.referencePdf sha256 does not match the supplied bytes")
        try:
            geometry = _owner_pdf_geometry(reference)
            if geometry.get("pageCount") != 1:
                reasons.append(f"{name}.referencePdf must contain exactly one page")
            elif geometry.get("pages"):
                box = geometry["pages"][0].get("mediaBox", {})
                dimensions = (box.get("width"), box.get("height"))
                allowed = ((612.0, 792.0), (396.0, 612.0))
                if not any(all(abs(actual - expected) <= BOX_TOLERANCE_PT
                               for actual, expected in zip(dimensions, candidate))
                           for candidate in allowed):
                    reasons.append(f"{name}.referencePdf must be Letter or half-letter")
        except GateError as error:
            reasons.append(str(error))
    for field in ("author", "tool", "export"):
        metadata = pair.get(field)
        if (not isinstance(metadata, dict) or
                not any(value not in (None, "", {}, []) for value in metadata.values())):
            reasons.append(f"{name}.{field} metadata is missing")
    permission = pair.get("permission")
    if not isinstance(permission, dict) or permission.get("redistributionAllowed") is not True:
        reasons.append(f"{name}.permission must document redistribution permission")
    if pair.get("independent") is not True:
        reasons.append(f"{name} must be independently authored, not self-rendered")
    assets = pair.get("assets")
    if not isinstance(assets, list) or not assets:
        reasons.append(f"{name}.assets must list matched static OFL font/resource hashes")
    else:
        for index, asset in enumerate(assets):
            if not isinstance(asset, dict) or not isinstance(asset.get("sha256"), str):
                reasons.append(f"{name}.assets[{index}] needs a byte hash")
                continue
            asset_path = _pair_path(asset, f"{name}.assets[{index}]", reasons)
            if asset_path is not None and sha256_file(asset_path) != asset["sha256"]:
                reasons.append(f"{name}.assets[{index}] sha256 does not match the supplied bytes")
            if asset.get("kind", "font") != "font":
                reasons.append(f"{name}.assets[{index}] must be a font-kind static face for this gate")
            if not isinstance(asset.get("license"), str) or not asset["license"]:
                reasons.append(f"{name}.assets[{index}] needs its license/rights record")
    bindings = pair.get("fontBindings")
    if not isinstance(bindings, list) or not bindings:
        reasons.append(f"{name}.fontBindings must name exact static OFL face identities")
    else:
        for index, binding in enumerate(bindings):
            if (not isinstance(binding, dict) or
                    not all(isinstance(binding.get(key), str) and binding[key]
                            for key in ("family", "style", "postScriptName")) or
                    binding.get("static") is not True or
                    binding.get("axes", []) not in ([], {})):
                reasons.append(f"{name}.fontBindings[{index}] needs static family/style/PostScript identity and zero axes")
    if pair.get("visibleFilledRectangle") is not True:
        reasons.append(f"{name} must contain a visible filled rectangle")
    if pair.get("editableTextFrame") is not True:
        reasons.append(f"{name} must contain an editable text frame")
    if pair.get("pageSize") not in ("letter", "half-letter"):
        reasons.append(f"{name}.pageSize must be letter or half-letter")
    if pair.get("translatedNonzeroLocalFrame") is not True:
        reasons.append(f"{name} must identify a translated frame with nonzero local bounds")
    prototype = pair.get("prototype")
    if (not isinstance(prototype, dict) or not isinstance(prototype.get("storyId"), str) or
            not isinstance(prototype.get("text"), str) or not isinstance(prototype.get("rectangleId"), str) or
            not isinstance(prototype.get("pageBox"), dict)):
        reasons.append(f"{name}.prototype must provide story/rectangle IDs, replacement text and pageBox")
    font_files = []
    font_names = []
    if isinstance(assets, list):
        for asset in assets:
            if not isinstance(asset, dict) or asset.get("kind", "font") != "font":
                continue
            asset_path = _pair_path(asset, f"{name}.assets", reasons)
            if asset_path is not None:
                font_files.append(str(asset_path))
    if isinstance(pair.get("fontBindings"), list):
        for binding in pair["fontBindings"]:
            if isinstance(binding, dict):
                native_name = binding.get("nativeName") or binding.get("name")
                if isinstance(native_name, str) and native_name:
                    font_names.append(native_name)
    try:
        source_geometry = inspect_idml_geometry(source) if source is not None else None
        if source_geometry is not None:
            if source_geometry["page_count"] != 1:
                reasons.append(f"{name}.source must contain exactly one page")
            if source_geometry.get("spread_count") != 1:
                reasons.append(f"{name}.source must contain exactly one spread")
            if source_geometry.get("spreads", [{}])[0].get("transform") != (1.0, 0.0, 0.0, 1.0, 0.0, 0.0):
                reasons.append(f"{name}.source spread transform is outside the candidate subset")
            if source_geometry.get("pages", [{}])[0].get("transform") != (1.0, 0.0, 0.0, 1.0, 0.0, 0.0):
                reasons.append(f"{name}.source page transform is outside the candidate subset")
            if source_geometry.get("frame_count", 0) > 32:
                reasons.append(f"{name}.source exceeds the 32-frame candidate quota")
            elif source_geometry.get("page_count") == 1 and source_geometry.get("first_page_frames") is not None:
                page_box = next((page["box"] for page in source_geometry.get("pages", []) if page.get("box")), None)
                allowed = ((612.0, 792.0), (396.0, 612.0))
                if page_box is None or not any(all(abs(actual - expected) <= BOX_TOLERANCE_PT
                                                   for actual, expected in zip((page_box[2], page_box[3]), candidate))
                                               for candidate in allowed):
                    reasons.append(f"{name}.source must declare Letter or half-letter page geometry")
            if not any(frame["kind"] == "Rectangle" for frame in source_geometry["first_page_frames"]):
                reasons.append(f"{name}.source has no visible rectangle in the inspected page")
            if not any(frame["kind"] == "TextFrame" for frame in source_geometry["first_page_frames"]):
                reasons.append(f"{name}.source has no editable text frame in the inspected page")
            if not any((abs(frame["box"][0]) > 1e-9 or abs(frame["box"][1]) > 1e-9) and
                       (abs(frame["transform"][4]) > 1e-9 or abs(frame["transform"][5]) > 1e-9)
                       for frame in source_geometry["first_page_frames"] if frame["box"] is not None):
                reasons.append(f"{name}.source does not show a translated frame with nonzero local bounds")
    except GateError as error:
        reasons.append(str(error))
    return {"name": name, "complete": not reasons, "reasons": reasons,
            "source_sha256": source_meta.get("sha256"),
            "reference_sha256": ref_meta.get("sha256"), "font_files": font_files,
            "font_names": font_names, "prototype": prototype}


def _format_pt(value: float) -> str:
    if not math.isfinite(value):
        raise GateError("prototype point is not finite")
    return format(value, ".12g")


def write_minimal_prototype(source: Path, pair: dict, output: Path) -> dict:
    """Write one disposable canonical XML prototype after positive import.

    This intentionally handles only the candidate's story and rectangle IDs;
    it is not a reusable IDML writer. Unknown source semantics are never
    repaired or silently dropped: all source entries are retained and only the
    explicitly selected XML records are changed.
    """
    prototype = pair.get("prototype")
    if not isinstance(prototype, dict):
        raise GateError("positive pair has no prototype plan")
    text = prototype.get("text")
    story_id = prototype.get("storyId")
    rectangle_id = prototype.get("rectangleId")
    page_box = prototype.get("pageBox")
    if (not isinstance(text, str) or not isinstance(story_id, str) or
            not isinstance(rectangle_id, str) or not isinstance(page_box, dict)):
        raise GateError("prototype requires storyId, rectangleId, text and pageBox")
    dimensions = [page_box.get(key) for key in ("xPt", "yPt", "widthPt", "heightPt")]
    if not all(isinstance(value, (int, float)) and math.isfinite(value) and value >= 0 for value in dimensions):
        raise GateError("prototype pageBox has invalid dimensions")
    if dimensions[2] <= 0 or dimensions[3] <= 0:
        raise GateError("prototype rectangle dimensions must be positive")
    entries, data = _idml_entries(source)
    designmap = _zip_xml(data, "designmap.xml")
    story_path = None
    for element in designmap.iter():
        if _xml_local(element.tag) == "Story" and isinstance(element.attrib.get("src"), str):
            candidate = element.attrib["src"]
            if candidate in data and any(item.attrib.get("Self") == story_id
                                         for item in _zip_xml(data, candidate).iter()):
                story_path = candidate
                break
    if story_path is None:
        raise GateError(f"prototype story ID is unresolved: {story_id}")
    spread_path = None
    rectangle = None
    for element in designmap.iter():
        if _xml_local(element.tag) != "Spread" or element.attrib.get("src") not in data:
            continue
        candidate_path = element.attrib["src"]
        root = _zip_xml(data, candidate_path)
        found = next((item for item in root.iter()
                      if item.attrib.get("Self") == rectangle_id and _xml_local(item.tag) == "Rectangle"), None)
        if found is not None:
            spread_path, rectangle = candidate_path, found
            break
    if spread_path is None or rectangle is None:
        raise GateError(f"prototype rectangle ID is unresolved: {rectangle_id}")
    # Candidate prototype is restricted to identity page/spread transforms.
    spread_root = _zip_xml(data, spread_path)
    spread_record = next((item for item in list(spread_root)
                          if _xml_local(item.tag) == "Spread"), spread_root)
    page = next((item for item in spread_record.iter() if _xml_local(item.tag) == "Page"), None)
    if page is None or _transform(page) != (1.0, 0.0, 0.0, 1.0, 0.0, 0.0) or _transform(spread_record) != (1.0, 0.0, 0.0, 1.0, 0.0, 0.0):
        raise GateError("prototype requires identity page and spread transforms")
    page_box_source = _path_box(page)
    if page_box_source is None:
        raise GateError("prototype page bounds are unavailable")
    page_x, page_y = page_box_source[0], page_box_source[1]
    rectangle.attrib["ItemTransform"] = "1 0 0 1 " + _format_pt(page_x + dimensions[0]) + " " + _format_pt(page_y + dimensions[1])
    points = [item for item in rectangle.iter() if _xml_local(item.tag) == "PathPointType"]
    if len(points) != 4:
        raise GateError("prototype rectangle must have four corner PathPoints")
    anchors = ((0.0, 0.0), (0.0, dimensions[3]),
               (dimensions[2], dimensions[3]), (dimensions[2], 0.0))
    for point, (x, y) in zip(points, anchors):
        value = _format_pt(x) + " " + _format_pt(y)
        point.attrib["Anchor"] = value
        point.attrib["LeftDirection"] = value
        point.attrib["RightDirection"] = value
    story_root = _zip_xml(data, story_path)
    contents = [item for item in story_root.iter() if _xml_local(item.tag) == "Content"]
    if len(contents) != 1:
        raise GateError("prototype requires one plain Content element")
    contents[0].text = text
    # Re-serialize only the changed XML records. ET emits UTF-8 and preserves
    # the source-owned element order; this is a disposable experiment.
    data[story_path] = ET.tostring(story_root, encoding="utf-8", xml_declaration=True)
    data[spread_path] = ET.tostring(spread_root, encoding="utf-8", xml_declaration=True)
    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w", allowZip64=False) as archive:
        names = ["mimetype"] + sorted(name for name in data if name != "mimetype")
        for name in names:
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_STORED if name == "mimetype" else zipfile.ZIP_DEFLATED
            info.external_attr = 0o100644 << 16
            archive.writestr(info, data[name])
    return {"source_sha256": sha256_file(source), "output_sha256": sha256_file(output),
            "output_byte_length": output.stat().st_size,
            "changed_entries": [story_path, spread_path]}


def _tool_identity(path: str | None, version_flag: str = "--version") -> dict:
    if not path:
        return {"path": None, "sha256": None, "version": "unavailable"}
    resolved = Path(path).expanduser().resolve()
    if not resolved.is_file():
        return {"path": str(resolved), "sha256": None, "version": "unavailable: not a file"}
    command_prefix = ["xvfb-run", "-a"] if Path(resolved).name.startswith("scribus") or "Scribus" in str(resolved) else []
    process = _run(command_prefix + [str(resolved), version_flag], timeout=MAX_TOOL_SECONDS)
    version = _bounded(process.stdout + process.stderr)
    return {"path": str(resolved), "sha256": sha256_file(resolved),
            "version": version, "exit_code": process.returncode}


def _discover_builds(args) -> list[dict]:
    selected = args.scribus or shutil.which("scribus")
    builds = []
    six = _tool_identity(selected)
    six["selected_build"] = "1.6.6"
    six["release_identity_ok"] = "1.6.6" in six.get("version", "")
    if not six["release_identity_ok"]:
        six["unavailable_reason"] = "installed executable is not identified as Scribus 1.6.6"
    builds.append(six)
    seven_path = args.scribus_1_7_3 or os.environ.get("SNC_SCRIBUS_1_7_3")
    if seven_path:
        seven = _tool_identity(seven_path)
        seven["selected_build"] = "1.7.3"
        seven["release_identity_ok"] = "1.7.3" in seven.get("version", "")
        if not seven["release_identity_ok"]:
            seven["unavailable_reason"] = "operator path is not identified as Scribus 1.7.3"
    else:
        seven = {"selected_build": "1.7.3", "release_identity_ok": False,
                 "path": None, "sha256": None, "version": "unavailable",
                 "unavailable_reason": "no operator-provisioned Scribus 1.7.3 selected; no download attempted"}
    builds.append(seven)
    return builds


def _parse_run_output(stdout: str) -> str | None:
    for line in reversed(stdout.splitlines()):
        try:
            result = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(result, dict) and isinstance(result.get("output"), str):
            return result["output"]
    return None


def _run_case(build: dict, pair_name: str, pair: dict, source: Path, reference: Path,
              attempt: int, stage: str, deadline: float) -> dict:
    remaining = max(1.0, deadline - time.monotonic())
    if remaining <= 0:
        return {"attempt": attempt, "stage": stage, "status": "not-run",
                "reason": "20-minute gate wall cap reached"}
    argv = [sys.executable, str(RUN), "--scribus", build["path"],
            "--source", str(source), "--reference", str(reference),
            "--case-label", f"{pair_name}-{stage}"]
    for font_file in pair.get("font_files", []):
        argv.extend(("--font-file", font_file))
    for font_name in pair.get("font_names", []):
        argv.extend(("--required-font-name", font_name))
    process = _run(argv, timeout=min(remaining, 120), cwd=PROJECT_ROOT)
    record = {"attempt": attempt, "stage": stage, "exit_code": process.returncode,
              "stdout": _bounded(process.stdout), "stderr": _bounded(process.stderr)}
    output = _parse_run_output(process.stdout)
    if not output:
        record.update(status="failed", reason="run.py omitted its output receipt")
        return record
    directory = Path(output)
    try:
        comparison = json.loads((directory / "comparison.json").read_text())
        native = json.loads((directory / "native.json").read_text())
        candidate_pdf = directory / "candidate.pdf"
        page_box = pair.get("prototype", {}).get("pageBox", {})
        frame_boxes = ([[page_box["xPt"], page_box["yPt"], page_box["widthPt"], page_box["heightPt"]]]
                       if all(key in page_box for key in ("xPt", "yPt", "widthPt", "heightPt")) else None)
        measurement = fidelity_measurement(
            candidate_pdf, reference, native,
            reference_png=directory / "reference-01.png",
            candidate_png=directory / "candidate-01.png",
            frame_boxes=frame_boxes,
        )
        record.update(status="completed", output=str(directory.relative_to(ROOT)),
                      source_sha256=comparison.get("source_sha256"),
                      reference_sha256=comparison.get("reference_sha256"),
                      candidate_pdf_sha256=comparison.get("candidate_pdf_sha256"),
                      native_layout_sha256=hashlib.sha256(json.dumps(
                          native.get("pages", []), sort_keys=True, separators=(",", ":")
                      ).encode()).hexdigest(),
                      pages_imported=native.get("page_count"),
                      fidelity=comparison.get("fidelity"),
                      measurements=measurement["checks"],
                      limitations=measurement["limitations"])
    except (OSError, json.JSONDecodeError, KeyError, ValueError, GateError) as error:
        record.update(status="failed", reason=f"incomplete positive receipt: {error}")
    return record


def _run_positive_pair(build: dict, pair_name: str, pair: dict,
                       attempt: int, deadline: float) -> dict:
    source = SUPPORTED / pair["source"]["path"]
    reference = SUPPORTED / pair["referencePdf"]["path"]
    source_run = _run_case(build, pair_name, pair, source, reference, attempt, "source", deadline)
    result = {"build": build["selected_build"], "pair": pair_name,
              "attempt": attempt, "source": source_run}
    if source_run.get("status") != "completed":
        result["status"] = "failed"
        return result
    prototype_path = ROOT / "results" / f"prototype-{pair_name}-{attempt}-{int(time.time())}.idml"
    try:
        prototype = write_minimal_prototype(source, pair, prototype_path)
        prototype_run = _run_case(build, pair_name, pair, prototype_path, reference,
                                  attempt, "prototype", deadline)
        result["prototype_write"] = prototype
        result["prototype"] = prototype_run
        if prototype_run.get("status") == "completed":
            output = ROOT / prototype_run["output"]
            result["prototype"]["measurements"] = json.loads(
                (output / "comparison.json").read_text()
            ).get("measurements", prototype_run.get("measurements", {}))
        result["status"] = "completed" if prototype_run.get("status") == "completed" else "failed"
    except (OSError, KeyError, ValueError, GateError) as error:
        result["status"] = "failed"
        result["prototype_error"] = str(error)
    return result


def _run_negative(build: dict, attempt: int, deadline: float, inspection: dict, reference_geometry: dict) -> dict:
    remaining = max(1.0, deadline - time.monotonic())
    if remaining <= 0:
        return {"attempt": attempt, "status": "not-run", "reason": "20-minute gate wall cap reached"}
    process = _run([sys.executable, str(RUN), "--scribus", build["path"]], timeout=min(remaining, 120), cwd=PROJECT_ROOT)
    record = {"attempt": attempt, "exit_code": process.returncode,
              "stdout": _bounded(process.stdout), "stderr": _bounded(process.stderr)}
    output = _parse_run_output(process.stdout)
    if not output:
        record.update(status="failed", reason="run.py omitted its output receipt")
        return record
    directory = Path(output)
    record["output"] = str(directory.relative_to(ROOT)) if directory.is_relative_to(ROOT) else str(directory)
    try:
        comparison = json.loads((directory / "comparison.json").read_text())
        native = json.loads((directory / "native.json").read_text())
        candidate_pdf = directory / "candidate.pdf"
        candidate_geometry = _owner_pdf_geometry(candidate_pdf)
        record.update(status="completed", import_completed=comparison.get("import_completed"),
                      fidelity=comparison.get("fidelity"),
                      source_sha256=comparison.get("source_sha256"),
                      reference_sha256=comparison.get("reference_sha256"),
                      candidate_pdf_sha256=comparison.get("candidate_pdf_sha256"),
                      candidate_pdf_byte_length=comparison.get("candidate_pdf_byte_length"),
                      pages_imported=native.get("page_count"),
                      scripter_version=native.get("scripter_version"),
                      font_preflight=native.get("font_preflight"),
                      export_settings=native.get("export_settings"),
                      tooling=comparison.get("tooling"),
                      log_truncated=native.get("log_truncated"),
                      reference_pages=comparison.get("reference_pages"),
                      candidate_page_geometry=candidate_geometry,
                      geometry_deltas=negative_geometry_deltas(inspection, native),
                      page_size_delta_pt=[
                          candidate_geometry["pages"][0]["mediaBox"]["width"] - reference_geometry["pages"][0]["mediaBox"]["width"],
                          candidate_geometry["pages"][0]["mediaBox"]["height"] - reference_geometry["pages"][0]["mediaBox"]["height"],
                      ])
    except (OSError, json.JSONDecodeError, KeyError, IndexError, GateError) as error:
        record.update(status="failed", reason=f"incomplete run receipt: {error}")
    return record


def _load_run_module():
    spec = importlib.util.spec_from_file_location("idml_run", RUN)
    if spec is None or spec.loader is None:
        raise GateError("cannot load run.py for machinery self-check")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scribus", help="operator-selected 1.6.6 executable")
    parser.add_argument("--scribus-1-7-3", help="optional operator-provisioned 1.7.3 executable")
    args = parser.parse_args()
    started = time.monotonic()
    deadline = started + GATE_WALL_SECONDS
    receipt = {
        "schemaVersion": 1,
        "gate": "press-kit-template-idml-interchange-feasibility",
        "startedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "budgets": {"wallSeconds": GATE_WALL_SECONDS, "runsPerBuildPerCase": 2,
                    "nativeGroupSeconds": 45, "termGraceSeconds": 2, "killReapSeconds": 5,
                    "toolInspectionSeconds": MAX_TOOL_SECONDS, "pdfBytes": PDF_MAX_BYTES,
                    "pdfPages": PDF_MAX_PAGES, "capturedLogBytes": MAX_LOG_BYTES,
                    "rasterDpi": RASTER_DPI, "rasterPixelsPerPage": RASTER_MAX_PIXELS},
        "status": "blocked",
    }
    try:
        inspection = inspect_idml_geometry(FIXTURES / "geometry.idml")
        reference_geometry = _owner_pdf_geometry(FIXTURES / "reference.pdf")
        receipt["negative_fixture"] = {
            "source_sha256": inspection["source_sha256"],
            "reference_sha256": sha256_file(FIXTURES / "reference.pdf"),
            "reference_pdf_geometry": reference_geometry,
            "inspected_structure": {key: value for key, value in inspection.items()
                                    if key != "entry_hashes"},
            "entry_hashes": inspection["entry_hashes"],
            "derived_subset": {"performed": False,
                               "reason": "optional geometry-only derivation was not needed; original corpus retained unchanged"},
        }
        builds = _discover_builds(args)
        receipt["tooling_preflight"] = {"builds": builds,
                                        "python": {"version": platform.python_version(),
                                                   "implementation": platform.python_implementation()},
                                        "platform": {"system": platform.system(), "release": platform.release(),
                                                     "machine": platform.machine()},
                                        "poppler": {name: _tool_identity(shutil.which(name), "-v")
                                                     for name in ("pdfinfo", "pdftotext", "pdftoppm", "pdffonts")},
                                        "pillow": {"version": "11.1.0", "verified": False}}
        try:
            import PIL
            receipt["tooling_preflight"]["pillow"] = {"version": str(PIL.__version__),
                                                        "verified": str(PIL.__version__) == "11.1.0"}
        except ImportError as error:
            receipt["tooling_preflight"]["pillow"] = {"version": None, "verified": False,
                                                        "error": str(error)}
        receipt["candidate_pairs"] = {name: validate_positive_pair(name)
                                      for name in ("baseline", "edited")}
        receipt["machinery"] = {
            "run_py_extended": True,
            "import_probe_extended": True,
            "owner_pdf_inspector": True,
            "poppler_text_bbox_layout": shutil.which("pdftotext") is not None,
            "pillow_raster_measurement": receipt["tooling_preflight"]["pillow"]["verified"],
            "fidelity_metric_harness": True,
            "paired_png_vision_review": {"status": "not-established",
                                          "reason": "no positive pair; vision review is a recorded gate limitation"},
            "writer_prototype": {"status": "not-run",
                                  "reason": "prototype is permitted only after positive source import"},
        }
        run_module = _load_run_module()
        receipt["machinery"]["receipt_regressions"] = True
        # Verify the existing receipt helpers without weakening their negative semantics.
        receipt["machinery"]["receipt_regressions"] = all([
            run_module.validate_native_receipt({"ok": True, "scribus_version": "1.6.6",
                                                "page_count": 1, "pages": [{"page": 1,
                                                "size_pt": [612, 792], "items": []}]}) == 1,
            run_module.pdf_page_count(FIXTURES / "reference.pdf") == 20,
        ])
        negative_runs = []
        for build in builds:
            if not build.get("release_identity_ok"):
                continue
            for attempt in (1, 2):
                negative_runs.append({"build": build["selected_build"],
                                      **_run_negative(build, attempt, deadline, inspection, reference_geometry)})
        receipt["negative_reproduction"] = negative_runs
        missing = []
        complete_pairs = all(pair["complete"] for pair in receipt["candidate_pairs"].values())
        positive_runs = []
        if complete_pairs:
            for build in builds:
                if not build.get("release_identity_ok"):
                    continue
                for pair_name, pair in receipt["candidate_pairs"].items():
                    for attempt in (1, 2):
                        positive_runs.append(_run_positive_pair(build, pair_name, pair, attempt, deadline))
        else:
            positive_runs.append({"status": "not-run", "reason": "required positive baseline/edited pairs are missing"})
        receipt["positive_reproduction"] = positive_runs
        for pair in receipt["candidate_pairs"].values():
            if not pair["complete"]:
                missing.extend(pair["reasons"])
        if not receipt["tooling_preflight"]["pillow"]["verified"]:
            missing.append("Pillow 11.1.0 is not available for bounded raster measurement")
        if not receipt["machinery"]["receipt_regressions"]:
            missing.append("existing run.py receipt regressions failed")
        if not any(run.get("status") == "completed" for run in negative_runs):
            missing.append("known-negative reproduction did not complete on an identified build")
        required_checks = {"pages", "boxes", "rotation", "frames", "text", "text-lines",
                           "overflow", "clipping", "fill", "font-readiness", "repeat-layout"}
        repeat_groups = {}
        for result in positive_runs:
            repeat_groups.setdefault((result.get("build"), result.get("pair")), []).append(result)
        repeat_status = {}
        for group, results in repeat_groups.items():
            digests = {(item.get("source", {}).get("native_layout_sha256"),
                        item.get("prototype", {}).get("native_layout_sha256")) for item in results}
            repeat_status[group] = len(results) == 2 and len(digests) == 1 and None not in next(iter(digests), (None, None))
            for result in results:
                for stage in ("source", "prototype"):
                    result.get(stage, {}).setdefault("measurements", {})["repeat-layout"] = {
                        "passed": repeat_status[group], "maxDelta": 0 if repeat_status[group] else None,
                        "tolerance": 0,
                    }
        positive_pass = complete_pairs and len(positive_runs) >= 4 and all(
            result.get("status") == "completed" and
            all(result.get(stage, {}).get("status") == "completed" and
                required_checks.issubset(result.get(stage, {}).get("measurements", {}).keys()) and
                all(result[stage]["measurements"][name].get("passed") is True for name in required_checks)
                for stage in ("source", "prototype"))
            for result in positive_runs
        )
        if positive_pass:
            receipt["status"] = "passed"
            receipt["outcome"] = "passed"
            receipt["blocked_reason"] = None
            exit_status = 0
        else:
            receipt["status"] = "blocked"
            receipt["outcome"] = "not-established"
            receipt["blocked_reason"] = (
                "Required positive proof is missing: provide one independently authored, licensed, "
                "single-page baseline IDML/PDF pair and a separately authored edited-state pair "
                "with the manifest metadata/permission; no reference was self-rendered."
                if not complete_pairs else
                "Positive source/prototype fidelity did not pass every required check twice on one build."
            )
            receipt["missing_requirements"] = missing
            exit_status = 2
        receipt["elapsedSeconds"] = round(time.monotonic() - started, 3)
    except (GateError, OSError, subprocess.SubprocessError, ValueError) as error:
        receipt["status"] = "blocked"
        receipt["blocked_reason"] = f"Feasibility machinery could not complete: {error}"
        receipt["elapsedSeconds"] = round(time.monotonic() - started, 3)
        exit_status = 2
    RECEIPT.write_text(json.dumps(receipt, indent=2) + "\n")
    print(json.dumps({"receipt": str(RECEIPT), "status": receipt["status"],
                      "blocked_reason": receipt.get("blocked_reason")}))
    return exit_status


if __name__ == "__main__":
    raise SystemExit(main())
