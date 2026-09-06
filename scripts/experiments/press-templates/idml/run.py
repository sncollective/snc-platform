"""Execute one pinned IDML fixture; a completed probe is not a fidelity pass."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent


def command(argv):
    return subprocess.run(argv, check=True, capture_output=True, text=True, timeout=30).stdout


def page_sizes(path, count):
    info = command(["pdfinfo", "-f", "1", "-l", str(count), str(path)])
    sizes = [[float(w), float(h)] for w, h in re.findall(r"Page\s+\d+ size:\s+([\d.]+) x ([\d.]+) pts", info)]
    if len(sizes) != count:
        raise RuntimeError("Could not verify every PDF page size")
    return info, sizes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scribus", default=shutil.which("scribus"))
    args = parser.parse_args()
    if not args.scribus:
        parser.error("Scribus is required")
    manifest = json.loads((ROOT / "fixtures/provenance.json").read_text())
    for relative, expected in manifest["sha256"].items():
        actual = hashlib.sha256((ROOT / "fixtures" / relative).read_bytes()).hexdigest()
        if actual != expected:
            raise RuntimeError("Fixture hash mismatch: " + relative)
    (ROOT / "results").mkdir(exist_ok=True)
    output = Path(tempfile.mkdtemp(prefix="probe-", dir=ROOT / "results"))
    job = {"input": str(ROOT / "fixtures/geometry.idml"), "output": str(output / "candidate.pdf"),
           "report": str(output / "native.json")}
    (output / "job.json").write_text(json.dumps(job))
    with tempfile.TemporaryDirectory(prefix="snc-idml-fonts-") as profile:
        home = Path(profile)
        (home / ".fonts").mkdir()
        (home / "prefs").mkdir()
        for font in (ROOT / "fixtures/fonts").glob("*.ttf"):
            shutil.copyfile(font, home / ".fonts" / font.name)
        env = {**os.environ, "HOME": str(home), "XDG_DATA_HOME": str(home / ".local/share"), "LC_ALL": "C"}
        argv = ["xvfb-run", "-a", args.scribus, "-g", "-ns", "--prefs", str(home / "prefs"),
                "-py", str(ROOT / "import_probe.py"), str(output / "job.json")]
        with (output / "import.log").open("wb") as log:
            process = subprocess.Popen(argv, env=env, stdout=log, stderr=log, start_new_session=True)
            try:
                returncode = process.wait(timeout=45)
            except subprocess.TimeoutExpired:
                os.killpg(process.pid, signal.SIGTERM)
                try:
                    process.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
                    process.wait(timeout=5)
                raise RuntimeError(f"IDML import timed out; diagnostics: {output}")
        if returncode != 0 or not (output / "native.json").is_file():
            raise RuntimeError(f"Native probe failed or omitted receipt: {output}")
    native = json.loads((output / "native.json").read_text())
    if not native.get("ok") or not (output / "candidate.pdf").is_file():
        raise RuntimeError(f"Native probe failed: {native.get('error')}; {output}")
    reference = ROOT / "fixtures/reference.pdf"
    reference_count = int(re.search(r"^Pages:\s+(\d+)", command(["pdfinfo", str(reference)]), re.M).group(1))
    ref_info, ref_sizes = page_sizes(reference, reference_count)
    candidate_info, candidate_sizes = page_sizes(output / "candidate.pdf", native["page_count"])
    canvas_equal = len(ref_sizes) == len(candidate_sizes) and all(
        abs(a - b) < 0.02 for ref, candidate in zip(ref_sizes, candidate_sizes) for a, b in zip(ref, candidate)
    )
    for label, pdf in [("reference", reference), ("candidate", output / "candidate.pdf")]:
        command(["pdftoppm", "-f", "1", "-singlefile", "-scale-to", "900", "-png", str(pdf), str(output / label)])
        (output / (label + "-fonts.txt")).write_text(command(["pdffonts", str(pdf)]))
        (output / (label + "-text.txt")).write_text(command(["pdftotext", "-layout", str(pdf), "-"]))
    (output / "reference-info.txt").write_text(ref_info)
    (output / "candidate-info.txt").write_text(candidate_info)
    summary = {
        "import_completed": True, "scribus_version": native["scribus_version"],
        "reference_pages": reference_count, "candidate_pages": native["page_count"],
        "reference_page_sizes_pt": ref_sizes, "candidate_page_sizes_pt": candidate_sizes,
        "page_sizes_match": canvas_equal,
        "fidelity": "failed" if not canvas_equal else "not-established",
        "limits": ["Page size is necessary, not sufficient for fidelity.",
                   "IDML declares Open Sans; reference PDF embeds Minion Pro. Typography equality is not claimed.",
                   "Only geometric-transform rectangles and labels are covered; no photo/crop or broad IDML certification.",
                   "First-page PNGs are not resized to conceal canvas differences."],
    }
    (output / "comparison.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps({"output": str(output), "import_completed": True, "fidelity": summary["fidelity"]}))


if __name__ == "__main__":
    main()
