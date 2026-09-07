import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

import { eq } from "drizzle-orm";

import {
  DEFAULT_PRESS_CONTENT,
  TemplateRenderReportSchema,
} from "@snc/shared";
import type {
  PressContent,
  ReleaseOneSheet,
  TemplatePackageDescriptor,
  TemplateRenderRequirements,
} from "@snc/shared";

import { config } from "../../src/config.js";
import { getFrontendBaseUrl } from "../../src/lib/route-utils.js";
import { db } from "../../src/db/connection.js";
import { creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { publishPressConfig, upsertPressConfig } from "../../src/services/press.js";
import {
  admitTemplateDirectory,
  type AdmittedTemplatePackage,
} from "../../src/services/template-admission.js";
import { renderPressTemplate } from "../../src/services/press-template-render.js";
import { storage } from "../../src/storage/index.js";

const encoder = new TextEncoder();
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

// This is a checked-in, licensed experiment fixture. It is served only by the
// controlled localhost HTTP head below; see scripts/experiments/press-templates.
const FONT_PATH = resolve(import.meta.dirname, "../../../../scripts/experiments/press-templates/typst/fixtures/fonts/LiberationSans-Regular.ttf");
const IMAGE_BYTES = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
));

const fullRequirements = (): TemplateRenderRequirements => ({
  observations: ["layout", "fit", "decisions", "images", "resourceFailures", "pdf"],
  guarantees: [],
});
const layoutRequirements = (): TemplateRenderRequirements => ({
  observations: ["layout", "fit", "decisions", "images", "resourceFailures"],
  guarantees: [],
});
const liveRequirements = (): TemplateRenderRequirements => ({
  observations: ["layout", "decisions", "images", "resourceFailures", "pdf"],
  guarantees: [],
});

let server: Server | null = null;
let origin = "";
let syntheticMode: "normal" | "broken-image" | "print-only-failure" | "print-only-delayed" | "print-only-signed" | "live-multipage" | "live-image" | "data-image-failure" = "normal";
let requestPaths: string[] = [];
let fontBytes = new Uint8Array();
let imageKey = "";
let syntheticCreatorId = "";
let bandPackage: AdmittedTemplatePackage;
let epkPackage: AdmittedTemplatePackage;
let livePackage: AdmittedTemplatePackage;
let packageDirectories: string[] = [];
let originalCorsOrigin = "http://localhost:3080";
let originalImgproxyUrl: string | undefined;

const syntheticCss = (): string => `
@font-face {
  font-family: "SNC Fixture Sans";
  src: url("${origin}/fonts/LiberationSans-Regular.ttf") format("truetype");
  font-display: block;
  font-weight: 100 900;
}
:root {
  --font-body: "SNC Fixture Sans";
  --font-display: "SNC Fixture Sans";
  --font-body-records: "SNC Fixture Sans";
  --font-display-records: "SNC Fixture Sans";
  --voice-records-accent: #7e4a2a;
  --voice-records-accent-hover: #653a22;
  --voice-records-accent-bg: #f1e4d8;
  --voice-records-accent-subtle: #f8f1eb;
  --voice-records-on-accent: #fff;
  --voice-records-accent2: #b56576;
  --voice-records-radius: 14px;
  --voice-records-radius-sm: 7px;
  --voice-records-radius-md: 14px;
  --voice-records-radius-lg: 21px;
  --voice-records-radius-xl: 28px;
  --color-bg: #fff;
  --color-bg-elevated: #f4f0ed;
  --color-text: #1a1a2e;
  --color-text-muted: #675f5b;
  --color-border: #d9d0ca;
  --color-media-bg: #403a37;
  --color-on-media: #fff;
  --color-overlay-strong: rgba(0, 0, 0, .65);
}
html, body { margin: 0; font-family: "SNC Fixture Sans", sans-serif; }
@page { size: letter portrait; margin: 0; }
${syntheticMode === "print-only-failure" || syntheticMode === "print-only-delayed" || syntheticMode === "print-only-signed"
    ? `@media print { [data-template-region="sheet"] { background-image: url("${origin}/${syntheticMode === "print-only-signed" ? "signed/path-secret.png?token=secret-signature" : "print-only-missing.png"}") !important; background-size: 1px 1px; } }`
    : ""}
`;

const syntheticPage = (): string => {
  const paragraphs = syntheticMode === "live-multipage"
    ? Array.from({ length: 90 }, (_, index) => `<p>Live-page pagination fixture paragraph ${index + 1}. This content is intentionally long enough to produce several actual PDF pages in Chromium.</p>`).join("")
    : syntheticMode === "live-image"
      ? `<main>Live image fixture</main><img src="${origin}/live-image.png" alt="live fixture">`
      : syntheticMode === "data-image-failure"
        ? "<main>Data image failure fixture</main><img src=\"data:image/png;base64,not-a-real-image\" alt=\"broken data fixture\">"
        : "<main>Controlled trusted CSS fixture head</main>";
  return `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${origin}/synthetic.css"></head><body>${paragraphs}</body></html>`;
};

const startSyntheticServer = async (): Promise<void> => {
  fontBytes = new Uint8Array(await readFile(FONT_PATH));
  server = createServer((request, response) => {
    const requestUrl = new URL(request.url ?? "/", origin || "http://127.0.0.1");
    requestPaths.push(requestUrl.pathname);
    if (requestUrl.pathname === "/synthetic.css") {
      response.writeHead(200, { "content-type": "text/css; charset=utf-8" });
      response.end(syntheticCss());
      return;
    }
    if (requestUrl.pathname === "/fonts/LiberationSans-Regular.ttf") {
      response.writeHead(200, { "content-type": "font/ttf", "content-length": fontBytes.byteLength });
      response.end(Buffer.from(fontBytes));
      return;
    }
    if (requestUrl.pathname === "/print-only-missing.png" || requestUrl.pathname.startsWith("/signed/")) {
      const sendMissing = (): void => {
        response.writeHead(404, { "content-type": "text/plain" });
        response.end("missing print resource");
      };
      if (syntheticMode === "print-only-delayed" || syntheticMode === "print-only-signed") setTimeout(sendMissing, 250);
      else sendMissing();
      return;
    }
    if (requestUrl.pathname === "/live-image.png") {
      response.writeHead(200, { "content-type": "image/png", "content-length": IMAGE_BYTES.byteLength });
      response.end(Buffer.from(IMAGE_BYTES));
      return;
    }
    if (requestUrl.pathname.includes("/plain/s3://")) {
      if (syntheticMode === "broken-image") {
        response.writeHead(404, { "content-type": "text/plain" });
        response.end("missing image");
        return;
      }
      response.writeHead(200, { "content-type": "image/png", "content-length": IMAGE_BYTES.byteLength });
      response.end(Buffer.from(IMAGE_BYTES));
      return;
    }
    if (requestUrl.pathname.startsWith("/creators/")) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(syntheticPage());
      return;
    }
    response.writeHead(404, { "content-type": "text/plain" });
    response.end("not found");
  });
  await new Promise<void>((resolve, reject) => {
    server?.once("error", reject);
    server?.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Synthetic HTTP server did not bind an address");
  origin = `http://127.0.0.1:${address.port}`;
  originalCorsOrigin = config.CORS_ORIGIN;
  originalImgproxyUrl = config.IMGPROXY_URL;
  config.CORS_ORIGIN = origin;
  config.IMGPROXY_URL = origin;
};

const closeSyntheticServer = async (): Promise<void> => {
  if (!server) return;
  await new Promise<void>((resolve) => server?.close(() => resolve()));
  server = null;
};

type PackageSpec = Readonly<{
  adapterId: "band-sheet" | "release-epk" | "live-page-one-pager";
  schemaId: "press-content" | "press-release";
  variantId: string;
  pagination: "single-page" | "web-pagination";
  imageSlots: readonly string[];
}>;

const createPackage = async (spec: PackageSpec): Promise<AdmittedTemplatePackage> => {
  const directory = await mkdtemp(join(tmpdir(), "snc-template-contract-"));
  packageDirectories.push(directory);
  const fixtureBytes = encoder.encode('{"fixture":true}');
  const files: Array<Readonly<{ path: string; bytes: Uint8Array; id: string; kind: "data" | "image" | "font" }>> = [
    { path: "data/input.json", bytes: fixtureBytes, id: "input", kind: "data" },
    { path: "fonts/LiberationSans-Regular.ttf", bytes: fontBytes, id: "font", kind: "font" },
    ...["banner", "about", "member", "gallery", "cover"].map((id) => ({
      path: `images/${id}.png`, bytes: IMAGE_BYTES, id, kind: "image" as const,
    })),
  ];
  const provenance = {
    origin: "integration fixture",
    revision: null,
    license: "fixture license",
    redistribution: "allowed" as const,
    embedding: "allowed" as const,
  };
  const assets = files.map((file) => ({
    id: file.id,
    path: file.path,
    kind: file.kind,
    sha256: sha256(file.bytes),
    byteLength: file.bytes.byteLength,
    provenance,
  }));
  const bindingName = spec.schemaId === "press-content" ? "content" : "release";
  const descriptor: TemplatePackageDescriptor = {
    id: `${spec.adapterId}-integration-package`,
    title: "Integrated contract fixture",
    source: { kind: "adapter", adapterId: spec.adapterId, revision: "integration" },
    content: { schemaId: spec.schemaId, bindings: [{ name: bindingName, pointer: "", required: true }] },
    assets,
    variants: [{ id: spec.variantId, pagination: spec.pagination, imageSlots: [...spec.imageSlots], outputs: ["layout", "pdf"] }],
    requirements: { observations: [], guarantees: [] },
    fixtures: [
      { id: `${spec.variantId}-normal`, kind: "normal", variantId: spec.variantId, inputAssetId: "input", previewAssetIds: [], guidance: "normal fit fixture" },
      { id: `${spec.variantId}-equal-a`, kind: "equal-wrap", variantId: spec.variantId, inputAssetId: "input", previewAssetIds: [], guidance: "equal character narrow fixture" },
      { id: `${spec.variantId}-equal-b`, kind: "equal-wrap", variantId: spec.variantId, inputAssetId: "input", previewAssetIds: [], guidance: "equal character wide fixture" },
      { id: `${spec.variantId}-overflow`, kind: "overflow", variantId: spec.variantId, inputAssetId: "input", previewAssetIds: [], guidance: "deliberate overflow fixture" },
    ],
  };
  const directories = new Set(files.map((file) => file.path.split("/").slice(0, -1).join("/")).filter(Boolean));
  for (const relativeDirectory of directories) await mkdir(join(directory, relativeDirectory), { mode: 0o700, recursive: true });
  for (const file of files) await writeFile(join(directory, file.path), file.bytes, { mode: 0o600 });
  const manifestBytes = encoder.encode(JSON.stringify(descriptor));
  await writeFile(join(directory, "template.json"), manifestBytes, { mode: 0o600 });
  const entries = files
    .map((file) => [file.path, file.bytes.byteLength, sha256(file.bytes)] as const)
    .sort((left, right) => left[0].localeCompare(right[0]));
  const approval = {
    digest: sha256(encoder.encode(JSON.stringify([sha256(manifestBytes), entries]))),
    approvedBy: "integration-operator",
    approvedAt: "2026-09-07T00:00:00.000Z",
  };
  const admitted = await admitTemplateDirectory(directory, approval);
  if (!admitted.ok) throw new Error(`Integration package admission failed: ${admitted.error.reason}: ${admitted.error.message}`);
  return admitted.value;
};

const contextFor = (creatorId: string) => ({
  actor: { creatorId, isAdmin: false },
  creator: { id: creatorId, displayName: "Contract Fixture", handle: null, socialLinks: [] },
  exportIdentity: { producingUnit: "records", federationHandle: null, creatorBrandColor: null },
  pressPageUrl: `${origin}/creators/${encodeURIComponent(creatorId)}/press`,
  adapterBuild: "integration-contract-build",
});

const renderBand = async (
  content: PressContent,
  mode: "layout" | "pdf",
  raw = JSON.stringify(content),
  requirements = mode === "pdf" ? fullRequirements() : layoutRequirements(),
) => renderPressTemplate({
  package: bandPackage,
  inputJson: encoder.encode(raw),
  variantId: "horizontal",
  mode,
  requirements,
  parameters: { orientation: "horizontal" },
}, contextFor(syntheticCreatorId));

const expectPdfGeometry = async (
  result: Awaited<ReturnType<typeof renderBand>>,
  width: number,
  height: number,
  pageCount = 1,
): Promise<void> => {
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.value.pdf).not.toBeNull();
  expect(result.value.report.observations.pdf.status).toBe("observed");
  if (result.value.report.observations.pdf.status !== "observed") return;
  expect(result.value.report.observations.pdf.value.pageCount).toBe(pageCount);
  expect(result.value.report.observations.pdf.value.pages[0]).toMatchObject({
    index: 0,
    mediaBox: { x: 0, y: 0, width, height },
    cropBox: { x: 0, y: 0, width, height },
    rotationDegrees: 0,
  });
};

beforeAll(async () => {
  await startSyntheticServer();
  syntheticCreatorId = `contract-${randomUUID()}`;
  imageKey = `creators/${syntheticCreatorId}/press/contract-image.png`;
  const upload = await storage.upload(
    imageKey,
    new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(IMAGE_BYTES); controller.close(); } }),
    { contentType: "image/png", contentLength: IMAGE_BYTES.byteLength },
  );
  if (!upload.ok) throw new Error(`Synthetic image upload failed: ${upload.error.message}`);
  bandPackage = await createPackage({ adapterId: "band-sheet", schemaId: "press-content", variantId: "horizontal", pagination: "single-page", imageSlots: ["banner", "about", "member", "cover"] });
  epkPackage = await createPackage({ adapterId: "release-epk", schemaId: "press-release", variantId: "solo", pagination: "single-page", imageSlots: ["banner", "gallery", "cover"] });
  livePackage = await createPackage({ adapterId: "live-page-one-pager", schemaId: "press-content", variantId: "web", pagination: "web-pagination", imageSlots: [] });
});

afterAll(async () => {
  config.CORS_ORIGIN = originalCorsOrigin;
  config.IMGPROXY_URL = originalImgproxyUrl;
  if (syntheticCreatorId) await storage.delete(imageKey);
  for (const directory of packageDirectories) await rm(directory, { recursive: true, force: true });
  await closeSyntheticServer();
});

describe("integrated template artifact contract", () => {
  it("admits a private package and completes the real normal path with provenance and inspection", async () => {
    syntheticMode = "normal";
    requestPaths = [];
    const content: PressContent = {
      ...DEFAULT_PRESS_CONTENT,
      enabled: true,
      shortBio: "A compact browser-rendered contract fixture.",
      banner: { key: imageKey, alt: "Synthetic fixture image" },
    };
    const result = await renderBand(content, "pdf");
    await expectPdfGeometry(result, 612, 792);
    if (!result.ok) return;
    expect(TemplateRenderReportSchema.safeParse(result.value.report).success).toBe(true);
    expect(result.value.report.engine.name).toBe("chromium");
    expect(result.value.report.engine.version).toBeTruthy();
    expect(result.value.report.engine.adapterBuild).toBe("integration-contract-build");
    expect(result.value.report.renderInput?.kind).toBe("print-dom");
    expect(result.value.report.inputSha256).toHaveLength(64);
    expect(result.value.report.mappedInputSha256).toHaveLength(64);
    expect(result.value.report.observations.glyphFonts.status).toBe("not-observed");
    expect(result.value.report.observations.resourceBytes.status).toBe("not-observed");
    expect(requestPaths).toContain("/synthetic.css");
    expect(requestPaths).toContain("/fonts/LiberationSans-Regular.ttf");
    expect(requestPaths.some((path) => path.includes("/plain/s3://"))).toBe(true);
  });

  it("keeps raw and mapped hashes distinct while repeat runs keep geometry and decisions deterministic", async () => {
    syntheticMode = "normal";
    const content: PressContent = { ...DEFAULT_PRESS_CONTENT, enabled: true, shortBio: "Repeatable contract fixture." };
    const first = await renderBand(content, "pdf");
    const second = await renderBand(content, "pdf");
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(second.value.report.observations.layout).toEqual(first.value.report.observations.layout);
    expect(second.value.report.observations.decisions).toEqual(first.value.report.observations.decisions);
    expect(second.value.report.output).not.toBeNull();

    const pretty = await renderBand(content, "layout", `\n${JSON.stringify(content, null, 2)}\n`);
    expect(pretty.ok).toBe(true);
    if (!pretty.ok) return;
    expect(pretty.value.report.inputSha256).not.toBe(first.value.report.inputSha256);
    expect(pretty.value.report.mappedInputSha256).toBe(first.value.report.mappedInputSha256);
  });

  it("observes equal-character narrow and wide body text at different measured heights", async () => {
    syntheticMode = "normal";
    const narrowText = Array.from({ length: 55 }, () => "ii").join(" ");
    const wideText = Array.from({ length: 55 }, () => "WW").join(" ");
    expect(narrowText.length).toBe(wideText.length);
    const narrow = await renderBand({ ...DEFAULT_PRESS_CONTENT, enabled: true, shortBio: narrowText }, "layout");
    const wide = await renderBand({ ...DEFAULT_PRESS_CONTENT, enabled: true, shortBio: wideText }, "layout");
    expect(narrow.ok).toBe(true);
    expect(wide.ok).toBe(true);
    if (!narrow.ok || !wide.ok) return;
    const narrowStory = narrow.value.report.observations.layout.status === "observed"
      ? narrow.value.report.observations.layout.value.regions.find((region) => region.id === "story")
      : undefined;
    const wideStory = wide.value.report.observations.layout.status === "observed"
      ? wide.value.report.observations.layout.value.regions.find((region) => region.id === "story")
      : undefined;
    expect(narrowStory).toBeDefined();
    expect(wideStory).toBeDefined();
    expect(narrowStory?.box.height).not.toBe(wideStory?.box.height);
  });

  it("rejects deliberate overflow with FIT_REJECTED and no output", async () => {
    syntheticMode = "normal";
    const overflow = await renderBand({
      ...DEFAULT_PRESS_CONTENT,
      enabled: true,
      shortBio: "Overflow fixture. ".repeat(800),
    }, "pdf");
    expect(overflow.ok).toBe(false);
    if (overflow.ok) return;
    expect(overflow.error.reason).toBe("FIT_REJECTED");
    expect(overflow.error.report?.output).toBeNull();
    expect(overflow.error.report?.observations.fit).toMatchObject({ status: "observed", value: { fits: false } });
  });

  it("performs layout-only typesetting without serializing a PDF", async () => {
    syntheticMode = "normal";
    const result = await renderBand({
      ...DEFAULT_PRESS_CONTENT,
      enabled: true,
      shortBio: "Layout-only typesetting still measures this body region.",
    }, "layout");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.pdf).toBeNull();
    expect(result.value.report.output).toBeNull();
    expect(result.value.report.observations.layout.status).toBe("observed");
    expect(result.value.report.observations.pdf).toMatchObject({ status: "not-applicable" });
  });

  it("reports a marked fallback container as fallback rather than ready", async () => {
    syntheticMode = "normal";
    const missingKey = `creators/${syntheticCreatorId}/press/not-uploaded.png`;
    const result = await renderBand({
      ...DEFAULT_PRESS_CONTENT,
      enabled: true,
      banner: { key: missingKey, alt: "Missing fallback image" },
    }, "pdf");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.observations.images).toMatchObject({ status: "observed" });
    if (result.value.report.observations.images.status === "observed") {
      const lead = result.value.report.observations.images.value.find((image) => image.ref === "lead");
      expect(lead?.outcome).toBe("fallback");
    }
  });

  it("reports broken image resources as ASSET_FAILED with captured evidence", async () => {
    syntheticMode = "broken-image";
    requestPaths = [];
    const result = await renderBand({
      ...DEFAULT_PRESS_CONTENT,
      enabled: true,
      banner: { key: imageKey, alt: "Broken synthetic image" },
    }, "pdf");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.reason).toBe("ASSET_FAILED");
    expect(result.error.report?.output).toBeNull();
    expect(result.error.report?.observations.resourceFailures).toMatchObject({ status: "observed" });
    if (result.error.report?.observations.resourceFailures.status === "observed") {
      expect(result.error.report.observations.resourceFailures.value.some((failure) => failure.kind === "http-error" || failure.kind === "request-failed")).toBe(true);
    }
  });

  it("captures a delayed print-only resource failure after print media activation", async () => {
    syntheticMode = "print-only-delayed";
    const result = await renderBand({ ...DEFAULT_PRESS_CONTENT, enabled: true }, "pdf");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.reason).toBe("ASSET_FAILED");
    expect(result.error.report?.observations.resourceFailures).toMatchObject({ status: "observed" });
    if (result.error.report?.observations.resourceFailures.status === "observed") {
      expect(result.error.report.observations.resourceFailures.value.some((failure) => failure.status === 404)).toBe(true);
    }
  });

  it("does not expose signed HTTP paths or query credentials in resource refs", async () => {
    syntheticMode = "print-only-signed";
    const result = await renderBand({ ...DEFAULT_PRESS_CONTENT, enabled: true }, "pdf");
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.reason).toBe("ASSET_FAILED");
    if (result.error.report?.observations.resourceFailures.status === "observed") {
      expect(result.error.report.observations.resourceFailures.value.some((failure) => failure.ref === `${origin}/resource`)).toBe(true);
      expect(result.error.report.observations.resourceFailures.value.every((failure) => !failure.ref.includes("secret-signature") && !failure.ref.includes("token"))).toBe(true);
    }
  });

  it("keeps EPK inches, CSS pixels, and inspected PDF points as separate geometry observations", async () => {
    syntheticMode = "normal";
    const release: ReleaseOneSheet = {
      slug: "contract-release",
      title: "Contract Release",
      catalogNumber: "SNCR-CONTRACT",
      releaseDate: "2026-09-07",
      format: "Single",
      genre: "Integration",
      isrc: null,
      upc: null,
      duration: "3:42",
      personnel: ["Contract Artist — vocals"],
      writtenBy: "Contract Artist",
      producedBy: "Contract Artist",
      mixedMasteredBy: "Contract Artist",
      copyrightLine: "℗ 2026 S/NC Records",
      publisherLine: "© 2026 Signal to Noise Collective",
      label: "S/NC Records",
      fcc: "clean",
      artKey: null,
      story: null,
      lyricPulls: [],
      photos: [],
      preSaveUrl: null,
    };
    const result = await renderPressTemplate({
      package: epkPackage,
      inputJson: encoder.encode(JSON.stringify(release)),
      variantId: "solo",
      mode: "pdf",
      requirements: fullRequirements(),
      parameters: {},
    }, contextFor(syntheticCreatorId));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.requestedPage).toEqual({ widthIn: 5.5, heightIn: 8.5 });
    expect(result.value.report.observations.layout).toMatchObject({ status: "observed", value: { unit: "css-px", root: { width: 528, height: 816 } } });
    expect(result.value.report.observations.pdf).toMatchObject({ status: "observed", value: { pageCount: 1, pages: [{ mediaBox: { x: 0, y: 0, width: 396, height: 612 }, cropBox: { x: 0, y: 0, width: 396, height: 612 }, rotationDegrees: 0 }] } });
  });

  it("observes unmarked live-page images with stable references", async () => {
    syntheticMode = "live-image";
    const result = await renderPressTemplate({
      package: livePackage,
      inputJson: encoder.encode(JSON.stringify({ ...DEFAULT_PRESS_CONTENT, enabled: true })),
      variantId: "web",
      mode: "layout",
      requirements: { observations: ["images"], guarantees: [] },
      parameters: {},
    }, contextFor(syntheticCreatorId));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.observations.images).toMatchObject({ status: "observed" });
    if (result.value.report.observations.images.status === "observed") {
      expect(result.value.report.observations.images.value).toEqual(expect.arrayContaining([
        expect.objectContaining({ ref: "live-image:0", outcome: "ready" }),
      ]));
    }
  });

  it("fails closed for an uninstrumented data-image failure without leaking its payload", async () => {
    syntheticMode = "data-image-failure";
    const result = await renderPressTemplate({
      package: livePackage,
      inputJson: encoder.encode(JSON.stringify({ ...DEFAULT_PRESS_CONTENT, enabled: true })),
      variantId: "web",
      mode: "layout",
      requirements: { observations: ["images", "resourceFailures"], guarantees: [] },
      parameters: {},
    }, contextFor(syntheticCreatorId));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.reason).toBe("ASSET_FAILED");
    if (result.error.report?.observations.resourceFailures.status === "observed") {
      expect(result.error.report.observations.resourceFailures.value.some((failure) => failure.ref === "data:")).toBe(true);
      expect(result.error.report.observations.resourceFailures.value.every((failure) => !failure.ref.includes("not-a-real-image"))).toBe(true);
    }
  });

  it("inspects a real multi-page live-page render with web-pagination fit semantics", async () => {
    syntheticMode = "live-multipage";
    const content = { ...DEFAULT_PRESS_CONTENT, enabled: true };
    const result = await renderPressTemplate({
      package: livePackage,
      inputJson: encoder.encode(JSON.stringify(content)),
      variantId: "web",
      mode: "pdf",
      requirements: liveRequirements(),
      parameters: {},
    }, contextFor(syntheticCreatorId));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.report.observations.fit).toEqual({ status: "not-applicable", reason: "Web-pagination does not have a single-sheet fit" });
    expect(result.value.report.observations.pdf).toMatchObject({ status: "observed", value: { pageCount: expect.any(Number) } });
    if (result.value.report.observations.pdf.status === "observed") expect(result.value.report.observations.pdf.value.pageCount).toBeGreaterThan(1);
    expect(result.value.pdf).not.toBeNull();
  });

  it("retains a real-app Chromium check alongside the synthetic trusted head", async () => {
    syntheticMode = "normal";
    const creatorId = `retained-${randomUUID()}`;
    const previousCors = config.CORS_ORIGIN;
    const previousImgproxy = config.IMGPROXY_URL;
    config.CORS_ORIGIN = originalCorsOrigin;
    config.IMGPROXY_URL = originalImgproxyUrl;
    try {
      await db.insert(creatorProfiles).values({ id: creatorId, displayName: "Retained contract app fixture", socialLinks: [] });
      const content = { ...DEFAULT_PRESS_CONTENT, enabled: true, shortBio: "Real application retained-head contract fixture." };
      expect(await upsertPressConfig(creatorId, content)).toMatchObject({ ok: true });
      expect(await publishPressConfig(creatorId)).toMatchObject({ ok: true });
      const result = await renderPressTemplate({
        package: livePackage,
        inputJson: encoder.encode(JSON.stringify(content)),
        variantId: "web",
        mode: "pdf",
        requirements: liveRequirements(),
        parameters: {},
      }, {
        ...contextFor(creatorId),
        pressPageUrl: `${getFrontendBaseUrl()}/creators/${encodeURIComponent(creatorId)}/press`,
      });
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.value.report.engine.version).toBeTruthy();
      expect(result.value.report.observations.pdf).toMatchObject({
        status: "observed",
        value: {
          pageCount: 1,
          pages: [{
            mediaBox: { width: 612, height: 792 },
            cropBox: { width: 612, height: 792 },
          }],
        },
      });
    } finally {
      await db.delete(creatorProfiles).where(eq(creatorProfiles.id, creatorId));
      config.CORS_ORIGIN = previousCors;
      config.IMGPROXY_URL = previousImgproxy;
    }
  });
});
