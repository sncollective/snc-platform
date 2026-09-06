import { describe, expect, it } from "vitest";
import { probeCases, assertProbeCase, sameCharacterCount } from "../src/cases.ts";
import { diagnosticStatus, parseFitMarker } from "../src/evidence.ts";
import { parseJsonLine } from "../src/process.ts";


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
});
