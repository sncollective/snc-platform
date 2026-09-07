import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { err, ok } from "@snc/shared";
import type { TemplateContentMapping, TemplateJsonValue } from "@snc/shared";

import { TemplateArtifactError } from "../../src/services/template-artifact-error.js";
import {
  prepareTemplateContent,
} from "../../src/services/template-content-binding.js";
import type { TrustedTemplateInputModel } from "../../src/services/template-content-binding.js";

const mapping: TemplateContentMapping = {
  schemaId: "card-deck-fixture",
  bindings: [
    { name: "cards", pointer: "/rows", required: true },
    { name: "title", pointer: "/meta/title", required: false },
  ],
};

const model: TrustedTemplateInputModel = {
  schemaId: "card-deck-fixture",
  validateAndDefault(raw: TemplateJsonValue) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return err(new TemplateArtifactError("INPUT_INVALID", "Card input is invalid"));
    const object = raw as Record<string, TemplateJsonValue>;
    return ok({
      rows: object.rows ?? [],
      meta: typeof object.meta === "object" && object.meta !== null && !Array.isArray(object.meta)
        ? { ...(object.meta as Record<string, TemplateJsonValue>), title: (object.meta as Record<string, TemplateJsonValue>).title ?? "default" }
        : { title: "default" },
    });
  },
};

const identityModel: TrustedTemplateInputModel = {
  schemaId: "card-deck-fixture",
  validateAndDefault(raw: TemplateJsonValue) {
    return ok(raw);
  },
};

const hash = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const reasonOf = (result: { readonly ok: boolean; readonly error?: TemplateArtifactError }): string | undefined =>
  result.ok ? undefined : result.error?.reason;

describe("prepareTemplateContent", () => {
  it("validates/defaults before RFC 6901 projection and hashes exact layers", () => {
    const firstBytes = new TextEncoder().encode('{"rows":[{"name":"Scout"}],"meta":{}}');
    const secondBytes = new TextEncoder().encode('{ "rows": [{ "name": "Scout" }], "meta": { "title": "default" } }');
    const first = prepareTemplateContent(mapping, firstBytes, [model]);
    const second = prepareTemplateContent(mapping, secondBytes, [model]);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.value.bindings.cards).toEqual([{ name: "Scout" }]);
    expect(first.value.bindings.title).toBe("default");
    expect(first.value.inputSha256).toBe(hash(firstBytes));
    expect(first.value.inputSha256).not.toBe(second.value.inputSha256);
    expect(first.value.mappedInputSha256).toBe(second.value.mappedInputSha256);
    expect(() => {
      (first.value.bindings.cards as unknown[]).push({ name: "mutated" });
    }).toThrow();
  });

  it("scans overwritten unknown subtrees and escaped forbidden keys before the model", () => {
    const callback = vi.fn(model.validateAndDefault);
    const instrumented = { ...model, validateAndDefault: callback };
    const forbidden = prepareTemplateContent(mapping, new TextEncoder().encode('{"rows":[],"ignored":{"\\u005f\\u005fproto__":{"bad":true}}}'), [instrumented]);
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.error.reason).toBe("INPUT_INVALID");
    expect(callback).not.toHaveBeenCalled();

    const duplicate = prepareTemplateContent(mapping, new TextEncoder().encode('{"rows":[],"ignored":{"safe":1},"ignored":{"constructor":{"bad":true}}}'), [instrumented]);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.error.reason).toBe("INPUT_INVALID");
    expect(callback).not.toHaveBeenCalled();
  });

  it("distinguishes malformed mappings, unavailable models, missing values and safe pointers", () => {
    expect(reasonOf(prepareTemplateContent({ ...mapping, schemaId: "missing-model" }, new TextEncoder().encode("{}"), [model]))).toBe("ADAPTER_UNAVAILABLE");
    expect(reasonOf(prepareTemplateContent({ ...mapping, bindings: [{ name: "cards", pointer: "/rows~2bad", required: true }] }, new TextEncoder().encode("{}"), [model]))).toBe("INPUT_INVALID");
    expect(reasonOf(prepareTemplateContent({ ...mapping, bindings: [{ name: "cards", pointer: "/missing", required: true }] }, new TextEncoder().encode("{}"), [model]))).toBe("INPUT_INVALID");
    expect(prepareTemplateContent({ ...mapping, bindings: [{ name: "cards", pointer: "/missing", required: false }] }, new TextEncoder().encode("{}"), [model]).ok).toBe(true);
  });

  it("rejects bounded raw and callback results", () => {
    const huge = new TextEncoder().encode(JSON.stringify({ rows: ["x".repeat(1024 * 1024)] }));
    expect(reasonOf(prepareTemplateContent(mapping, huge, [model]))).toBe("LIMIT_EXCEEDED");
    const badModel: TrustedTemplateInputModel = {
      schemaId: model.schemaId,
      validateAndDefault: () => ok({ value: Number.POSITIVE_INFINITY }),
    };
    expect(reasonOf(prepareTemplateContent(mapping, new TextEncoder().encode("{}"), [badModel]))).toBe("INPUT_INVALID");
  });

  it("bounds projected roots, including wrapper depth and duplicate node amplification", () => {
    let nested: Record<string, TemplateJsonValue> = {};
    for (let index = 0; index < 31; index += 1) nested = { child: nested };
    const depthResult = prepareTemplateContent(
      { schemaId: "card-deck-fixture", bindings: [{ name: "root", pointer: "", required: true }] },
      new TextEncoder().encode(JSON.stringify(nested)),
      [identityModel],
    );
    expect(reasonOf(depthResult)).toBe("INPUT_INVALID");

    const rows = Array.from({ length: 30_000 }, () => 0);
    const amplified = prepareTemplateContent(
      { schemaId: "card-deck-fixture", bindings: [{ name: "left", pointer: "/rows", required: true }, { name: "right", pointer: "/rows", required: true }] },
      new TextEncoder().encode(JSON.stringify({ rows })),
      [identityModel],
    );
    expect(reasonOf(amplified)).toBe("INPUT_INVALID");
  });

  it("rejects forbidden binding names and mapped byte-cap amplification", () => {
    const forbidden = prepareTemplateContent(
      { schemaId: "card-deck-fixture", bindings: [{ name: "constructor", pointer: "", required: true }] },
      new TextEncoder().encode("{}"),
      [identityModel],
    );
    expect(reasonOf(forbidden)).toBe("INPUT_INVALID");

    const mappedBytes = prepareTemplateContent(
      { schemaId: "card-deck-fixture", bindings: [{ name: "left", pointer: "/value", required: true }, { name: "right", pointer: "/value", required: true }] },
      new TextEncoder().encode(JSON.stringify({ value: "x".repeat(700_000) })),
      [identityModel],
    );
    expect(reasonOf(mappedBytes)).toBe("LIMIT_EXCEEDED");
  });
});
