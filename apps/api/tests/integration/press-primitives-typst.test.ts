import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

import { projectPressPrimitivesToTypst } from "@snc/shared";

import { inspectTemplatePdf } from "../../src/services/template-pdf-inspection.js";

const execFileAsync = promisify(execFile);

describe("press primitive Typst projection", () => {
  it("imports the generated definitions into the installed CLI and emits half-letter PDF geometry", async () => {
    const version = await execFileAsync("typst", ["--version"], { encoding: "utf8" });
    expect(version.stdout).toMatch(/^typst\s+\d+\.\d+\.\d+/);
    expect(version.stderr.trim()).toBe("");

    const fixtureRoot = await mkdtemp(join(tmpdir(), "snc-press-primitives-typst-"));
    try {
      await writeFile(join(fixtureRoot, "generated.typ"), projectPressPrimitivesToTypst().text, "utf8");
      await writeFile(join(fixtureRoot, "main.typ"), `#import "generated.typ": *
#set page(
  width: snc_page_half_letter_width,
  height: snc_page_half_letter_height,
  margin: snc_print_inset,
)
#pad(left: snc_print_gutter, right: snc_print_gutter)[
  #text(size: snc_print_space_4)[Typst primitive fixture]
  #v(snc_print_space_8)
  #h(snc_print_space_6)
  #text(size: snc_print_space_2)[stable]
]
`, "utf8");

      const compiled = await execFileAsync(
        "typst",
        ["compile", "--diagnostic-format", "short", "main.typ", "output.pdf"],
        { cwd: fixtureRoot, encoding: "utf8" },
      );
      expect(compiled.stderr.trim()).toBe("");

      const pdf = await readFile(join(fixtureRoot, "output.pdf"));
      const inspected = await inspectTemplatePdf(pdf, {
        maxOutputBytes: 16 * 1024 * 1024,
        maxPdfPages: 1,
      });
      expect(inspected.ok).toBe(true);
      if (!inspected.ok) return;
      expect(inspected.value.pages[0]).toMatchObject({
        index: 0,
        mediaBox: { x: 0, y: 0, width: 396, height: 612 },
        cropBox: { x: 0, y: 0, width: 396, height: 612 },
        rotationDegrees: 0,
      });
    } finally {
      await rm(fixtureRoot, { recursive: true, force: true });
    }
  }, 30_000);
});
