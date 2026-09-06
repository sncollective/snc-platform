"""Run inside Scribus only; observe the pinned IDML without editing it."""

import json
from pathlib import Path
import sys

import scribus


def main(job_path):
    job = json.loads(Path(job_path).read_text())
    report = {"scribus_version": str(scribus.scribus_version), "pages": []}
    try:
        required = {"Open Sans Regular", "Open Sans Bold", "Open Sans Italic", "Open Sans Bold Italic"}
        missing = sorted(required - set(scribus.getFontNames()))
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
