#!/usr/bin/env bun
import { readFile, writeFile } from "node:fs/promises";

import { inspectTemplatePdf } from "../template-pdf-inspection.bundle.js";

const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;

const main = async (): Promise<number> => {
  try {
    const bytes = new Uint8Array(await readFile("/input/fixture.pdf"));
    const result = await inspectTemplatePdf(bytes, { maxOutputBytes: MAX_OUTPUT_BYTES, maxPdfPages: 100 });
    const encoded = JSON.stringify(result);
    await writeFile("/output/inspection.json", encoded, { mode: 0o600 });
    process.stdout.write(`${encoded}\n`);
    return result.ok ? 0 : 1;
  } catch {
    const result = { ok: false, error: { reason: "PDF_INSPECTION_FAILED", message: "PDF output could not be inspected" } };
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return 1;
  }
};

if (import.meta.main) process.exitCode = await main();
