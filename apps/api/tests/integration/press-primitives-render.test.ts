import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterAll, describe, expect, it } from "vitest";

import { inspectTemplatePdf } from "../../src/services/template-pdf-inspection.js";
import { closeBrowserPdf, renderBrowserPdfWithReport } from "../../src/services/browser-pdf.js";

const execFileAsync = promisify(execFile);

const generatedCss = readFileSync(
  resolve(import.meta.dirname, "../../../../apps/web/src/styles/tokens/generated/press-primitives.css"),
  "utf8",
);

const renderFixture = async (useVariables: boolean) => {
  const pageWidth = useVariables ? "var(--press-page-half-letter-width)" : "396pt";
  const pageHeight = useVariables ? "var(--press-page-half-letter-height)" : "612pt";
  const sheetWidth = useVariables ? "var(--press-page-half-letter-width)" : "396pt";
  const sheetHeight = useVariables ? "var(--press-page-half-letter-height)" : "612pt";
  return renderBrowserPdfWithReport(
    {
      html: "<!doctype html><html><head></head><body><article data-pdf-sheet data-template-region=\"sheet\"><span data-template-region=\"content\">Half-letter primitive fixture</span></article></body></html>",
      style: `${generatedCss}
@page { size: ${pageWidth} ${pageHeight}; margin: 0; }
html, body { margin: 0; padding: 0; }
[data-pdf-sheet] { box-sizing: border-box; width: ${sheetWidth}; height: ${sheetHeight}; margin: 0; padding: var(--print-inset); }
[data-template-region=\"content\"] { display: block; width: 100%; }`,
      singlePage: true,
    },
    { mode: "pdf", maxOutputBytes: 16 * 1024 * 1024, maxPdfPages: 1 },
  );
};

const inspect = async (result: Awaited<ReturnType<typeof renderFixture>>) => {
  expect(result.ok).toBe(true);
  if (!result.ok) return null;
  expect(result.value.pdf).not.toBeNull();
  if (!result.value.pdf) return null;

  const layout = result.value.observations.layout;
  const fit = result.value.observations.fit;
  expect(layout.status).toBe("observed");
  expect(fit.status).toBe("observed");
  if (layout.status !== "observed" || fit.status !== "observed") return null;
  expect(fit.value.fits).toBe(true);
  expect(layout.value.root).toMatchObject({ x: 0, y: 0, width: 528, height: 816 });

  // Content-region bounds are asserted against independent literal spacing so a
  // missing/broken --print-inset (36pt = 48px) fails visibly even though the outer
  // sheet box and PDF page boxes would stay identical: content must start at
  // (48, 48) with width 528 - 2*48 = 432px.
  const contentRegion = layout.value.regions.find((region) => region.id === "content");
  expect(contentRegion).toBeDefined();
  if (!contentRegion) return null;
  expect(contentRegion.box.x).toBe(48);
  expect(contentRegion.box.y).toBe(48);
  expect(contentRegion.box.width).toBe(432);
  expect(contentRegion.box.height).toBeGreaterThan(0);

  const inspected = await inspectTemplatePdf(result.value.pdf, {
    maxOutputBytes: 16 * 1024 * 1024,
    maxPdfPages: 1,
  });
  expect(inspected.ok).toBe(true);
  if (!inspected.ok) return null;
  expect(inspected.value.pages[0]).toMatchObject({
    index: 0,
    mediaBox: { x: 0, y: 0, width: 396, height: 612 },
    cropBox: { x: 0, y: 0, width: 396, height: 612 },
    rotationDegrees: 0,
  });
  return { layout: layout.value.root, page: inspected.value.pages[0] };
};

describe("press primitive Chromium page variables", () => {
  afterAll(async () => {
    await closeBrowserPdf();
  });

  it("matches a literal half-letter page and preserves fit geometry", async () => {
    const variable = await inspect(await renderFixture(true));
    const literal = await inspect(await renderFixture(false));
    expect(variable).not.toBeNull();
    expect(literal).not.toBeNull();
    expect(variable).toEqual(literal);
  }, 30_000);

  it("renders observable normalized text and half-letter raster dimensions", async () => {
    const result = await renderFixture(true);
    expect(result.ok).toBe(true);
    if (!result.ok || !result.value.pdf) return;

    const work = await mkdtemp(join(tmpdir(), "press-primitives-"));
    try {
      const pdfPath = join(work, "fixture.pdf");
      await writeFile(pdfPath, result.value.pdf);

      // Normalized text: the fixture string survives rendering, whitespace-normalized.
      const { stdout: rawText } = await execFileAsync("pdftotext", [pdfPath, "-"], {
        maxBuffer: 1024 * 1024,
      });
      expect(rawText.replace(/\s+/g, " ").trim()).toContain("Half-letter primitive fixture");

      // Raster dimensions: 396x612pt at 150 dpi = 825x1275 px exactly.
      await execFileAsync("pdftoppm", ["-r", "150", "-png", "-singlefile", pdfPath, join(work, "page")], {
        maxBuffer: 1024 * 1024,
      });
      const { stdout: sizeJson } = await execFileAsync(
        "python3",
        [
          "-c",
          "from PIL import Image; import json; print(json.dumps(Image.open(\"page.png\").size))",
        ],
        { cwd: work, maxBuffer: 1024 * 1024 },
      );
      expect(JSON.parse(sizeJson)).toEqual([825, 1275]);
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }, 30_000);
});
