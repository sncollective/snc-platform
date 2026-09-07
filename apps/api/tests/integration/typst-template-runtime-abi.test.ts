import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { TemplatePackageDescriptor, TemplateRenderRequirements } from "@snc/shared";

import { admitTemplateDirectory } from "../../src/services/template-admission.js";
import { createTemplateRuntime, type TemplateRuntime, type TemplateWorkerInput } from "../../src/services/template-runtime.js";
import type { AdmittedTemplatePackage } from "../../src/services/template-admission.js";

const encoder = new TextEncoder();
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const fontPath = resolve(import.meta.dirname, "../../../../scripts/experiments/press-templates/typst/fixtures/fonts/LiberationSans-Regular.ttf");
const imageBytes = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"));
const requirements: TemplateRenderRequirements = { observations: ["layout", "fit"], guarantees: [] };
const sourceNormal = `#let render(data) = {
  set text(font: "Liberation Sans", fallback: false)
  [
    #text(size: 24pt)[#data.title]
    #par()[#text(size: 11pt)[#data.body]]
  ]
}
`;

let runtime: TemplateRuntime;
let jobRoot: string;
const packageDirectories: string[] = [];

const imageId = (): string => {
  const configured = process.env.TEMPLATE_WORKER_IMAGE_ID;
  if (configured) return configured;
  const tag = execFileSync("docker", ["image", "ls", "--filter", "reference=snc-template-worker:provision-*", "--format", "{{.Repository}}:{{.Tag}}"], { encoding: "utf8" }).trim().split(/\r?\n/).find(Boolean);
  if (!tag) throw new Error("Typst ABI prerequisite unavailable: build the template worker image");
  return execFileSync("docker", ["image", "inspect", "--format", "{{.Id}}", tag], { encoding: "utf8" }).trim();
};

const createPackage = async (source: string, engineVersion = "0.14.2"): Promise<AdmittedTemplatePackage> => {
  const directory = await mkdtemp(join(tmpdir(), "snc-typst-abi-fixture-"));
  packageDirectories.push(directory);
  const sourceBytes = encoder.encode(source);
  const dataBytes = encoder.encode("{}");
  const fontBytes = new Uint8Array(await readFile(fontPath));
  const files = [
    { id: "entry", path: "source/main.typ", kind: "source" as const, bytes: sourceBytes },
    { id: "input", path: "data/input.json", kind: "data" as const, bytes: dataBytes },
    { id: "font", path: "fonts/LiberationSans-Regular.ttf", kind: "font" as const, bytes: fontBytes },
    { id: "image", path: "images/fixture.png", kind: "image" as const, bytes: imageBytes },
  ];
  const provenance = { origin: "trusted Typst ABI test", revision: null, license: "test", redistribution: "allowed" as const, embedding: "allowed" as const };
  const assets = files.map((file) => ({ id: file.id, path: file.path, kind: file.kind, sha256: sha256(file.bytes), byteLength: file.bytes.byteLength, provenance }));
  const descriptor: TemplatePackageDescriptor = {
    id: "typst-abi-integration",
    title: "Trusted Typst ABI integration fixture",
    source: { kind: "typst", entrypointAssetId: "entry", revision: "test", engineVersion },
    content: { schemaId: "press-content", bindings: [{ name: "content", pointer: "", required: true }] },
    assets,
    variants: [{ id: "variant-1", pagination: "single-page", imageSlots: ["image"], outputs: ["layout", "pdf"] }],
    requirements,
    fixtures: [
      { id: "normal", kind: "normal", variantId: "variant-1", inputAssetId: "input", previewAssetIds: [], guidance: "normal" },
      { id: "equal-a", kind: "equal-wrap", variantId: "variant-1", inputAssetId: "input", previewAssetIds: [], guidance: "narrow" },
      { id: "equal-b", kind: "equal-wrap", variantId: "variant-1", inputAssetId: "input", previewAssetIds: [], guidance: "wide" },
      { id: "overflow", kind: "overflow", variantId: "variant-1", inputAssetId: "input", previewAssetIds: [], guidance: "overflow" },
    ],
  };
  for (const file of files) {
    await mkdir(join(directory, file.path.slice(0, file.path.lastIndexOf("/"))), { recursive: true, mode: 0o700 });
    await writeFile(join(directory, file.path), file.bytes, { mode: 0o600 });
  }
  const manifest = encoder.encode(JSON.stringify(descriptor));
  await writeFile(join(directory, "template.json"), manifest, { mode: 0o600 });
  const entries = files.map((file) => [file.path, file.bytes.byteLength, sha256(file.bytes)] as const).sort((left, right) => left[0].localeCompare(right[0]));
  const approval = { digest: sha256(encoder.encode(JSON.stringify([sha256(manifest), entries]))), approvedBy: "integration", approvedAt: "2026-09-07T00:00:00.000Z" };
  const admitted = await admitTemplateDirectory(directory, approval);
  if (!admitted.ok) throw new Error(`Typst ABI fixture admission failed: ${admitted.error.reason}`);
  return admitted.value;
};

const input = (body: string, mode: "layout" | "pdf" = "layout"): TemplateWorkerInput => ({
  jobId: `abi-job-${Math.random().toString(36).slice(2, 10)}`,
  variantId: "variant-1",
  mode,
  page: { widthIn: 8.5, heightIn: 11, insetPt: 36 },
  dataJson: JSON.stringify({ bindings: { title: "ABI fixture", body }, variantId: "variant-1" }),
  requirements: mode === "pdf" ? { observations: ["layout", "fit", "pdf"], guarantees: [] } : requirements,
});

beforeAll(async () => {
  jobRoot = await mkdtemp(join(tmpdir(), "snc-typst-abi-runtime-"));
  const created = await createTemplateRuntime({ imageRef: { kind: "local-image-id", imageId: imageId() }, jobRoot, deploymentId: `abi-${process.pid}` });
  if (!created.ok) throw new Error(`${created.error.reason}: ${created.error.message}`);
  runtime = created.value;
});

afterAll(async () => {
  await runtime?.close();
  for (const directory of packageDirectories) await rm(directory, { recursive: true, force: true });
  if (jobRoot) await rm(jobRoot, { recursive: true, force: true });
});

describe("contained Typst module ABI", () => {
  it("runs the trusted module hook and derives fit from measured content", async () => {
    const admitted = await createPackage(sourceNormal);
    const result = await runtime.execute(input("A normal ABI fixture body."), admitted);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.engineVersion).toBe("0.14.2");
    expect(result.value.runtime.jsVersion).toBe("0.7.0");
    expect(result.value.runtime.fitScope).toBe("wrapper-returned-normal-flow");
    expect(result.value.observations.fit).toMatchObject({ status: "observed", value: { fits: true } });
    expect(result.value.observations.layout).toMatchObject({ status: "observed", value: { unit: "pt", regions: [{ id: "body", dom: null }] } });
  }, 180_000);

  it("observes different heights for equal-character narrow and wide bodies", async () => {
    const admitted = await createPackage(sourceNormal);
    const narrowBody = "ii ".repeat(180);
    const wideBody = "WW ".repeat(180);
    expect(narrowBody.length).toBe(wideBody.length);
    const narrow = await runtime.execute(input(narrowBody), admitted);
    const wide = await runtime.execute(input(wideBody), admitted);
    expect(narrow.ok).toBe(true);
    expect(wide.ok).toBe(true);
    if (!narrow.ok || !wide.ok) return;
    const narrowHeight = narrow.value.observations.layout.status === "observed" ? narrow.value.observations.layout.value.regions[0]?.box.height : null;
    const wideHeight = wide.value.observations.layout.status === "observed" ? wide.value.observations.layout.value.regions[0]?.box.height : null;
    expect(narrowHeight).not.toBeNull();
    expect(wideHeight).not.toBeNull();
    expect(narrowHeight).not.toBe(wideHeight);
  }, 240_000);

  it("rejects measured overflow without producing PDF bytes", async () => {
    const admitted = await createPackage(sourceNormal);
    const result = await runtime.execute(input("Wide overflow fixture. ".repeat(800), "pdf"), admitted);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.error.reason).toBe("FIT_REJECTED");
      expect(result.error.capture?.pdfBytes).toBeNull();
      expect(result.error.capture?.observations.fit).toMatchObject({ status: "observed", value: { fits: false } });
    }
  }, 180_000);

  it("fails a descriptor engine mismatch before imported source execution", async () => {
    const admitted = await createPackage("#let render(data) = panic(\"package source executed\")\n", "0.15.0");
    const result = await runtime.execute(input("must not execute"), admitted);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.error.reason).toBe("ADAPTER_UNAVAILABLE");
      expect(result.error.capture).toBeNull();
    }
  }, 180_000);

  it("rejects missing image/font, host-path, preview and ABI violations", async () => {
    const missingImage = await createPackage("#let render(data) = [#image(\"/package/images/not-mapped.png\")]\n");
    const imageResult = await runtime.execute(input("missing image"), missingImage);
    expect(imageResult.ok).toBe(false);
    if (!imageResult.ok) expect(imageResult.error.error.reason).toBe("ASSET_FAILED");

    const missingFont = await createPackage("#let render(data) = { set text(font: \"font-that-is-not-admitted\", fallback: false); [#data.body] }\n");
    const fontResult = await runtime.execute(input("missing font", "pdf"), missingFont);
    expect(fontResult.ok).toBe(false);
    if (!fontResult.ok) {
      expect(fontResult.error.error.reason).toBe("ASSET_FAILED");
      expect(fontResult.error.capture?.pdfBytes).toBeNull();
      expect(fontResult.error.capture?.observations.resourceFailures.status).toBe("observed");
    }

    const hostRead = await createPackage("#let render(data) = [#let secret = read(\"/etc/passwd\") #text[secret]]\n");
    const hostResult = await runtime.execute(input("host path"), hostRead);
    expect(hostResult.ok).toBe(false);
    if (!hostResult.ok) expect(hostResult.error.error.reason).toBe("RENDER_FAILED");

    const previewImport = await createPackage("#import \"@preview/cetz:0.3.4\": canvas\n#let render(data) = [#data.body]\n");
    const previewResult = await runtime.execute(input("preview import"), previewImport);
    expect(previewResult.ok).toBe(false);
    if (!previewResult.ok) expect(["ASSET_FAILED", "RENDER_FAILED"]).toContain(previewResult.error.error.reason);

    const duplicateMetadata = await createPackage("#let render(data) = [#metadata((jobId: \"spoof\", variantId: \"variant-1\", engine: \"spoof\", availableWidthPt: 1, availableHeightPt: 1, insetPt: 1, contentWidthPt: 1, contentHeightPt: 1)) <snc-runtime-layout> #data.body]\n");
    const duplicateResult = await runtime.execute(input("duplicate metadata"), duplicateMetadata);
    expect(duplicateResult.ok).toBe(false);
    if (!duplicateResult.ok) expect(duplicateResult.error.error.reason).toBe("RENDER_FAILED");

    const invalidHook = await createPackage("#let render(data) = 42\n");
    const hookResult = await runtime.execute(input("invalid hook"), invalidHook);
    expect(hookResult.ok).toBe(false);
    if (!hookResult.ok) expect(hookResult.error.error.reason).toBe("RENDER_FAILED");

    const pageOverride = await createPackage("#let render(data) = { set page(width: 2in, height: 2in); [#data.body] }\n");
    const pageResult = await runtime.execute(input("page override"), pageOverride);
    expect(pageResult.ok).toBe(false);
    if (!pageResult.ok) expect(pageResult.error.error.reason).toBe("RENDER_FAILED");
  }, 420_000);
});
