import { describe, expect, it } from "vitest";

import {
  TemplateContentMappingSchema,
  TemplatePackageDescriptorSchema,
  TemplateRenderReportSchema,
  TemplateJsonValueSchema,
} from "../src/template-artifact.js";

const baseDescriptor = () => ({
  id: "card-fixture",
  title: "Card fixture",
  source: { kind: "adapter", adapterId: "fixture-adapter", revision: "test" },
  content: { schemaId: "card-deck-fixture", bindings: [{ name: "cards", pointer: "/rows", required: true }] },
  assets: [
    {
      id: "fixture-input",
      path: "data/input.json",
      kind: "data",
      sha256: "a".repeat(64),
      byteLength: 2,
      provenance: { origin: "test fixture", revision: null, license: "test", redistribution: "allowed", embedding: "allowed" },
    },
    {
      id: "fixture-preview",
      path: "preview/normal.png",
      kind: "preview",
      sha256: "b".repeat(64),
      byteLength: 2,
      provenance: { origin: "test fixture", revision: null, license: "test", redistribution: "allowed", embedding: "allowed" },
    },
  ],
  variants: [{ id: "single", pagination: "single-page", imageSlots: [], outputs: ["layout"] }],
  requirements: { observations: ["layout", "fit"], guarantees: [] },
  fixtures: [
    { id: "normal", kind: "normal", variantId: "single", inputAssetId: "fixture-input", previewAssetIds: ["fixture-preview"], guidance: "Normal card fixture" },
    { id: "equal-a", kind: "equal-wrap", variantId: "single", inputAssetId: "fixture-input", previewAssetIds: [], guidance: "Narrow card fixture" },
    { id: "equal-b", kind: "equal-wrap", variantId: "single", inputAssetId: "fixture-input", previewAssetIds: [], guidance: "Wide card fixture" },
    { id: "overflow", kind: "overflow", variantId: "single", inputAssetId: "fixture-input", previewAssetIds: [], guidance: "Overflow card fixture" },
  ],
});

describe("template artifact schemas", () => {
  it("accepts a portable card-shaped descriptor and strict mapping", () => {
    expect(TemplateContentMappingSchema.safeParse({
      schemaId: "card-deck-fixture",
      bindings: [{ name: "cards", pointer: "/rows", required: true }],
    }).success).toBe(true);
    expect(TemplatePackageDescriptorSchema.safeParse(baseDescriptor()).success).toBe(true);
    expect(TemplateContentMappingSchema.safeParse({
      schemaId: "card-deck-fixture",
      bindings: [{ name: "cards", pointer: "/rows", required: true, extra: true }],
    }).success).toBe(false);
  });

  it("keeps declaration-only glyph and resource observations unavailable", () => {
    const result = TemplateRenderReportSchema.safeParse({
      package: { id: "card-fixture", digest: "a".repeat(64) },
      variantId: "single",
      mode: "layout",
      outcome: "completed",
      inputSha256: "a".repeat(64),
      mappedInputSha256: "b".repeat(64),
      renderInput: null,
      startedAt: "2026-09-07T00:00:00.000Z",
      engine: { name: "fixture", version: null, adapterBuild: "test" },
      profile: {
        id: "profile",
        guarantees: [],
        limits: { wallMs: 1, concurrency: 1, maxOutputBytes: 1, maxPdfPages: 1, cpuMs: null, cpuQuota: null, memoryBytes: null },
      },
      requirements: { observations: [], guarantees: [] },
      effectiveParameters: {},
      requestedPage: { widthIn: 8.5, heightIn: 11 },
      observations: {
        layout: { status: "not-observed", reason: "not measured" },
        fit: { status: "not-observed", reason: "not measured" },
        decisions: { status: "observed", value: [] },
        images: { status: "observed", value: [] },
        resourceFailures: { status: "observed", value: [] },
        pdf: { status: "not-applicable", reason: "layout mode" },
        glyphFonts: { status: "not-observed", reason: "not instrumented" },
        resourceBytes: { status: "not-observed", reason: "not captured" },
      },
      output: null,
    });
    expect(result.success).toBe(true);
    expect(TemplateRenderReportSchema.safeParse({
      ...(result.success ? result.data : {}),
      observations: {
        ...(result.success ? result.data.observations : {}),
        glyphFonts: { status: "observed", value: undefined },
      },
    }).success).toBe(false);
  });

  it("bounds finite JSON and rejects nonfinite values", () => {
    expect(TemplateJsonValueSchema.safeParse({ ok: true, count: 1 }).success).toBe(true);
    expect(TemplateJsonValueSchema.safeParse({ count: Number.POSITIVE_INFINITY }).success).toBe(false);
    expect(TemplateJsonValueSchema.safeParse({ count: undefined }).success).toBe(false);
  });
});
