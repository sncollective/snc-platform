import { mkdtemp, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { inspectPdf } from "../src/pdf-tools.ts";
import { probeCases } from "../src/cases.ts";
import { sha256File } from "../src/evidence.ts";
import { runProbe } from "../src/run.ts";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

describe("pinned Typst CLI and Bun-WASM evidence", () => {
  it("runs every required fixture twice on both engines", async () => {
    const outputRoot = await mkdtemp(join(packageRoot, "results/engine-test-"));
    const { receipt } = await runProbe({ outputRoot, repeats: 2 });
    expect(receipt.results).toHaveLength(24);
    expect(receipt.results.every((result) => result.status === result.expected)).toBe(true);
    expect(receipt.cliVersion).toContain("0.15.0");
    expect(receipt.wasmVersion).toBe("0.14.2");
    expect(receipt.results.every((result) => result.fetchAttempts.length === 0)).toBe(true);
    expect(receipt.hashes["fixtures/content.json"]).toBe(await sha256File(join(packageRoot, "fixtures/content.json")));
    expect(receipt.hashes["src/cases.ts"]).toBe(await sha256File(join(packageRoot, "src/cases.ts")));
    const contentPaths = [...new Set(receipt.results.map((result) => result.contentPath))];
    expect(contentPaths).toHaveLength(probeCases.length);
    for (const contentPath of contentPaths) {
      expect(contentPath).toBeTruthy();
      const absolutePath = join(packageRoot, contentPath!);
      expect(receipt.hashes[contentPath!]).toBe(await sha256File(absolutePath));
      const written = JSON.parse(await readFile(absolutePath, "utf8")) as Record<string, unknown>;
      const caseId = contentPath!.split("/").at(-2);
      expect(written).toEqual(probeCases.find((fixture) => fixture.id === caseId)?.content);
    }

    for (const engine of ["cli", "bun-wasm"] as const) {
      const narrow = receipt.results.find((result) => result.engine === engine && result.caseId === "wrap-narrow");
      const wide = receipt.results.find((result) => result.engine === engine && result.caseId === "wrap-wide");
      expect(narrow?.fit?.fits).toBe(true);
      expect(wide?.fit?.fits).toBe(true);
      expect(narrow?.fit?.heightPt).not.toBe(wide?.fit?.heightPt);
      const overflow = receipt.results.find((result) => result.engine === engine && result.caseId === "overflow");
      expect(overflow?.status).toBe("overflow");
      expect(overflow?.pdfEmittedDespiteStatus).toBe(false);
      const missingFont = receipt.results.find((result) => result.engine === engine && result.caseId === "missing-font");
      expect(missingFont?.diagnostics.some((line) => /font/i.test(line))).toBe(true);
    }

    // Creation metadata may change across seconds; layout/text are the contract.
    expect(receipt.repeats.filter((comparison) => comparison.caseId === "normal").every((comparison) => comparison.normalizedStable && comparison.rasterStable)).toBe(true);
    const normal = receipt.results.find((result) => result.engine === "cli" && result.caseId === "normal" && result.runKind === "cold");
    expect(normal?.outputPath).toBeTruthy();
    const inspection = await inspectPdf(join(packageRoot, normal!.outputPath!), packageRoot);
    expect(inspection.info).toContain("Page size:       612 x 792 pts (letter)");
    expect(inspection.text).toContain("SNC_PROBE_FIT");
    expect(inspection.rasterPath).toBeTruthy();
    expect(receipt.cancellation.engineVersion).toBe("0.14.2");
    expect(receipt.cancellation.readyMs).not.toBeNull();
    expect(receipt.cancellation.compileStarted).toBe(true);
    expect(receipt.cancellation.heartbeatBefore).toBeGreaterThan(0);
    expect(receipt.cancellation.compileCompleted || receipt.cancellation.deadlineReached).toBe(true);
    expect(receipt.cancellation.child).toBe("wasm-stress-child.ts");
  }, 240_000);
});
