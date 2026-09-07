import { createHash } from "node:crypto";
import { chmod, cp, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { execFileSync as runSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  PRESS_PRIMITIVES,
  TemplateRenderReportSchema,
  projectPressPrimitivesToTypst,
} from "@snc/shared";
import type { TemplatePackageDescriptor, TemplateRenderRequirements } from "@snc/shared";

import { admitTemplateDirectory } from "../../src/services/template-admission.js";
import type { AdmittedTemplatePackage } from "../../src/services/template-admission.js";
import { renderTypstTemplate } from "../../src/services/typst-template-render.js";
import { createTemplateRuntime } from "../../src/services/template-runtime.js";
import type { TemplateRuntime } from "../../src/services/template-runtime.js";

const fixtureRoot = resolve(import.meta.dirname, "../fixtures/typst-template");
const privateFixtureRoots: string[] = [];

const privateize = async (root: string): Promise<void> => {
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const child = join(root, entry.name);
    if (entry.isDirectory()) await privateize(child);
    await chmod(child, entry.isDirectory() ? 0o700 : 0o600);
  }
  await chmod(root, 0o700);
};
const encoder = new TextEncoder();
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const page = {
  widthIn: PRESS_PRIMITIVES.pages.letter.width.valuePt / 72,
  heightIn: PRESS_PRIMITIVES.pages.letter.height.valuePt / 72,
  insetPt: PRESS_PRIMITIVES.spacing.inset.valuePt,
};
const layoutRequirements: TemplateRenderRequirements = { observations: ["layout", "fit", "decisions", "resourceFailures"], guarantees: [] };

const imageId = (): string => {
  const configured = process.env.TEMPLATE_WORKER_IMAGE_ID;
  if (configured && /^sha256:[a-f0-9]{64}$/.test(configured)) return configured;
  const tag = runSync("docker", ["image", "ls", "--filter", "reference=snc-template-worker:provision-*", "--format", "{{.Repository}}:{{.Tag}}"], { encoding: "utf8" }).trim().split(/\r?\n/).find(Boolean);
  if (!tag) throw new Error("Typst render prerequisite unavailable: build the digest-pinned template worker image");
  return runSync("docker", ["image", "inspect", "--format", "{{.Id}}", tag], { encoding: "utf8" }).trim();
};

const admitFixture = async (name: "normal" | "alternate"): Promise<AdmittedTemplatePackage> => {
  const privateRoot = await mkdtemp(join(tmpdir(), "snc-typst-fixture-"));
  const directory = join(privateRoot, name);
  privateFixtureRoots.push(privateRoot);
  await cp(join(fixtureRoot, name), directory, { recursive: true });
  await privateize(privateRoot);
  const manifestBytes = new Uint8Array(await readFile(join(directory, "template.json")));
  const descriptor = JSON.parse(new TextDecoder().decode(manifestBytes)) as TemplatePackageDescriptor;
  const payload = await Promise.all(descriptor.assets.map(async (asset) => {
    const bytes = new Uint8Array(await readFile(join(directory, asset.path)));
    return [asset.path, bytes.byteLength, sha256(bytes)] as const;
  }));
  payload.sort((left, right) => left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0);
  const approval = {
    digest: sha256(encoder.encode(JSON.stringify([sha256(manifestBytes), payload]))),
    approvedBy: "typst-render-integration",
    approvedAt: "2026-09-07T00:00:00.000Z",
  };
  const result = await admitTemplateDirectory(directory, approval);
  if (!result.ok) throw new Error(`${result.error.reason}: ${result.error.message}`);
  return result.value;
};

let runtime: TemplateRuntime;
let jobRoot: string;
let normal: AdmittedTemplatePackage;
let alternate: AdmittedTemplatePackage;

beforeAll(async () => {
  jobRoot = await mkdtemp(join(tmpdir(), "snc-typst-render-proof-"));
  const result = await createTemplateRuntime({ imageRef: { kind: "local-image-id", imageId: imageId() }, jobRoot, deploymentId: `render-proof-${process.pid}` });
  if (!result.ok) throw new Error(`${result.error.reason}: ${result.error.message}`);
  runtime = result.value;
  normal = await admitFixture("normal");
  alternate = await admitFixture("alternate");
});

afterAll(async () => {
  await runtime?.close();
  if (jobRoot) await rm(jobRoot, { recursive: true, force: true });
  await Promise.all(privateFixtureRoots.map((root) => rm(root, { recursive: true, force: true })));
});

const renderFixture = async (
  packageValue: AdmittedTemplatePackage,
  file: string,
  variantId: string,
  mode: "layout" | "pdf" = "layout",
  requirements: TemplateRenderRequirements = layoutRequirements,
) => renderTypstTemplate({
  package: packageValue,
  inputJson: new Uint8Array(await readFile(file)),
  variantId,
  mode,
  page,
  requirements,
}, { runtime, adapterBuild: "integration-typst-render-proof" });

describe("protected Typst template render proof", () => {
  it("admits the raw PressContent fixture and uses the generated primitive projection", async () => {
    const projection = projectPressPrimitivesToTypst(PRESS_PRIMITIVES).text;
    const projectionAsset = normal.readAsset("projection");
    if (!projectionAsset.ok) throw new Error("Fixture projection asset was not admitted");
    const source = new TextDecoder().decode(projectionAsset.value);
    expect(source).toBe(projection);
    const result = await renderFixture(normal, join(fixtureRoot, "normal/data/normal.json"), "standard");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(TemplateRenderReportSchema.safeParse(result.value.report).success).toBe(true);
    expect(result.value.report.requestedPage).toEqual({ widthIn: 8.5, heightIn: 11 });
    expect(result.value.report.engine).toMatchObject({ name: "Typst", version: "0.14.2", adapterBuild: "integration-typst-render-proof" });
    expect(result.value.report.renderInput?.kind).toBe("engine-input");
    expect(result.value.report.observations.images.status).toBe("not-observed");
    expect(result.value.report.observations.glyphFonts.status).toBe("not-observed");
    expect(result.value.report.observations.resourceBytes.status).toBe("not-observed");
  }, 240_000);

  it("observes different measured heights for equal-character narrow and wide bodies", async () => {
    const narrow = await renderFixture(normal, join(fixtureRoot, "normal/data/equal-wrap-narrow.json"), "standard");
    const wide = await renderFixture(normal, join(fixtureRoot, "normal/data/equal-wrap-wide.json"), "standard");
    expect(narrow.ok).toBe(true);
    expect(wide.ok).toBe(true);
    if (!narrow.ok || !wide.ok) return;
    const narrowHeight = narrow.value.report.observations.layout.status === "observed" ? narrow.value.report.observations.layout.value.regions[0]?.box.height : null;
    const wideHeight = wide.value.report.observations.layout.status === "observed" ? wide.value.report.observations.layout.value.regions[0]?.box.height : null;
    expect(narrowHeight).not.toBeNull();
    expect(wideHeight).not.toBeNull();
    expect(narrowHeight).not.toBe(wideHeight);
  }, 360_000);

  it("rejects measured overflow before PDF emission", async () => {
    const result = await renderFixture(normal, join(fixtureRoot, "normal/data/overflow.json"), "standard", "pdf", { observations: ["layout", "fit", "decisions", "resourceFailures", "pdf"], guarantees: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.reason).toBe("FIT_REJECTED");
      expect(result.error.report?.observations.fit).toMatchObject({ status: "observed", value: { fits: false } });
      expect(result.error.report?.output).toBeNull();
    }
  }, 240_000);

  it("repeats cold layout runs with stable geometry and adapter decisions", async () => {
    const input = join(fixtureRoot, "normal/data/equal-wrap-narrow.json");
    const first = await renderFixture(normal, input, "standard");
    const second = await renderFixture(normal, input, "standard");
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.value.report.observations.layout).toEqual(first.value.report.observations.layout);
    expect(second.value.report.observations.decisions).toEqual(first.value.report.observations.decisions);
    expect(second.value.report.output).toBeNull();
  }, 360_000);

  it("handles alternate array, boolean, nullable and inert media-object bindings", async () => {
    const result = await renderFixture(alternate, join(fixtureRoot, "alternate/data/alternate.json"), "alternate");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.observations.layout.status).toBe("observed");
    expect(result.value.report.observations.resourceFailures).toEqual({ status: "observed", value: [] });
    expect(result.value.report.observations.images.status).toBe("not-observed");
  }, 240_000);

  it("does not claim a PDF artifact without protected in-container inspection evidence", async () => {
    const result = await renderFixture(normal, join(fixtureRoot, "normal/data/normal.json"), "standard", "pdf", { observations: ["layout", "fit", "decisions", "resourceFailures", "pdf"], guarantees: [] });
    // The current proven ABI capture transports bytes but does not yet invoke
    // template-pdf-inspection.ts. Honest behavior is a failure, never a host
    // parser fallback or an uninspected PDF artifact.
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.reason).toBe("PDF_INSPECTION_FAILED");
  }, 240_000);
});
