import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  TemplateRenderReportSchema,
  err,
  ok,
} from "@snc/shared";
import type { TemplatePackageDescriptor, TemplateRenderRequirements } from "@snc/shared";

import type { AdmittedTemplatePackage } from "../../src/services/template-admission.js";
import { renderTypstTemplate } from "../../src/services/typst-template-render.js";
import { TemplateArtifactError } from "../../src/services/template-artifact-error.js";
import { TEMPLATE_RUNTIME_PROFILE } from "../../src/services/template-runtime.js";
import type { TemplateRuntime, TemplateWorkerInput } from "../../src/services/template-runtime.js";
import type { TemplateWorkerCapture } from "../../src/services/template-worker-protocol.js";

const encoder = new TextEncoder();
const hash = (value: string): string => createHash("sha256").update(value).digest("hex");
const bytesHash = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

const observations = (mode: "layout" | "pdf", fit = true): TemplateWorkerCapture["observations"] => ({
  layout: {
    status: "observed",
    value: {
      unit: "pt",
      root: { x: 0, y: 0, width: 612, height: 792 },
      regions: [{ id: "body", box: { x: 36, y: 36, width: 540, height: fit ? 120 : 900 }, dom: null }],
    },
  },
  fit: { status: "observed", value: { fits: fit, issues: fit ? [] : [{ code: "CONTENT_OVERFLOW", regionId: "body", message: "overflow" }] } },
  decisions: { status: "observed", value: [] },
  images: { status: "not-observed", reason: "Typst image placement is not observed" },
  resourceFailures: { status: "observed", value: [] },
  pdf: mode === "layout"
    ? { status: "not-applicable", reason: "PDF serialization was not requested" }
    : {
      status: "observed",
      value: {
        pageCount: 1,
        pages: [{ index: 0, mediaBox: { x: 0, y: 0, width: 612, height: 792 }, cropBox: { x: 0, y: 0, width: 612, height: 792 }, rotationDegrees: 0 }],
      },
    },
  glyphFonts: { status: "not-observed", reason: "Glyph selection is not observed" },
  resourceBytes: { status: "not-observed", reason: "Resource bytes are not observed" },
});

const descriptorFor = (overrides: Partial<TemplatePackageDescriptor> = {}): TemplatePackageDescriptor => ({
  id: "typst-service-fixture",
  title: "Typst service fixture",
  source: { kind: "typst", entrypointAssetId: "entry", revision: "test", engineVersion: "0.14.2" },
  content: { schemaId: "press-content", bindings: [{ name: "content", pointer: "", required: true }] },
  assets: [{
    id: "entry",
    path: "src/main.typ",
    kind: "source",
    sha256: "a".repeat(64),
    byteLength: 1,
    provenance: { origin: "test", revision: null, license: "test", redistribution: "allowed", embedding: "allowed" },
  }, {
    id: "entry-data",
    path: "data/input.json",
    kind: "data",
    sha256: "a".repeat(64),
    byteLength: 1,
    provenance: { origin: "test", revision: null, license: "test", redistribution: "allowed", embedding: "allowed" },
  }],
  variants: [{ id: "standard", pagination: "single-page", imageSlots: [], outputs: ["layout", "pdf"] }],
  requirements: { observations: [], guarantees: [] },
  fixtures: [
    { id: "normal", kind: "normal", variantId: "standard", inputAssetId: "entry-data", previewAssetIds: [], guidance: "normal" },
    { id: "narrow", kind: "equal-wrap", variantId: "standard", inputAssetId: "entry-data", previewAssetIds: [], guidance: "narrow" },
    { id: "wide", kind: "equal-wrap", variantId: "standard", inputAssetId: "entry-data", previewAssetIds: [], guidance: "wide" },
    { id: "overflow", kind: "overflow", variantId: "standard", inputAssetId: "entry-data", previewAssetIds: [], guidance: "overflow" },
  ],
  ...overrides,
});

const admittedFor = (descriptor: TemplatePackageDescriptor = descriptorFor()): AdmittedTemplatePackage => {
  const packageDigest = "b".repeat(64);
  const asset = new Uint8Array([35]);
  return {
    descriptor,
    digest: packageDigest,
    approval: { digest: packageDigest, approvedBy: "unit-test", approvedAt: "2026-09-07T00:00:00.000Z" },
    assetSnapshot: { assets: descriptor.assets, digest: "c".repeat(64), readAsset: () => ok(asset) },
    readAsset: () => ok(asset),
  };
};

const captureFor = (input: TemplateWorkerInput, mode = input.mode, fit = true, pdf = new Uint8Array([1, 2, 3])): TemplateWorkerCapture => ({
  jobId: input.jobId,
  engineVersion: "0.14.2",
  renderInputSha256: bytesHash(encoder.encode(input.dataJson)),
  observations: observations(mode, fit),
  runtime: {
    imageId: `sha256:${"d".repeat(64)}`,
    wrapperSha256: "e".repeat(64),
    wasmSha256: "f".repeat(64),
    lockSha256: "0".repeat(64),
    bunVersion: "1.3.12",
    pythonVersion: "3.12.0",
    jsVersion: "0.7.0",
    osRelease: "test-kernel",
    architecture: "amd64",
    fontAssetIds: [],
    mappedAssetIds: ["entry"],
    fitScope: "wrapper-returned-normal-flow",
  },
  failure: null,
  pdfBytes: mode === "pdf" ? pdf : null,
});

type ExecutionResult = Awaited<ReturnType<TemplateRuntime["execute"]>>;

const runtimeFor = (
  producer: (input: TemplateWorkerInput) => ExecutionResult | Promise<ExecutionResult>,
): TemplateRuntime => ({
  profile: TEMPLATE_RUNTIME_PROFILE,
  execute: async (input) => await producer(input),
  close: async () => ok(undefined),
});

const requestFor = (inputJson: Uint8Array, mode: "layout" | "pdf" = "layout", requirements: TemplateRenderRequirements = { observations: [], guarantees: [] }) => ({
  package: admittedFor(),
  inputJson,
  variantId: "standard",
  mode,
  page: { widthIn: 8.5, heightIn: 11, insetPt: 36 },
  requirements,
});

const runWith = async (
  request: ReturnType<typeof requestFor>,
  producer: (input: TemplateWorkerInput) => ExecutionResult | Promise<ExecutionResult>,
) => renderTypstTemplate(request, { runtime: runtimeFor(producer), adapterBuild: "unit-adapter" });

const successfulProducer = (input: TemplateWorkerInput): ExecutionResult => ok(captureFor(input));

describe("Typst template render adapter", () => {
  it("unions descriptor and caller requirements before preparation or execution", async () => {
    let executed = false;
    const request = requestFor(encoder.encode("{}"), "layout", { observations: ["images"], guarantees: [] });
    const result = await runWith(request, async () => {
      executed = true;
      return ok(captureFor({} as TemplateWorkerInput));
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe("UNSUPPORTED_REQUIREMENT");
    expect(executed).toBe(false);
  });

  it("rejects invalid page and engine inputs before imported source execution", async () => {
    let executed = false;
    const invalidPage = { ...requestFor(encoder.encode("{}")), page: { widthIn: 0, heightIn: 11, insetPt: 36 } };
    const pageResult = await runWith(invalidPage, async () => {
      executed = true;
      return ok(captureFor({} as TemplateWorkerInput));
    });
    expect(pageResult.ok).toBe(false);
    if (!pageResult.ok) expect(pageResult.error.reason).toBe("INPUT_INVALID");
    expect(executed).toBe(false);

    const descriptor = descriptorFor({ source: { kind: "typst", entrypointAssetId: "entry", revision: "test", engineVersion: "0.15.0" } });
    const engineResult = await renderTypstTemplate({ ...requestFor(encoder.encode("{}")), package: admittedFor(descriptor) }, { runtime: runtimeFor(async () => { executed = true; return ok(captureFor({} as TemplateWorkerInput)); }), adapterBuild: "unit-adapter" });
    expect(engineResult.ok).toBe(false);
    if (!engineResult.ok) expect(engineResult.error.reason).toBe("ADAPTER_UNAVAILABLE");
    expect(executed).toBe(false);
  });

  it("uses the shared preparation pipeline once and preserves raw versus mapped hashes", async () => {
    const first = await runWith(requestFor(encoder.encode("{}")), successfulProducer);
    const explicitDefaults = { enabled: false, template: "A", forFansOf: [], members: [], streamingLinks: [], highlights: [], pressQuotes: [], photos: [], gallery: [], releases: [] };
    const second = await runWith(requestFor(encoder.encode(JSON.stringify(explicitDefaults))), successfulProducer);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.value.report.inputSha256).not.toBe(second.value.report.inputSha256);
    expect(first.value.report.mappedInputSha256).toBe(second.value.report.mappedInputSha256);
    expect(first.value.report.renderInput?.kind).toBe("engine-input");
    expect(first.value.report.observations.decisions).toMatchObject({ status: "observed" });
    expect(TemplateRenderReportSchema.safeParse(first.value.report).success).toBe(true);
  });

  it("accepts alternate scalar/array/null/object mappings without resolving media", async () => {
    const descriptor = descriptorFor({ content: {
      schemaId: "press-content",
      bindings: [
        { name: "members", pointer: "/members", required: true },
        { name: "enabled", pointer: "/enabled", required: true },
        { name: "location", pointer: "/location", required: true },
        { name: "banner", pointer: "/banner", required: true },
      ],
    } });
    const packageValue = admittedFor(descriptor);
    let mapped: string | undefined;
    const result = await renderTypstTemplate(
      {
        ...requestFor(encoder.encode(JSON.stringify({ enabled: true, members: [{ name: "Ada" }], location: null, banner: { key: "creators/private/banner.png", alt: "inert" } }))),
        package: packageValue,
      },
      { runtime: runtimeFor(async (input) => { mapped = input.dataJson; return ok(captureFor(input)); }), adapterBuild: "unit-adapter" },
    );
    expect(result.ok).toBe(true);
    expect(mapped).toContain("creators/private/banner.png");
    expect(mapped).not.toContain("http");
  });

  it("returns a portable partial report for observed overflow and no PDF", async () => {
    const result = await runWith(requestFor(encoder.encode(JSON.stringify({ tagline: "Title", longBio: "overflow" })), "pdf"), async (input) => {
      const capture = captureFor(input, "pdf", false);
      return err({ error: new TemplateArtifactError("FIT_REJECTED", "measured overflow"), capture });
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.reason).toBe("FIT_REJECTED");
      expect(result.error.report?.outcome).toBe("rejected");
      expect(result.error.report?.observations.fit).toMatchObject({ status: "observed", value: { fits: false } });
      expect(result.error.report?.output).toBeNull();
    }
  });

  it("trusts only protected PDF geometry and rejects mismatches without parsing in API", async () => {
    const pdfResult = await runWith(requestFor(encoder.encode("{}"), "pdf", { observations: ["pdf"], guarantees: [] }), successfulProducer);
    expect(pdfResult.ok).toBe(true);
    if (!pdfResult.ok) return;
    expect(pdfResult.value.pdf).toEqual(new Uint8Array([1, 2, 3]));
    expect(pdfResult.value.report.observations.pdf).toMatchObject({ status: "observed", value: { pageCount: 1 } });

    const mismatch = await runWith(requestFor(encoder.encode("{}"), "pdf"), async (input) => {
      const original = captureFor(input, "pdf");
      const capture: TemplateWorkerCapture = { ...original, observations: { ...original.observations, pdf: { status: "observed", value: { pageCount: 1, pages: [{ index: 0, mediaBox: { x: 0, y: 0, width: 1, height: 1 }, cropBox: { x: 0, y: 0, width: 1, height: 1 }, rotationDegrees: 0 }] } } } };
      return ok(capture);
    });
    expect(mismatch.ok).toBe(false);
    if (!mismatch.ok) expect(mismatch.error.reason).toBe("FIT_REJECTED");
  });

  it("refuses completed PDF output when the protected capture did not inspect it", async () => {
    const result = await runWith(requestFor(encoder.encode("{}"), "pdf"), async (input) => {
      const capture = captureFor(input, "pdf");
      capture.observations.pdf = { status: "not-applicable", reason: "not inspected" };
      return ok(capture);
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe("PDF_INSPECTION_FAILED");
  });
});
