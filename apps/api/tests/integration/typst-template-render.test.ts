import { createHash } from "node:crypto";
import { chmod, cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { execFileSync as runSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PDFDocument, degrees } from "pdf-lib";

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

type ProtectedInspectionResult =
  | { readonly ok: true; readonly value: { readonly pageCount: number; readonly pages: readonly unknown[] } }
  | { readonly ok: false; readonly error: { readonly reason: string; readonly message: string } };

const runProtectedInspectionProbe = async (bytes: Uint8Array): Promise<ProtectedInspectionResult> => {
  const root = await mkdtemp(join(tmpdir(), "snc-pdf-inspection-probe-"));
  try {
    await writeFile(join(root, "fixture.pdf"), bytes, { mode: 0o444 });
    await chmod(root, 0o555);
    const image = imageId();
    const result = spawnSync("docker", [
      "run", "--rm", "--pull=never", "--user", "65532:65532", "--security-opt", "no-new-privileges:true", "--cap-drop", "ALL",
      "--read-only", "--network", "none", "--pids-limit", "64", "--memory", "536870912", "--memory-swap", "536870912", "--cpu-period", "100000", "--cpu-quota", "100000", "--log-driver", "none",
      "--env", "PATH=/usr/local/bin:/usr/bin:/bin", "--env", "LANG=C.UTF-8", "--env", "TZ=UTC", "--env", "HOME=/tmp", "--env", "SNC_TRUSTED_PDF_PROBE=1",
      "--mount", `type=bind,src=${root},dst=/input,readonly,bind-propagation=rprivate`,
      "--tmpfs", "/tmp:rw,noexec,nosuid,nodev,size=67108864,uid=65532,gid=65532,mode=700",
      "--tmpfs", "/output:rw,noexec,nosuid,nodev,size=20971520,uid=65532,gid=65532,mode=700", image,
    ], { encoding: "utf8", timeout: 120_000 });
    const line = `${result.stdout ?? ""}`.trim().split(/\r?\n/).filter(Boolean).at(-1);
    if (!line) throw new Error(`protected PDF probe produced no receipt: ${result.stderr ?? ""}`);
    return JSON.parse(line) as ProtectedInspectionResult;
  } finally {
    await chmod(root, 0o700).catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
};

const fixturePdf = async (pages: number, mutate?: (page: Awaited<ReturnType<PDFDocument["addPage"]>>) => void): Promise<Uint8Array> => {
  const document = await PDFDocument.create();
  const first = document.addPage([page.widthIn * 72, page.heightIn * 72]);
  mutate?.(first);
  for (let index = 1; index < pages; index += 1) document.addPage([page.widthIn * 72, page.heightIn * 72]);
  return document.save();
};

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

  it("returns PDF bytes only with protected in-container inspection evidence", async () => {
    const result = await renderFixture(normal, join(fixtureRoot, "normal/data/normal.json"), "standard", "pdf", { observations: ["layout", "fit", "decisions", "resourceFailures", "pdf"], guarantees: [] });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.pdf).toBeInstanceOf(Uint8Array);
    expect(result.value.pdf?.byteLength).toBeGreaterThan(0);
    expect(result.value.report.observations.pdf).toMatchObject({ status: "observed", value: { pageCount: 1, pages: [{ rotationDegrees: 0, mediaBox: { width: page.widthIn * 72, height: page.heightIn * 72 }, cropBox: { width: page.widthIn * 72, height: page.heightIn * 72 } }] } });
    expect(result.value.report.output).not.toBeNull();
  }, 240_000);

  it("inspects adversarial PDF geometry and parser failures inside the worker boundary", async () => {
    const normalPdf = await fixturePdf(1);
    const shiftedBoxes = await fixturePdf(1, (candidate) => {
      candidate.setMediaBox(1, 2, page.widthIn * 72, page.heightIn * 72);
      candidate.setCropBox(0, 0, page.widthIn * 72 - 1, page.heightIn * 72);
    });
    const rotated = await fixturePdf(1, (candidate) => candidate.setRotation(degrees(90)));
    const multiPage = await fixturePdf(2);
    const malformed = encoder.encode("not a PDF");
    const encryptedLike = encoder.encode("%PDF-1.7\n1 0 obj << /Encrypt 2 0 R >> endobj\n%%EOF\n");
    const oversized = new Uint8Array(16 * 1024 * 1024 + 1);

    const normalResult = await runProtectedInspectionProbe(normalPdf);
    expect(normalResult.ok).toBe(true);
    const shiftedResult = await runProtectedInspectionProbe(shiftedBoxes);
    expect(shiftedResult.ok).toBe(true);
    if (shiftedResult.ok) expect(shiftedResult.value.pages[0]).toMatchObject({ mediaBox: { x: 1, y: 2 }, cropBox: { width: page.widthIn * 72 - 1 } });
    const rotatedResult = await runProtectedInspectionProbe(rotated);
    expect(rotatedResult.ok).toBe(true);
    if (rotatedResult.ok) expect(rotatedResult.value.pages[0]).toMatchObject({ rotationDegrees: 90 });
    const multiResult = await runProtectedInspectionProbe(multiPage);
    expect(multiResult).toMatchObject({ ok: true, value: { pageCount: 2 } });
    await expect(runProtectedInspectionProbe(malformed)).resolves.toMatchObject({ ok: false, error: { reason: "PDF_INSPECTION_FAILED" } });
    await expect(runProtectedInspectionProbe(encryptedLike)).resolves.toMatchObject({ ok: false, error: { reason: "PDF_INSPECTION_FAILED" } });
    await expect(runProtectedInspectionProbe(oversized)).resolves.toMatchObject({ ok: false, error: { reason: "LIMIT_EXCEEDED" } });
  }, 360_000);
});
