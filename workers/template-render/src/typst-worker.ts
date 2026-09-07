import { createHash } from "node:crypto";
import { lstat, readFile, unlink, writeFile } from "node:fs/promises";
import { arch, release } from "node:os";
import { join } from "node:path";

// Bundled at build time from the artifact owner's inspector. The worker owns
// this parser execution; API code never inspects these bytes.
import { inspectTemplatePdf } from "../template-pdf-inspection.bundle.js";

type ProtectedPdfGeometry = {
  readonly pageCount: number;
  readonly pages: readonly {
    readonly index: number;
    readonly mediaBox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
    readonly cropBox: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
    readonly rotationDegrees: number;
  }[];
};

type InspectorResult =
  | { readonly ok: true; readonly value: ProtectedPdfGeometry }
  | { readonly ok: false; readonly error: { readonly reason: FailureReason; readonly message: string } };

const ENGINE_VERSION = "0.14.2";
const JS_VERSION = "0.7.0";
const BUN_VERSION = "1.3.12";
const MAX_DATA_JSON_BYTES = 1024 * 1024;
const MAX_ASSETS = 128;
const MAX_ASSET_BYTES = 8 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
const MAX_DIAGNOSTICS = 40;
const MAX_DIAGNOSTIC_TEXT = 256;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;
const PATH_COMPONENT_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;
const HASH_PATTERN = /^[a-f0-9]{64}$/;
const SUPPORTED_REQUIREMENTS = new Set(["layout", "fit", "decisions", "resourceFailures", "pdf"]);
const SUPPORTED_GUARANTEES = new Set(["hard-cpu", "hard-memory", "process-tree-cancellation", "no-network", "package-root-only"]);

type FailureReason =
  | "INVALID_PACKAGE" | "UNSUPPORTED_FORMAT" | "PATH_INVALID" | "LIMIT_EXCEEDED"
  | "INTEGRITY_MISMATCH" | "INPUT_INVALID" | "UNSUPPORTED_REQUIREMENT" | "FIT_REJECTED"
  | "NOT_APPROVED" | "INPUT_FORBIDDEN" | "ADAPTER_UNAVAILABLE" | "ASSET_FAILED"
  | "PDF_INSPECTION_FAILED" | "RENDER_FAILED" | "RENDER_TIMEOUT";
type WorkerStatus = "ok" | "failure";
type AssetKind = "data" | "image" | "font" | "source" | "preview" | "license";

type WorkerInput = {
  readonly jobId: string;
  readonly variantId: string;
  readonly mode: "layout" | "pdf";
  readonly page: { readonly widthIn: number; readonly heightIn: number; readonly insetPt: number };
  readonly dataJson: string;
  readonly requirements: { readonly observations: readonly string[]; readonly guarantees: readonly string[] };
};
type Asset = {
  readonly id: string;
  readonly path: string;
  readonly kind: AssetKind;
  readonly sha256: string;
  readonly byteLength: number;
  readonly provenance: { readonly redistribution: string; readonly embedding: string };
};
type Inventory = { readonly input: WorkerInput; readonly assets: readonly Asset[]; readonly descriptor: Descriptor };
type Descriptor = {
  readonly source: { readonly kind: string; readonly entrypointAssetId?: string; readonly engineVersion?: string };
  readonly variants: readonly Variant[];
};
type Variant = { readonly id: string; readonly pagination: string; readonly outputs: readonly string[] };
type Diagnostic = { readonly severity: string; readonly path: string; readonly message: string };
type LayoutRecord = {
  readonly jobId: string;
  readonly variantId: string;
  readonly engine: string;
  readonly availableWidthPt: number;
  readonly availableHeightPt: number;
  readonly insetPt: number;
  readonly contentWidthPt: number;
  readonly contentHeightPt: number;
};

type Observation =
  | { readonly status: "observed"; readonly value: unknown }
  | { readonly status: "not-observed" | "failed" | "not-applicable"; readonly reason: string };

type WorkerReport = {
  readonly status: WorkerStatus;
  readonly jobId: string;
  readonly engineVersion: string;
  readonly renderInputSha256: string;
  readonly observations: Record<string, Observation>;
  readonly runtime: {
    readonly wrapperSha256: string;
    readonly wasmSha256: string;
    readonly lockSha256: string;
    readonly bunVersion: string;
    readonly pythonVersion: string;
    readonly jsVersion: string;
    readonly osRelease: string;
    readonly architecture: string;
    readonly fontAssetIds: readonly string[];
    readonly mappedAssetIds: readonly string[];
    readonly fitScope: "wrapper-returned-normal-flow";
  };
  readonly failure: { readonly reason: FailureReason; readonly message: string } | null;
  readonly pdfByteLength: number;
};

type Compiler = Awaited<ReturnType<typeof import("@myriaddreamin/typst.ts/compiler")>>["createTypstCompiler"] extends (...args: never[]) => infer T ? T : never;
type WorldResult = { readonly report: WorkerReport; readonly pdf: Uint8Array | null };

const encoder = new TextEncoder();
const strictDecoder = new TextDecoder("utf-8", { fatal: true });
const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");
const emptyHash = sha256(new Uint8Array());
const safeText = (value: unknown, limit = MAX_DIAGNOSTIC_TEXT): string =>
  (typeof value === "string" ? value : "unknown")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/(?:[A-Za-z]:)?\/(?:[^\s/]+\/)+[^\s]*/g, "[private path]")
    .replace(/https?:\/\/[^\s]+/gi, "[url]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isId = (value: unknown): value is string => typeof value === "string" && ID_PATTERN.test(value);
const isHash = (value: unknown): value is string => typeof value === "string" && HASH_PATTERN.test(value);
const isSafePath = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length < 1 || value.length > 240 || value.includes("\\") || value.includes("%") || value.startsWith("/") || value.includes("\0")) return false;
  const components = value.split("/");
  return components.length <= 8 && components.every((component) => PATH_COMPONENT_PATTERN.test(component) && component !== "." && component !== "..");
};
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const finiteJson = (value: unknown): boolean => {
  const pending: Array<{ value: unknown; depth: number }> = [{ value, depth: 1 }];
  const seen = new WeakSet<object>();
  let nodes = 0;
  while (pending.length > 0) {
    const current = pending.pop();
    if (!current || ++nodes > 50_000 || current.depth > 32) return false;
    if (current.value === null || typeof current.value === "string" || typeof current.value === "boolean") continue;
    if (typeof current.value === "number") { if (!Number.isFinite(current.value)) return false; continue; }
    if (!isRecord(current.value) && !Array.isArray(current.value)) return false;
    if (seen.has(current.value)) return false;
    seen.add(current.value);
    if (Array.isArray(current.value)) {
      for (let index = current.value.length - 1; index >= 0; index -= 1) pending.push({ value: current.value[index], depth: current.depth + 1 });
    } else {
      for (const key of Object.keys(current.value)) {
        if (key === "__proto__" || key === "prototype" || key === "constructor") return false;
        pending.push({ value: current.value[key], depth: current.depth + 1 });
      }
    }
  }
  return true;
};

const notObserved = (reason: string): Observation => ({ status: "not-observed", reason });
const initialObservations = (): Record<string, Observation> => ({
  layout: notObserved("Typst wrapper layout was not observed"),
  fit: notObserved("Typst wrapper fit was not observed"),
  decisions: notObserved("Typst adapter decisions were not observed"),
  images: notObserved("Typst image placement is not observed by this runtime"),
  resourceFailures: notObserved("Typst resource diagnostics were not observed"),
  pdf: { status: "not-applicable", reason: "PDF serialization was not requested" },
  glyphFonts: notObserved("Glyph-font selection is not observed by this runtime"),
  resourceBytes: notObserved("Resource byte accounting is not observed by this runtime"),
});

const parseJson = (bytes: Uint8Array): unknown => JSON.parse(strictDecoder.decode(bytes)) as unknown;
const readRegular = async (path: string): Promise<Uint8Array> => {
  const details = await lstat(path);
  if (!details.isFile() || details.isSymbolicLink()) throw new Error("staged file is not regular");
  return new Uint8Array(await readFile(path));
};
const assetPath = (asset: Asset): string => join("/input", ...asset.path.split("/"));
const diagnosticEntries = (value: unknown): Diagnostic[] => {
  if (!isRecord(value) || !Array.isArray(value.diagnostics)) return [];
  return value.diagnostics.flatMap((item): Diagnostic[] => {
    if (!isRecord(item)) return [];
    const candidatePath = typeof item.path === "string" ? item.path : "";
    const packagePath = candidatePath.startsWith("/package/") ? candidatePath.slice("/package/".length) : "";
    const admittedPath = isSafePath(packagePath) ? `/package/${packagePath}` : "";
    return [{ severity: safeText(item.severity, 32).toLowerCase(), path: admittedPath, message: safeText(item.message) }];
  }).slice(0, MAX_DIAGNOSTICS);
};
const diagnosticClass = (diagnostics: readonly Diagnostic[]): "font" | "resource" | "warning" | "error" | null => {
  let warning = false;
  for (const diagnostic of diagnostics) {
    const text = `${diagnostic.severity} ${diagnostic.message}`.toLowerCase();
    if (diagnostic.severity === "warning") warning = true;
    if (/font|glyph/.test(text) && /missing|unknown|not found|fallback|failed|error|warning/.test(text)) return "font";
    if (/@preview|file not found|failed to load|cannot read|access denied|image|resource|network|fetch|package/.test(text)) return "resource";
    if (diagnostic.severity === "error") return "error";
  }
  return warning ? "warning" : null;
};
const diagnosticFailure = (diagnostics: readonly Diagnostic[]): { reason: FailureReason; message: string } | null => {
  const kind = diagnosticClass(diagnostics);
  if (kind === "font") return { reason: "ASSET_FAILED", message: "Typst font resolution produced a warning or error" };
  if (kind === "resource") return { reason: "ASSET_FAILED", message: "Typst resource resolution failed or was blocked" };
  if (kind === "warning") return { reason: "RENDER_FAILED", message: "Typst emitted an unsupported warning" };
  if (kind === "error") return { reason: "RENDER_FAILED", message: "Typst compilation failed" };
  return null;
};
const observationsWithDiagnostics = (observations: Record<string, Observation>, diagnostics: readonly Diagnostic[], assets: readonly Asset[] = []): Record<string, Observation> => {
  const resourceDiagnostics = diagnostics.filter((diagnostic) => {
    const text = `${diagnostic.severity} ${diagnostic.message}`.toLowerCase();
    return /font|glyph|@preview|file not found|failed to load|cannot read|access denied|image|resource|network|fetch|package/.test(text);
  }).slice(0, MAX_DIAGNOSTICS);
  if (resourceDiagnostics.length > 0) {
    // Diagnostic messages are package-controlled, including panic strings.
    // Retain only an admitted inventory path and platform-owned reason text.
    observations.resourceFailures = { status: "observed", value: resourceDiagnostics.map((diagnostic) => {
      const normalizedPath = diagnostic.path.startsWith("/package/") ? diagnostic.path.slice("/package/".length) : "";
      const admitted = assets.find((asset) => asset.path === normalizedPath);
      const text = `${diagnostic.severity} ${diagnostic.message}`.toLowerCase();
      const isFont = /font|glyph/.test(text);
      const blocked = /denied|blocked|network|fetch|preview/.test(text);
      return {
        ref: admitted?.path ?? "typst",
        kind: blocked ? "blocked" : "request-failed",
        resourceType: isFont ? "font" : "typst-resource",
        status: null,
        message: isFont ? "FONT_RESOURCE_UNAVAILABLE" : blocked ? "RESOURCE_ACCESS_BLOCKED" : "RESOURCE_UNAVAILABLE",
      };
    }) };
  }
  return observations;
};

const staticRuntime = (wrapperSha256: string, wasmSha256: string, lockSha256: string, fontAssetIds: readonly string[], mappedAssetIds: readonly string[]) => ({
  wrapperSha256: isHash(wrapperSha256) ? wrapperSha256 : emptyHash,
  wasmSha256: isHash(wasmSha256) ? wasmSha256 : emptyHash,
  lockSha256: isHash(lockSha256) ? lockSha256 : emptyHash,
  bunVersion: BUN_VERSION,
  pythonVersion: "3.12",
  jsVersion: JS_VERSION,
  osRelease: release(),
  architecture: arch(),
  fontAssetIds: [...fontAssetIds].slice(0, MAX_ASSETS),
  mappedAssetIds: [...mappedAssetIds].slice(0, MAX_ASSETS),
  fitScope: "wrapper-returned-normal-flow" as const,
});

const report = (input: Partial<WorkerInput>, runtime: ReturnType<typeof staticRuntime>, engineVersion: string, failure: { reason: FailureReason; message: string } | null, observations = initialObservations(), pdfByteLength = 0): WorkerReport => ({
  status: failure ? "failure" : "ok",
  jobId: typeof input.jobId === "string" && isId(input.jobId) ? input.jobId : "runtime-failure",
  engineVersion: safeText(engineVersion, 64) || "unknown",
  renderInputSha256: typeof input.dataJson === "string" ? sha256(encoder.encode(input.dataJson)) : emptyHash,
  observations,
  runtime,
  failure: failure ? { reason: failure.reason, message: safeText(failure.message, 512) } : null,
  pdfByteLength,
});

const fail = (input: Partial<WorkerInput>, runtime: ReturnType<typeof staticRuntime>, reason: FailureReason, message: string, engineVersion = "unknown", observations?: Record<string, Observation>): WorldResult => ({ report: report(input, runtime, engineVersion, { reason, message }, observations), pdf: null });

const validateInventory = async (value: unknown): Promise<Inventory> => {
  if (!isRecord(value) || !isRecord(value.input) || !Array.isArray(value.assets) || !isRecord(value.descriptor)) throw new Error("staged worker inventory is invalid");
  const input = value.input as Partial<WorkerInput>;
  if (!isId(input.jobId) || !isId(input.variantId) || (input.mode !== "layout" && input.mode !== "pdf") || typeof input.dataJson !== "string" || !isRecord(input.page) || !isRecord(input.requirements)) throw new Error("worker input is invalid");
  if (encoder.encode(input.dataJson).byteLength > MAX_DATA_JSON_BYTES || strictDecoder.decode(encoder.encode(input.dataJson)) !== input.dataJson) throw new Error("worker data JSON exceeds its UTF-8 bound");
  const page = input.page;
  if (!finite(page.widthIn) || !finite(page.heightIn) || !finite(page.insetPt) || page.widthIn < 1 || page.widthIn > 24 || page.heightIn < 1 || page.heightIn > 24 || page.insetPt <= 0 || page.insetPt >= page.widthIn * 72 / 2 || page.insetPt >= page.heightIn * 72 / 2) throw new Error("worker page request is invalid");
  if (!Array.isArray(input.requirements.observations) || !Array.isArray(input.requirements.guarantees) || input.requirements.observations.length > 8 || input.requirements.guarantees.length > 8) throw new Error("worker requirements are invalid");
  if (input.requirements.observations.some((item) => typeof item !== "string" || !SUPPORTED_REQUIREMENTS.has(item)) || new Set(input.requirements.observations).size !== input.requirements.observations.length) throw new Error("worker observation requirement is unavailable");
  if (input.requirements.guarantees.some((item) => typeof item !== "string" || !SUPPORTED_GUARANTEES.has(item)) || new Set(input.requirements.guarantees).size !== input.requirements.guarantees.length) throw new Error("worker guarantee requirement is unavailable");
  if (input.mode === "layout" && input.requirements.observations.includes("pdf")) throw new Error("PDF observation is unavailable in layout mode");
  if (input.requirements.observations.some((item) => item === "images" || item === "glyphFonts" || item === "resourceBytes")) throw new Error("required Typst observation is unavailable");
  if (!Array.isArray(value.assets) || value.assets.length < 1 || value.assets.length > MAX_ASSETS) throw new Error("staged asset inventory is invalid");
  const seenIds = new Set<string>();
  const seenPaths = new Set<string>();
  const assets: Asset[] = [];
  for (const candidate of value.assets) {
    if (!isRecord(candidate) || !isId(candidate.id) || !isSafePath(candidate.path) || candidate.path === "inventory.json" || !isHash(candidate.sha256) || !Number.isSafeInteger(candidate.byteLength) || candidate.byteLength <= 0 || candidate.byteLength > MAX_ASSET_BYTES || typeof candidate.kind !== "string" || !["data", "image", "font", "source", "preview", "license"].includes(candidate.kind) || !isRecord(candidate.provenance)) throw new Error("staged asset inventory is invalid");
    if (seenIds.has(candidate.id) || seenPaths.has(candidate.path)) throw new Error("staged assets are duplicated");
    seenIds.add(candidate.id); seenPaths.add(candidate.path);
    if (typeof candidate.provenance.redistribution !== "string" || typeof candidate.provenance.embedding !== "string") throw new Error("staged asset provenance is invalid");
    assets.push(candidate as unknown as Asset);
  }
  const descriptor = value.descriptor as Descriptor;
  // Descriptor/source gating is deliberately a later step, after the trusted
  // job identity has been retained for a failure frame.
  return { input: input as WorkerInput, assets, descriptor };
};

const validateDescriptor = (inventory: Inventory): { entrypoint: Asset; variant: Variant } => {
  const { descriptor, input, assets } = inventory;
  if (!isRecord(descriptor.source) || !Array.isArray(descriptor.variants) || descriptor.variants.length < 1 || descriptor.variants.length > 32) throw new Error("template descriptor is invalid");
  if (descriptor.source.kind !== "typst") throw new Error("unsupported Typst source kind");
  if (descriptor.source.engineVersion !== ENGINE_VERSION) throw new Error("Typst engine version is unsupported");
  if (!isId(descriptor.source.entrypointAssetId)) throw new Error("Typst entrypoint asset identity is invalid");
  const entrypoint = assets.find((asset) => asset.id === descriptor.source.entrypointAssetId);
  if (!entrypoint || entrypoint.kind !== "source" || !entrypoint.path.endsWith(".typ")) throw new Error("Typst entrypoint source asset is invalid");
  const variants = descriptor.variants.filter((candidate) => isRecord(candidate) && candidate.id === input.variantId) as Variant[];
  if (variants.length !== 1) throw new Error("selected Typst variant is missing or ambiguous");
  const variant = variants[0] as Variant;
  if (variant.pagination !== "single-page") throw new Error("selected Typst pagination is unsupported");
  if (!Array.isArray(variant.outputs) || !variant.outputs.includes(input.mode)) throw new Error("selected Typst output is unsupported");
  for (const candidate of descriptor.variants) {
    if (!isRecord(candidate) || !isId(candidate.id) || typeof candidate.pagination !== "string" || !Array.isArray(candidate.outputs) || candidate.outputs.some((output) => output !== "layout" && output !== "pdf")) throw new Error("template descriptor variants are invalid");
  }
  return { entrypoint, variant };
};

const validateAndReadAssets = async (assets: readonly Asset[]): Promise<{ readonly bytes: Map<string, Uint8Array>; readonly fonts: Asset[]; readonly mapped: Asset[] }> => {
  const bytes = new Map<string, Uint8Array>();
  const fonts: Asset[] = [];
  const mapped: Asset[] = [];
  for (const asset of assets) {
    const content = await readRegular(assetPath(asset));
    if (content.byteLength !== asset.byteLength || sha256(content) !== asset.sha256) throw new Error("staged asset integrity failed");
    if (asset.kind === "source" && !asset.path.endsWith(".typ")) throw new Error("source format is not supported");
    if ((asset.kind === "font" || asset.kind === "image") && (asset.provenance.redistribution !== "allowed" || asset.provenance.embedding !== "allowed")) throw new Error("font or image redistribution rights are not approved");
    bytes.set(asset.id, content);
    if (asset.kind === "font") {
      if (!/\.(ttf|otf)$/i.test(asset.path)) throw new Error("font format is not supported");
      fonts.push(asset);
    }
    if (asset.kind === "source" || asset.kind === "data" || asset.kind === "image") mapped.push(asset);
  }
  return { bytes, fonts, mapped };
};

const formatPt = (value: number): string => {
  if (!Number.isFinite(value) || value <= 0) throw new Error("page dimension is invalid");
  const fixed = value.toFixed(9).replace(/0+$/, "").replace(/\.$/, "");
  if (fixed === "-0" || fixed === "" || fixed === "0") throw new Error("page dimension is too small for a trusted literal");
  return fixed;
};
const wrapperSource = (template: string, entrypoint: string, widthPt: number, heightPt: number, insetPt: number): string => {
  if (!isSafePath(entrypoint.slice("/package/".length))) throw new Error("entrypoint path is invalid");
  return template
    .replaceAll("__SNC_ENTRYPOINT_PATH__", entrypoint)
    .replaceAll("__SNC_PAGE_WIDTH_PT__", formatPt(widthPt))
    .replaceAll("__SNC_PAGE_HEIGHT_PT__", formatPt(heightPt))
    .replaceAll("__SNC_INSET_PT__", formatPt(insetPt));
};

const queryRecord = (value: unknown): LayoutRecord | null => {
  if (!Array.isArray(value) || value.length !== 1 || !isRecord(value[0])) return null;
  const item = value[0];
  const expected = ["jobId", "variantId", "engine", "availableWidthPt", "availableHeightPt", "insetPt", "contentWidthPt", "contentHeightPt"];
  if (Object.keys(item).some((key) => !expected.includes(key)) || expected.some((key) => !(key in item))) return null;
  if (typeof item.jobId !== "string" || typeof item.variantId !== "string" || typeof item.engine !== "string") return null;
  if (![item.availableWidthPt, item.availableHeightPt, item.insetPt, item.contentWidthPt, item.contentHeightPt].every((itemValue) => finite(itemValue) && itemValue >= 0)) return null;
  return item as unknown as LayoutRecord;
};
const layoutObservations = (input: WorkerInput, metadata: LayoutRecord): Record<string, Observation> => {
  const availableWidth = metadata.availableWidthPt;
  const availableHeight = metadata.availableHeightPt;
  const fits = metadata.contentWidthPt <= availableWidth + 0.01 && metadata.contentHeightPt <= availableHeight + 0.01;
  const observations = initialObservations();
  observations.layout = { status: "observed", value: {
    unit: "pt",
    root: { x: 0, y: 0, width: availableWidth + metadata.insetPt * 2, height: availableHeight + metadata.insetPt * 2 },
    regions: [{ id: "body", box: { x: metadata.insetPt, y: metadata.insetPt, width: metadata.contentWidthPt, height: metadata.contentHeightPt }, dom: null }],
  } };
  observations.fit = { status: "observed", value: { fits, issues: fits ? [] : [{ code: "CONTENT_OVERFLOW", regionId: "body", message: "Measured content exceeds the available wrapper layout area" }] } };
  observations.decisions = { status: "observed", value: [] };
  observations.resourceFailures = { status: "observed", value: [] };
  if (input.mode === "layout") observations.pdf = { status: "not-applicable", reason: "PDF serialization was not requested" };
  return observations;
};

const trustedProbe = "#metadata(str(sys.version)) <snc-trusted-engine-version>";

const initialize = async (fontBytes: readonly Uint8Array[]): Promise<{ compiler: Compiler; wasm: Uint8Array; lock: Uint8Array }> => {
  globalThis.fetch = (async () => { throw new Error("external fetch is denied"); }) as typeof fetch;
  const [{ createTypstCompiler }, { loadFonts }] = await Promise.all([
    import("@myriaddreamin/typst.ts/compiler"),
    import("@myriaddreamin/typst.ts"),
  ]);
  const wasm = new Uint8Array(await readFile("/opt/template-render/node_modules/@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm"));
  const lock = new Uint8Array(await readFile("/opt/template-render/bun.lock"));
  const compiler = createTypstCompiler();
  await compiler.init({
    getModule: () => new Uint8Array(wasm),
    beforeBuild: [loadFonts(fontBytes.map((font) => new Uint8Array(font)), { assets: false, fetcher: globalThis.fetch })],
  });
  return { compiler: compiler as Compiler, wasm, lock };
};

const proveEngine = async (compiler: Compiler, input: WorkerInput): Promise<string> => {
  compiler.addSource("/platform/probe.typ", trustedProbe);
  const result = await compiler.runWithWorld({ mainFilePath: "/platform/probe.typ", inputs: { "data-path": "/job/data.json", "variant-id": input.variantId, "job-id": input.jobId } }, async (world) => {
    try {
      const compiled = await world.compile({ diagnostics: "full" });
      if (compiled.hasError) return null;
      const value = await world.query({ selector: "<snc-trusted-engine-version>", field: "value" });
      if (!Array.isArray(value) || value.length !== 1 || typeof value[0] !== "string") return null;
      return value[0];
    } catch { return null; }
  });
  if (result !== ENGINE_VERSION) throw new Error("trusted Typst engine version does not match the admitted version");
  // Do not call compiler.reset(): in 0.7.0 it also clears the loaded font
  // resolver. The trusted probe source remains inert because the wrapper's
  // mainFilePath is /platform/main.typ.
  return result;
};

const protectedPdfGeometryError = (geometry: ProtectedPdfGeometry, input: WorkerInput): string | null => {
  if (geometry.pageCount !== 1) return "Typst PDF page count does not match the requested single-page canvas";
  const widthPt = input.page.widthIn * 72;
  const heightPt = input.page.heightIn * 72;
  const first = geometry.pages[0];
  if (!first) return "Typst PDF did not contain an inspected page";
  if (first.rotationDegrees !== 0) return "Typst PDF page rotation does not match the requested canvas";
  for (const box of [first.mediaBox, first.cropBox]) {
    if (![box.x, box.y, box.width, box.height].every(Number.isFinite) || Math.abs(box.x) > 0.01 || Math.abs(box.y) > 0.01 || Math.abs(box.width - widthPt) > 0.01 || Math.abs(box.height - heightPt) > 0.01) {
      return "Typst PDF page geometry does not match the requested canvas";
    }
  }
  return null;
};

const runWorld = async (compiler: Compiler, input: WorkerInput, inventory: Inventory, source: string, wrapper: string, engineVersion: string, runtime: ReturnType<typeof staticRuntime>, bytes: Map<string, Uint8Array>): Promise<WorldResult> => {
  compiler.resetShadow();
  for (const asset of inventory.assets) {
    const content = bytes.get(asset.id);
    if (asset.kind === "source") {
      if (!content) return fail(input, runtime, "INVALID_PACKAGE", "Typst source asset is missing", engineVersion);
      compiler.addSource(`/package/${asset.path}`, strictDecoder.decode(content));
    } else if (asset.kind === "data" || asset.kind === "image") {
      if (!content) return fail(input, runtime, "INVALID_PACKAGE", "Typst mapped asset is missing", engineVersion);
      compiler.mapShadow(`/package/${asset.path}`, new Uint8Array(content));
    }
  }
  compiler.mapShadow("/job/data.json", encoder.encode(input.dataJson));
  compiler.addSource("/platform/main.typ", wrapper);
  const result = await compiler.runWithWorld({ mainFilePath: "/platform/main.typ", inputs: { "data-path": "/job/data.json", "variant-id": input.variantId, "job-id": input.jobId } }, async (world) => {
    try {
      const compiled = await world.compile({ diagnostics: "full" });
      const diagnostics = diagnosticEntries(compiled);
      if (compiled.hasError) {
        const failure = diagnosticFailure(diagnostics) ?? { reason: "RENDER_FAILED" as const, message: "Typst compilation failed" };
        return { report: report(input, runtime, engineVersion, failure, observationsWithDiagnostics(initialObservations(), diagnostics, inventory.assets)), pdf: null };
      }
      const rawMetadata = await world.query({ selector: "<snc-runtime-layout>", field: "value" });
      const metadata = queryRecord(rawMetadata);
      if (!metadata) return { report: report(input, runtime, engineVersion, { reason: "RENDER_FAILED", message: "Trusted Typst layout metadata was missing, duplicated, or invalid" }), pdf: null };
      const observations = layoutObservations(input, metadata);
      const expectedWidth = input.page.widthIn * 72 - input.page.insetPt * 2;
      const expectedHeight = input.page.heightIn * 72 - input.page.insetPt * 2;
      if (metadata.jobId !== input.jobId || metadata.variantId !== input.variantId || metadata.engine !== engineVersion || Math.abs(metadata.availableWidthPt - expectedWidth) > 0.01 || Math.abs(metadata.availableHeightPt - expectedHeight) > 0.01 || Math.abs(metadata.insetPt - input.page.insetPt) > 0.01) {
        return { report: report(input, runtime, engineVersion, { reason: "RENDER_FAILED", message: "Trusted Typst layout dimensions did not match the requested page" }, observations), pdf: null };
      }
      const diagnostic = diagnosticFailure(diagnostics);
      if (diagnostic) return { report: report(input, runtime, engineVersion, diagnostic, observationsWithDiagnostics(observations, diagnostics, inventory.assets)), pdf: null };
      const fit = observations.fit.status === "observed" && observations.fit.value && isRecord(observations.fit.value) && observations.fit.value.fits === true;
      if (!fit) return { report: report(input, runtime, engineVersion, { reason: "FIT_REJECTED", message: "Measured Typst content does not fit the requested page" }, observations), pdf: null };
      if (input.mode === "layout") return { report: report(input, runtime, engineVersion, null, observations), pdf: null };
      const pdfResult = await world.pdf({ diagnostics: "full" });
      const pdfDiagnostics = diagnosticEntries(pdfResult);
      const pdfDiagnostic = diagnosticFailure(pdfDiagnostics);
      if (pdfDiagnostic) return { report: report(input, runtime, engineVersion, pdfDiagnostic, observationsWithDiagnostics(observations, pdfDiagnostics, inventory.assets)), pdf: null };
      const pdf = pdfResult.result;
      if (!(pdf instanceof Uint8Array) || pdf.byteLength === 0) return { report: report(input, runtime, engineVersion, { reason: "RENDER_FAILED", message: "Typst PDF serialization did not produce bytes" }, observations), pdf: null };
      if (pdf.byteLength > MAX_OUTPUT_BYTES) return { report: report(input, runtime, engineVersion, { reason: "LIMIT_EXCEEDED", message: "Typst PDF output exceeds the configured byte limit" }, observations), pdf: null };
      // Parser-entry limits are deliberately broader than the profile's
      // one-page acceptance rule. This preserves actual multi-page geometry
      // in the report before rejection, while >100 pages fails closed without
      // inventing an observation.
      const inspected = await inspectTemplatePdf(pdf, { maxOutputBytes: MAX_OUTPUT_BYTES, maxPdfPages: 100 }) as unknown as InspectorResult;
      if (!inspected.ok) {
        return { report: report(input, runtime, engineVersion, { reason: inspected.error.reason, message: inspected.error.message }, { ...observations, pdf: { status: "failed", reason: inspected.error.message } }), pdf: null };
      }
      const protectedObservations = { ...observations, pdf: { status: "observed" as const, value: inspected.value } };
      const geometryError = protectedPdfGeometryError(inspected.value, input);
      if (geometryError !== null) {
        return { report: report(input, runtime, engineVersion, { reason: "FIT_REJECTED", message: geometryError }, protectedObservations), pdf: null };
      }
      return { report: report(input, runtime, engineVersion, null, protectedObservations, pdf.byteLength), pdf: new Uint8Array(pdf) };
    } catch {
      return { report: report(input, runtime, engineVersion, { reason: "RENDER_FAILED", message: "Typst compilation or query failed" }), pdf: null };
    }
  });
  return result;
};

const writeResult = async (result: WorldResult): Promise<void> => {
  await writeFile("/output/report.json", JSON.stringify(result.report), { mode: 0o600 });
  await unlink("/output/result.pdf").catch(() => undefined);
  if (result.pdf) await writeFile("/output/result.pdf", result.pdf, { mode: 0o600 });
};

export const validateTypstWorkerInventory = validateInventory;
export const makeTypstWrapperSource = wrapperSource;

const main = async (): Promise<number> => {
  let input: Partial<WorkerInput> = {};
  let runtime = staticRuntime(emptyHash, emptyHash, emptyHash, [], []);
  try {
    const staged = parseJson(await readRegular("/input/inventory.json"));
    if (isRecord(staged) && isRecord(staged.input)) input = staged.input as Partial<WorkerInput>;
    const inventory = await validateInventory(staged);
    input = inventory.input;
    const selected = validateDescriptor(inventory);
    const assets = await validateAndReadAssets(inventory.assets);
    const mappedIds = assets.mapped.map((asset) => asset.id);
    const fontIds = assets.fonts.map((asset) => asset.id);
    const initialized = await initialize(assets.fonts.map((asset) => assets.bytes.get(asset.id) as Uint8Array));
    runtime = staticRuntime(emptyHash, sha256(initialized.wasm), sha256(initialized.lock), fontIds, mappedIds);
    const engineVersion = await proveEngine(initialized.compiler, inventory.input);
    const data = parseJson(encoder.encode(input.dataJson));
    if (!isRecord(data) || Object.keys(data).some((key) => key !== "bindings" && key !== "variantId") || !isRecord(data.bindings) || !isId(data.variantId) || data.variantId !== input.variantId || !finiteJson(data)) {
      await writeResult(fail(input, runtime, "INPUT_INVALID", "Typst data JSON does not contain the selected binding object", engineVersion));
      return 1;
    }
    const template = strictDecoder.decode(await readRegular("/opt/template-render/src/typst-wrapper.typ"));
    const generatedWrapper = wrapperSource(template, `/package/${selected.entrypoint.path}`, input.page.widthIn * 72, input.page.heightIn * 72, input.page.insetPt);
    runtime = { ...runtime, wrapperSha256: sha256(encoder.encode(generatedWrapper)) };
    const worldResult = await runWorld(initialized.compiler, inventory.input, inventory, strictDecoder.decode((await readRegular(assetPath(selected.entrypoint)))), generatedWrapper, engineVersion, runtime, assets.bytes);
    await writeResult(worldResult);
    return worldResult.report.status === "ok" ? 0 : 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Typst worker failed";
    const reason: FailureReason = /rights/.test(message) ? "INPUT_FORBIDDEN" : /font format|source format/.test(message) ? "UNSUPPORTED_FORMAT" : /engine version|source kind|template descriptor/.test(message) ? "ADAPTER_UNAVAILABLE" : /pagination|output is unsupported|observation requirement/.test(message) ? "UNSUPPORTED_REQUIREMENT" : /variant|source asset/.test(message) ? "INVALID_PACKAGE" : /integrity|staged asset/.test(message) ? "INTEGRITY_MISMATCH" : "INPUT_INVALID";
    await writeResult(fail(input, runtime, reason, safeText(message, 512))).catch(() => undefined);
    return 1;
  }
};

if (import.meta.main) process.exitCode = await main();
