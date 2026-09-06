import { chmod, cp, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { probeCases, assertProbeCase, sameCharacterCount } from "../src/cases.ts";
import { runCancellationProbe } from "../src/cancellation.ts";
import { diagnosticStatus, parseFitMarker } from "../src/evidence.ts";
import { parseJsonLine, runBounded } from "../src/process.ts";
import { runCliCase } from "../src/cli.ts";
import { runWasmCases, validateWorkerResult, WorkerProtocolError } from "../src/wasm.ts";

const packageRoot = process.cwd();


describe("press Typst probe contracts", () => {
  it("keeps case expectations explicit and validates malformed case input", () => {
    expect(probeCases.map((fixture) => fixture.id)).toEqual([
      "normal",
      "wrap-narrow",
      "wrap-wide",
      "overflow",
      "missing-font",
      "missing-image",
    ]);
    expect(sameCharacterCount(probeCases[1]!, probeCases[2]!)).toBe(true);
    expect(() => assertProbeCase({ id: "bad", content: {}, expected: "not-a-status" })).toThrow(/invalid expected status/);
    expect(() => assertProbeCase({ id: "bad", content: [], expected: "fit" })).toThrow(/content must be an object/);
  });

  it("parses observed fit markers rather than inferring capacity from characters", () => {
    expect(parseFitMarker("SNC_PROBE_FIT width=540 height=321.5 limit=720 fits=true")).toEqual({
      widthPt: 540,
      heightPt: 321.5,
      limitPt: 720,
      fits: true,
    });
    expect(parseFitMarker("SNC_PROBE_FIT width=540 height=not-a-number limit=720 fits=true")).toBeNull();
    expect(parseFitMarker("no marker")).toBeNull();
  });

  it("interprets missing fit and strict rejection as diagnostics", () => {
    expect(diagnosticStatus(null, false, [], false)).toBe("diagnostic");
    expect(diagnosticStatus({ widthPt: 540, heightPt: 800, limitPt: 720, fits: false }, true, [], false)).toBe("overflow");
    expect(diagnosticStatus({ widthPt: 540, heightPt: 100, limitPt: 720, fits: true }, true, [], false)).toBe("diagnostic");
    expect(diagnosticStatus({ widthPt: 540, heightPt: 100, limitPt: 720, fits: true }, false, [], true)).toBe("fit");
  });

  it("rejects malformed worker JSON instead of accepting a partial result", () => {
    expect(() => parseJsonLine("not json")).toThrow(/Malformed worker output/);
    expect(parseJsonLine('{"kind":"result","requestId":"ok"}')).toEqual({ kind: "result", requestId: "ok" });
  });

  it("rejects fake worker receipts that are absent, malformed, or missing output", async () => {
    const worker = new URL("./fixtures/fake-worker.ts", import.meta.url).pathname;
    const runFake = (mode: string) => runBounded(process.env.BUN_BIN ?? "bun", ["--no-env-file", "run", worker], { cwd: process.cwd(), timeoutMs: 10_000, env: { FAKE_WORKER_MODE: mode } });
    const absent = await runFake("absent-receipt");
    expect(() => validateWorkerResult(parseJsonLine(absent.stdout.trim()) && (parseJsonLine(absent.stdout.trim()) as Record<string, unknown>).result, { outputExists: false })).toThrow(WorkerProtocolError);
    const missingOutput = await runFake("missing-output");
    const missingPayload = parseJsonLine(missingOutput.stdout.trim()) as { result: unknown };
    expect(() => validateWorkerResult(missingPayload.result, { outputExists: false })).toThrow(/without a PDF output/);
    const invalid = await runFake("invalid-fields");
    const invalidPayload = parseJsonLine(invalid.stdout.trim()) as { result: unknown };
    expect(() => validateWorkerResult(invalidPayload.result, { outputExists: true, outputSha256: "hash" })).toThrow(/fit fields/);
    const malformed = await runFake("malformed");
    expect(() => parseJsonLine(malformed.stdout.trim())).toThrow(/Malformed worker output/);
    const startupFailure = await runWasmCases({
      fixture: probeCases[0]!, packageRoot: process.cwd(), workerPath: worker,
      wasmPath: "missing.wasm", fontPaths: [], caseRoot: process.cwd(), outputRoot: process.cwd(), repeats: 1,
    });
    expect(startupFailure[0]?.status).toBe("failed");
    expect(startupFailure[0]?.status).not.toBe("timeout");
  });

  it("kills a READY-then-stalled worker with the lifecycle deadline and reports reaping", async () => {
    const worker = new URL("./fixtures/fake-worker.ts", import.meta.url).pathname;
    const previous = process.env.FAKE_WORKER_MODE;
    process.env.FAKE_WORKER_MODE = "ready-stall";
    try {
      const observation = await runCancellationProbe({
        packageRoot, workerPath: worker, wasmPath: "unused.wasm", fontPaths: [], lifecycleDeadlineMs: 100, compileDeadlineMs: 50,
      });
      expect(observation.readyMs).not.toBeNull();
      expect(observation.compileStarted).toBe(false);
      expect(observation.lifecycleDeadlineReached).toBe(true);
      expect(observation.compileDeadlineReached).toBe(false);
      expect(observation.terminationStartedMs).not.toBeNull();
      expect(observation.reapedMs).not.toBeNull();
      expect(observation.terminatedMs).toBe(observation.reapedMs);
      expect(observation.signal ?? observation.exitCode).toBeTruthy();
    } finally {
      if (previous === undefined) delete process.env.FAKE_WORKER_MODE;
      else process.env.FAKE_WORKER_MODE = previous;
    }
  }, 10_000);

  it("bounds TERM-resistant initialization failure and reports worker crash", async () => {
    const worker = new URL("./fixtures/fake-worker.ts", import.meta.url).pathname;
    const fixture = probeCases[0]!;
    const outputRoot = await mkdtemp(join(packageRoot, "results/lifecycle-contract-"));
    const previous = process.env.FAKE_WORKER_MODE;
    try {
      process.env.FAKE_WORKER_MODE = "init-fatal-ignore-term";
      const initialization = await runWasmCases({
        fixture, packageRoot, workerPath: worker, wasmPath: "unused.wasm", fontPaths: [],
        caseRoot: packageRoot, outputRoot, repeats: 1, startupTimeoutMs: 1_000,
      });
      expect(initialization[0]?.status).toBe("failed");
      expect(initialization[0]?.diagnostics.join(" ")).toMatch(/synthetic initialization failure/);

      process.env.FAKE_WORKER_MODE = "crash-after-ready";
      const crash = await runWasmCases({
        fixture, packageRoot, workerPath: worker, wasmPath: "unused.wasm", fontPaths: [],
        caseRoot: packageRoot, outputRoot, repeats: 1, startupTimeoutMs: 1_000,
      });
      expect(crash[0]?.status).toBe("failed");
      expect(crash[0]?.diagnostics.join(" ")).toMatch(/closed|exited|request/);
    } finally {
      if (previous === undefined) delete process.env.FAKE_WORKER_MODE;
      else process.env.FAKE_WORKER_MODE = previous;
    }
  }, 10_000);

  it("classifies CLI spawn/crash failures separately from a typed compiler resource diagnostic", async () => {
    const fixture = probeCases.find((candidate) => candidate.id === "missing-image")!;
    const caseRoot = await mkdtemp(join(packageRoot, "results/cli-case-"));
    await cp(join(packageRoot, "fixtures/press.typ"), join(caseRoot, "press.typ"));
    await cp(join(packageRoot, "fixtures/fonts"), join(caseRoot, "fonts"), { recursive: true });
    await writeFile(join(caseRoot, "content.json"), JSON.stringify(fixture.content, null, 2) + "\n");
    const outputRoot = await mkdtemp(join(packageRoot, "results/cli-contract-"));
    const previous = process.env.SNC_TYPST_BIN;
    try {
      process.env.SNC_TYPST_BIN = "/nonexistent-review-typst";
      const missingBinary = await runCliCase({ fixture, packageRoot, caseRoot, outputRoot: join(outputRoot, "missing"), runKind: "cold" });
      expect(missingBinary.status).toBe("failed");
      expect(missingBinary.engineVersion).toBe("unknown");

      const crashPath = join(outputRoot, "fake-crash.sh");
      await writeFile(crashPath, "#!/bin/sh\necho 'synthetic crash' >&2\nexit 37\n");
      await chmod(crashPath, 0o755);
      process.env.SNC_TYPST_BIN = crashPath;
      const crash = await runCliCase({ fixture, packageRoot, caseRoot, outputRoot: join(outputRoot, "crash"), runKind: "cold" });
      expect(crash.status).toBe("failed");

      const invalidVersionDiagnosticPath = join(outputRoot, "invalid-version-diagnostic.sh");
      await writeFile(invalidVersionDiagnosticPath, "#!/bin/sh\necho 'error: file not found: missing-hero.svg' >&2\nexit 1\n");
      await chmod(invalidVersionDiagnosticPath, 0o755);
      process.env.SNC_TYPST_BIN = invalidVersionDiagnosticPath;
      const invalidVersionDiagnostic = await runCliCase({ fixture, packageRoot, caseRoot, outputRoot: join(outputRoot, "invalid-version"), runKind: "cold" });
      expect(invalidVersionDiagnostic.status).toBe("failed");

      process.env.SNC_TYPST_BIN = "typst";
      const compilerDiagnostic = await runCliCase({ fixture, packageRoot, caseRoot, outputRoot: join(outputRoot, "compiler"), runKind: "cold" });
      expect(compilerDiagnostic.status).toBe("diagnostic");
      expect(compilerDiagnostic.engineVersion).toMatch(/^typst\s+\d+\.\d+\.\d+/);
      expect(compilerDiagnostic.diagnostics.some((line) => /(?:file|image).*(?:not found|does not exist)|(?:not found|does not exist).*(?:file|image)/i.test(line))).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.SNC_TYPST_BIN;
      else process.env.SNC_TYPST_BIN = previous;
    }
  }, 60_000);
});
