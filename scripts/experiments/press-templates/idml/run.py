"""Execute one pinned IDML fixture; a completed probe is not a fidelity pass."""

import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import re
import shutil
import signal
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parent
FIXTURE_ROOT = ROOT / "fixtures"
MAX_TOOL_SECONDS = 30
MAX_PROCESS_SECONDS = 45
TERM_GRACE_SECONDS = 2
KILL_REAP_SECONDS = 5
MAX_LOG_BYTES = 1 * 1024 * 1024
MAX_PDF_BYTES = 16 * 1024 * 1024
MAX_PDF_PAGES = 100
RASTER_DPI = 150
MAX_RASTER_PIXELS = 4_000_000


class ProbeError(RuntimeError):
    """An invalid or incomplete native probe, as opposed to negative fidelity."""


def command(argv):
    return subprocess.run(argv, check=True, capture_output=True, text=True,
                          timeout=MAX_TOOL_SECONDS).stdout


def _run_capture(argv, timeout=MAX_TOOL_SECONDS, cwd=None):
    """Capture a bounded diagnostic command without allowing a pipe deadlock."""
    completed = subprocess.run(argv, check=True, capture_output=True, text=True,
                               timeout=timeout, cwd=cwd)
    return completed.stdout, completed.stderr


def sha256(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _tool_version(argv):
    try:
        stdout, stderr = _run_capture(argv)
        return (stdout + stderr).strip()
    except (OSError, subprocess.SubprocessError) as error:
        return f"unavailable: {error}"


def _tool_record(command_name, version_argv=None):
    path = shutil.which(command_name)
    if not path:
        return {"command": command_name, "path": None, "sha256": None,
                "version": "unavailable"}
    record = {"command": command_name, "path": str(Path(path).resolve()),
              "sha256": sha256(path)}
    if version_argv is None:
        version_argv = [path, "--version"]
    record["version"] = _tool_version(version_argv)
    return record


def _scribus_record(path):
    resolved = str(Path(path).resolve())
    record = {"path": resolved, "sha256": sha256(resolved), "version": "unknown"}
    try:
        stdout, stderr = _run_capture(["xvfb-run", "-a", resolved, "--version"])
        record["version"] = (stdout + stderr).strip()
    except (OSError, subprocess.SubprocessError) as error:
        record["version_error"] = str(error)
    return record


def tooling_preflight(scribus_path, font_files=None):
    """Return executable/build/platform evidence for a replayable run."""
    fonts = []
    for path in [Path(item) for item in (font_files or sorted((FIXTURE_ROOT / "fonts").glob("*.ttf")))]:
        path_label = str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else str(path)
        fonts.append({"path": path_label, "sha256": sha256(path),
                      "byte_length": path.stat().st_size})
    pillow_version = "unavailable"
    try:
        import PIL
        pillow_version = str(PIL.__version__)
    except Exception as error:
        pillow_version = f"unavailable: {error}"
    return {
        "scribus": _scribus_record(scribus_path),
        "scripter": {"probe": "import_probe.py", "probe_version": "idml-import-probe/2"},
        "poppler": {
            "pdfinfo": _tool_record("pdfinfo", [shutil.which("pdfinfo") or "pdfinfo", "-v"]),
            "pdftotext": _tool_record("pdftotext", [shutil.which("pdftotext") or "pdftotext", "-v"]),
            "pdftoppm": _tool_record("pdftoppm", [shutil.which("pdftoppm") or "pdftoppm", "-v"]),
            "pdffonts": _tool_record("pdffonts", [shutil.which("pdffonts") or "pdffonts", "-v"]),
        },
        "python": {"version": platform.python_version(), "implementation": platform.python_implementation()},
        "pillow": {"version": pillow_version},
        "platform": {"system": platform.system(), "release": platform.release(),
                      "machine": platform.machine(), "processor": platform.processor()},
        "fonts": fonts,
        "font_derivation": json.loads((FIXTURE_ROOT / "font-derivation.json").read_text()),
        "budgets": {
            "native_group_seconds": MAX_PROCESS_SECONDS,
            "term_grace_seconds": TERM_GRACE_SECONDS,
            "kill_reap_seconds": KILL_REAP_SECONDS,
            "tool_seconds": MAX_TOOL_SECONDS,
            "pdf_bytes": MAX_PDF_BYTES,
            "pdf_pages": MAX_PDF_PAGES,
            "log_bytes": MAX_LOG_BYTES,
            "raster_dpi": RASTER_DPI,
            "raster_pixels_per_page": MAX_RASTER_PIXELS,
        },
    }


def pdf_page_count(path):
    if Path(path).stat().st_size > MAX_PDF_BYTES:
        raise ProbeError("PDF exceeds the 16 MiB inspection limit")
    info = command(["pdfinfo", str(path)])
    match = re.search(r"^Pages:\s+(\d+)\s*$", info, re.M)
    if not match or int(match.group(1)) < 1 or int(match.group(1)) > MAX_PDF_PAGES:
        raise ProbeError("Invalid PDF page count")
    return int(match.group(1))


def validate_native_receipt(native):
    if not isinstance(native, dict) or native.get("ok") is not True:
        raise ProbeError("Native import did not produce a successful receipt")
    count = native.get("page_count")
    if type(count) is not int or count < 1 or count > MAX_PDF_PAGES:
        raise ProbeError("Invalid native page count")
    if not isinstance(native.get("scribus_version"), str) or not native["scribus_version"]:
        raise ProbeError("Missing native engine identity")
    pages = native.get("pages")
    if not isinstance(pages, list) or len(pages) != count:
        raise ProbeError("Native pages disagree with its page count")
    for number, page in enumerate(pages, 1):
        if not isinstance(page, dict) or type(page.get("page")) is not int or page["page"] != number:
            raise ProbeError("Invalid native page sequence")
        size = page.get("size_pt")
        if not isinstance(size, list) or len(size) != 2 or not all(
            type(value) in (int, float) and math.isfinite(value) and value > 0 for value in size
        ):
            raise ProbeError("Invalid native page geometry")
        if not isinstance(page.get("items"), list):
            raise ProbeError("Invalid native page items")
    return count


def page_sizes(path, count):
    actual_count = pdf_page_count(path)
    if type(count) is not int or count != actual_count:
        raise ProbeError(f"PDF page count {actual_count} disagrees with receipt {count}")
    info = command(["pdfinfo", "-f", "1", "-l", str(actual_count), str(path)])
    sizes = [[float(w), float(h)] for w, h in re.findall(r"Page\s+\d+ size:\s+([\d.]+) x ([\d.]+) pts", info)]
    if len(sizes) != count:
        raise ProbeError("Could not verify every PDF page size")
    return info, sizes


def _bounded_log_reader(stream, target):
    captured = 0
    truncated = False
    try:
        while True:
            chunk = stream.read(64 * 1024)
            if not chunk:
                break
            allowed = max(0, MAX_LOG_BYTES - captured)
            keep = chunk[:allowed]
            if keep:
                target.write(keep)
                captured += len(keep)
            if len(chunk) > len(keep):
                truncated = True
    finally:
        stream.close()
    if truncated:
        target.write(b"\n[probe log truncated at 1 MiB]\n")
    return truncated


def _run_native(argv, env, output):
    log_path = output / "import.log"
    with log_path.open("wb") as log:
        process = subprocess.Popen(argv, env=env, stdout=subprocess.PIPE,
                                   stderr=subprocess.STDOUT, start_new_session=True)
        reader_result = {"truncated": False}
        def drain():
            reader_result["truncated"] = _bounded_log_reader(process.stdout, log)
        reader = threading.Thread(target=drain, daemon=True)
        reader.start()
        try:
            returncode = process.wait(timeout=MAX_PROCESS_SECONDS)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGTERM)
            try:
                process.wait(timeout=TERM_GRACE_SECONDS)
            except subprocess.TimeoutExpired:
                os.killpg(process.pid, signal.SIGKILL)
                process.wait(timeout=KILL_REAP_SECONDS)
            reader.join(timeout=KILL_REAP_SECONDS)
            raise ProbeError(f"IDML import timed out; diagnostics: {output}")
        reader.join(timeout=KILL_REAP_SECONDS)
    if returncode != 0:
        raise ProbeError(f"Native probe failed (exit {returncode}); diagnostics: {output}")
    return reader_result["truncated"]


def _rasterize(pdf, destination, page_count):
    command(["pdftoppm", "-f", "1", "-l", str(page_count), "-r", str(RASTER_DPI),
             "-png", str(pdf), str(destination)])
    try:
        from PIL import Image
        paths = sorted(destination.parent.glob(destination.name + "-*.png"))
        if not paths:
            paths = [destination.with_suffix(".png")]
        dimensions = []
        for path in paths:
            with Image.open(path) as image:
                pixels = image.width * image.height
                if pixels > MAX_RASTER_PIXELS:
                    raise ProbeError("Raster exceeds the 4 million pixel page limit")
                dimensions.append({"path": str(path), "width": image.width,
                                   "height": image.height, "pixels": pixels})
        return dimensions
    except ImportError as error:
        raise ProbeError(f"Pillow 11.1.0 is required for raster bounds: {error}") from error


def _write_poppler_outputs(pdf, output, label, page_count):
    (output / (label + "-fonts.txt")).write_text(command(["pdffonts", str(pdf)]))
    (output / (label + "-text.txt")).write_text(command(["pdftotext", "-layout", str(pdf), "-"]))
    (output / (label + "-text-bbox-layout.xml")).write_text(
        command(["pdftotext", "-bbox-layout", str(pdf), "-"]))
    return _rasterize(pdf, output / label, page_count)


def _fixture_hashes():
    manifest = json.loads((FIXTURE_ROOT / "provenance.json").read_text())
    for relative, expected in manifest["sha256"].items():
        actual = sha256(FIXTURE_ROOT / relative)
        if actual != expected:
            raise ProbeError("Fixture hash mismatch: " + relative)
    return manifest


def run_probe(scribus_path, output=None, source=None, reference=None,
              font_files=None, required_font_names=None, case_label="negative-geometry"):
    manifest = _fixture_hashes()
    (ROOT / "results").mkdir(exist_ok=True)
    output = Path(output) if output else Path(tempfile.mkdtemp(prefix="probe-", dir=ROOT / "results"))
    output.mkdir(parents=True, exist_ok=True)
    source = Path(source) if source else FIXTURE_ROOT / "geometry.idml"
    reference = Path(reference) if reference else FIXTURE_ROOT / "reference.pdf"
    font_files = [Path(path) for path in (font_files or sorted((FIXTURE_ROOT / "fonts").glob("*.ttf")))]
    tooling = tooling_preflight(scribus_path, font_files)
    # The negative corpus remains hash-pinned on every invocation. Positive
    # operator files are checked by feasibility.py against their manifest.
    source_hashes = {item["path"]: item["sha256"] for item in tooling["fonts"]}
    job = {"input": str(source), "output": str(output / "candidate.pdf"),
           "report": str(output / "native.json"), "source_sha256": sha256(source),
           "case_label": case_label, "required_font_names": required_font_names,
           "required_font_hashes": source_hashes}
    (output / "job.json").write_text(json.dumps(job, indent=2))
    with tempfile.TemporaryDirectory(prefix="snc-idml-fonts-") as profile:
        home = Path(profile)
        (home / ".fonts").mkdir()
        (home / "prefs").mkdir()
        for font in font_files:
            shutil.copyfile(font, home / ".fonts" / font.name)
        env = {**os.environ, "HOME": str(home), "XDG_DATA_HOME": str(home / ".local/share"), "LC_ALL": "C"}
        argv = ["xvfb-run", "-a", str(scribus_path), "-g", "-ns", "--prefs", str(home / "prefs"),
                "-py", str(ROOT / "import_probe.py"), str(output / "job.json")]
        log_truncated = _run_native(argv, env, output)
    try:
        native = json.loads((output / "native.json").read_text())
    except (OSError, json.JSONDecodeError) as error:
        raise ProbeError(f"Native probe omitted or corrupted receipt: {output}") from error
    native_count = validate_native_receipt(native)
    if not (output / "candidate.pdf").is_file():
        raise ProbeError(f"Native probe omitted its PDF: {output}")
    reference_count = pdf_page_count(reference)
    ref_info, ref_sizes = page_sizes(reference, reference_count)
    candidate_info, candidate_sizes = page_sizes(output / "candidate.pdf", native_count)
    canvas_equal = len(ref_sizes) == len(candidate_sizes) and all(
        abs(a - b) <= 0.02 for ref, candidate in zip(ref_sizes, candidate_sizes)
        for a, b in zip(ref, candidate)
    )
    raster = {}
    for label, pdf, count in [("reference", reference, reference_count),
                              ("candidate", output / "candidate.pdf", native_count)]:
        raster[label] = _write_poppler_outputs(pdf, output, label, count)
    (output / "reference-info.txt").write_text(ref_info)
    (output / "candidate-info.txt").write_text(candidate_info)
    native["source_sha256"] = job["source_sha256"]
    native["required_font_hashes"] = job["required_font_hashes"]
    native["log_truncated"] = log_truncated
    (output / "native.json").write_text(json.dumps(native, indent=2))
    summary = {
        "import_completed": True,
        "probe_version": "idml-run/2",
        "case": case_label,
        "scribus_version": native["scribus_version"],
        "source_sha256": job["source_sha256"],
        "reference_sha256": sha256(reference),
        "reference_pdf_byte_length": reference.stat().st_size,
        "candidate_pdf_sha256": sha256(output / "candidate.pdf"),
        "candidate_pdf_byte_length": (output / "candidate.pdf").stat().st_size,
        "reference_pages": reference_count,
        "candidate_pages": native["page_count"],
        "reference_page_sizes_pt": ref_sizes,
        "candidate_page_sizes_pt": candidate_sizes,
        "page_sizes_match": canvas_equal,
        "fidelity": "failed" if not canvas_equal else "not-established",
        "font_preflight": native.get("font_preflight", {}),
        "export_settings": native.get("export_settings", {}),
        "tooling": tooling,
        "raster": raster,
        "limits": [
            "Page size is necessary, not sufficient for fidelity.",
            "IDML declares Open Sans; reference PDF embeds Minion Pro. Typography equality is not claimed.",
            "Only geometric-transform rectangles and labels are covered; no photo/crop or broad IDML certification.",
            "First-page PNGs are not resized to conceal canvas differences.",
            "A completed negative probe is evidence, not a successful fidelity gate.",
        ],
    }
    (output / "comparison.json").write_text(json.dumps(summary, indent=2))
    return {"output": str(output), "comparison": summary, "native": native,
            "manifest": manifest}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scribus", default=shutil.which("scribus"))
    parser.add_argument("--source", help="Optional operator source IDML")
    parser.add_argument("--reference", help="Optional operator reference PDF")
    parser.add_argument("--font-file", action="append", default=[], help="Font asset to preflight (repeatable)")
    parser.add_argument("--required-font-name", action="append", default=[], help="Exact native font name (repeatable)")
    parser.add_argument("--case-label", default="negative-geometry")
    parser.add_argument("--output", help="Optional output directory (normally ignored results/)")
    args = parser.parse_args()
    if not args.scribus:
        parser.error("Scribus is required")
    try:
        result = run_probe(args.scribus, args.output, source=args.source, reference=args.reference,
                           font_files=args.font_file or None,
                           required_font_names=args.required_font_name or None,
                           case_label=args.case_label)
    except (OSError, ProbeError, subprocess.SubprocessError) as error:
        parser.exit(1, f"{error}\n")
    print(json.dumps({"output": result["output"], "import_completed": True,
                      "fidelity": result["comparison"]["fidelity"]}))


if __name__ == "__main__":
    main()
