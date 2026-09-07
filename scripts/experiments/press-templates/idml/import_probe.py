"""Run inside Scribus only; observe the pinned IDML without editing it."""

import json
from pathlib import Path
import sys

import scribus


SCRIPT_VERSION = "idml-import-probe/2"


def _scripter_version():
    """Return only version values exposed by this Scribus Scripter build."""
    for name in ("scripter_version", "SCRIPT_VERSION", "SCRIPTER_VERSION", "getVersion"):
        value = getattr(scribus, name, None)
        if callable(value):
            try:
                value = value()
            except Exception:
                continue
        if value is not None and str(value):
            return str(value)
    # This build exposes no separate Scripter ABI version. Keep that fact
    # explicit rather than mistaking the application version for one.
    return "not-exposed-by-scribus"


def _value(value):
    """Make Scripter export settings JSON-safe without evaluating objects."""
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    if isinstance(value, (list, tuple)):
        return [_value(item) for item in value]
    return str(value)


def _pdf_export_settings(pdf):
    """Capture the bounded PDFfile settings used by this probe.

    Scribus has changed PDFfile attributes across releases.  Reading known
    settings defensively records the complete set exposed by the installed
    build without turning an absent optional setting into a guessed default.
    """
    names = (
        "file", "pages", "thumbnails", "thumbnailscale", "compress",
        "compressmtd", "quality", "resolution", "version", "binding",
        "fontEmbedding", "fonts", "outdst", "bleedMarks", "cropMarks",
        "registrationMarks", "colorMarks", "markOffset", "cropMarks",
        "bleedRight", "bleedLeft", "bleedTop", "bleedBottom", "printer",
        "profile", "intent", "fixedStrokeWidth", "includeLayers",
    )
    settings = {}
    unexposed = []
    for name in names:
        try:
            settings[name] = _value(getattr(pdf, name))
        except Exception:
            unexposed.append(name)
    settings["unexposed_known_settings"] = unexposed
    return settings


def main(job_path):
    job = json.loads(Path(job_path).read_text())
    report = {
        "probe_version": SCRIPT_VERSION,
        "scribus_version": str(scribus.scribus_version),
        "scripter_version": _scripter_version(),
        "font_preflight": {},
        "pages": [],
    }
    try:
        required = set(job.get("required_font_names") or [
            "Open Sans Regular", "Open Sans Bold", "Open Sans Italic",
            "Open Sans Bold Italic",
        ])
        available = sorted(str(name) for name in scribus.getFontNames())
        missing = sorted(required - set(available))
        report["font_preflight"] = {
            "required": sorted(required),
            "available_count": len(available),
            "required_available": sorted(required & set(available)),
            "missing": missing,
        }
        if missing:
            raise RuntimeError("Missing fixture fonts before import: " + ", ".join(missing))
        scribus.openDoc(job["input"])
        scribus.setUnit(scribus.UNIT_POINTS)
        report["page_count"] = scribus.pageCount()
        for page in range(1, scribus.pageCount() + 1):
            scribus.gotoPage(page)
            items = []
            for name, kind, _ in scribus.getPageItems():
                item = {
                    "name": name, "kind": kind,
                    "position_pt": scribus.getPosition(name),
                    "size_pt": scribus.getSize(name),
                    "rotation": scribus.getRotation(name),
                }
                if kind == 4:
                    item.update(text=scribus.getAllText(name), font=scribus.getFont(name),
                                overflow=scribus.textOverflows(name))
                items.append(item)
            report["pages"].append({"page": page, "size_pt": scribus.getPageSize(), "items": items})
        pdf = scribus.PDFfile()
        pdf.file = job["output"]
        pdf.pages = list(range(1, scribus.pageCount() + 1))
        report["export_settings"] = _pdf_export_settings(pdf)
        pdf.save()
        report["ok"] = True
    except Exception as error:
        report.update(ok=False, error=str(error))
    finally:
        if scribus.haveDoc():
            scribus.closeDoc()
        Path(job["report"]).write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    main(sys.argv[1])
