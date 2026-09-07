import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import type { TemplateAsset } from "@snc/shared";
import type { TemplateArtifactError } from "../../src/services/template-artifact-error.js";

import { createTemplateAssetSnapshot } from "../../src/services/template-asset-snapshot.js";

const fixtureFontPath = resolve(import.meta.dirname, "../../../..", "scripts/experiments/press-templates/typst/fixtures/fonts/LiberationSans-Regular.ttf");

const reasonOf = (result: { readonly ok: boolean; readonly error?: TemplateArtifactError }): string | undefined =>
  result.ok ? undefined : result.error?.reason;

const assetFor = (bytes: Uint8Array): TemplateAsset => ({
  id: "font-regular",
  path: "fonts/LiberationSans-Regular.ttf",
  kind: "font",
  sha256: createHash("sha256").update(bytes).digest("hex"),
  byteLength: bytes.byteLength,
  // Existing licensed Typst experiment fixture; provenance is retained at source.
  provenance: {
    origin: "S/NC Typst press-template experiment fixture",
    revision: null,
    license: "Licensed Liberation Sans fixture; see experiment provenance",
    redistribution: "allowed",
    embedding: "allowed",
  },
});

describe("createTemplateAssetSnapshot", () => {
  it("captures real licensed font bytes and returns isolated copies", async () => {
    const bytes = new Uint8Array(await readFile(fixtureFontPath));
    const asset = assetFor(bytes);
    const result = createTemplateAssetSnapshot([asset], [{ assetId: asset.id, bytes }]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.assets).toHaveLength(1);
    expect(result.value.digest).toMatch(/^[a-f0-9]{64}$/);
    const first = result.value.readAsset(asset.id);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.value).toEqual(bytes);
    first.value[0] = (first.value[0] ?? 0) ^ 0xff;
    const second = result.value.readAsset(asset.id);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.value).toEqual(bytes);
    expect(() => {
      const firstAsset = result.value.assets[0];
      if (!firstAsset) throw new Error("missing asset");
      (firstAsset as { id: string }).id = "changed";
    }).toThrow();
  });

  it("distinguishes inventory, integrity and quota failures", () => {
    const bytes = new Uint8Array([0, 1, 0, 0]);
    const asset = assetFor(bytes);
    expect(createTemplateAssetSnapshot([asset], []).ok).toBe(false);
    expect(reasonOf(createTemplateAssetSnapshot([asset], [{ assetId: asset.id, bytes: new Uint8Array([0, 1, 0, 1]) }]))).toBe("INTEGRITY_MISMATCH");
    expect(reasonOf(createTemplateAssetSnapshot([{ ...asset, path: "fonts/asset.html" }], [{ assetId: asset.id, bytes }]))).toBe("UNSUPPORTED_FORMAT");
    expect(reasonOf(createTemplateAssetSnapshot([{ ...asset, byteLength: 5 }], [{ assetId: asset.id, bytes }]))).toBe("INTEGRITY_MISMATCH");
  });
});
