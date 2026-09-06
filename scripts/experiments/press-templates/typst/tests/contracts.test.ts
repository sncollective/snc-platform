import { describe, expect, it } from "vitest";
import { probeCases, assertProbeCase, sameCharacterCount } from "../src/cases.ts";
import { diagnosticStatus, parseFitMarker } from "../src/evidence.ts";
import { parseJsonLine, runBounded } from "../src/process.ts";
import { runWasmCases, validateWorkerResult, WorkerProtocolError } from "../src/wasm.ts";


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
});
