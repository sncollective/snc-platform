import { createHash, randomUUID } from "node:crypto";

import {
  HashSchema,
  IdSchema,
  TemplateContentMappingSchema,
  TemplatePackageDescriptorSchema,
  TemplatePdfGeometrySchema,
  TemplateRenderReportSchema,
  TemplateRenderRequirementsSchema,
  err,
  ok,
} from "@snc/shared";
import type {
  TemplateDecision,
  TemplateExecutionProfile,
  TemplateJsonValue,
  TemplatePdfGeometry,
  TemplateRenderReport,
  TemplateRenderRequirements,
  Result,
} from "@snc/shared";

import { checkTemplateRequirements } from "./template-admission.js";
import type { AdmittedTemplatePackage } from "./template-admission.js";
import { prepareTemplateContent } from "./template-content-binding.js";
import { TemplateArtifactError } from "./template-artifact-error.js";
import { PRESS_CONTENT_INPUT_MODEL } from "./press-template-input-models.js";
import type { TemplateRuntime, TemplateWorkerInput } from "./template-runtime.js";
import {
  TemplatePageRequestSchema,
  TemplateWorkerCaptureSchema,
} from "./template-worker-protocol.js";
import type { TemplatePageRequest, TemplateWorkerCapture, TemplateWorkerRuntime } from "./template-worker-protocol.js";

const ENGINE_NAME = "Typst";
const ENGINE_VERSION = "0.14.2";
const MAX_DATA_JSON_BYTES = 1024 * 1024;
const PDF_GEOMETRY_TOLERANCE_PT = 0.01;
const SUPPORTED_OBSERVATIONS = ["layout", "fit", "decisions", "resourceFailures", "pdf"] as const;
const REQUEST_KEYS = new Set(["package", "inputJson", "variantId", "mode", "page", "requirements"]);

type Mapping = { readonly schemaId: string; readonly bindings: readonly { readonly name: string; readonly pointer: string; readonly required: boolean }[] };

const digest = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

const failure = (
  reason: ConstructorParameters<typeof TemplateArtifactError>[0],
  message: string,
  report: TemplateRenderReport | null = null,
): Result<never, TemplateArtifactError> => err(new TemplateArtifactError(reason, message, report));

const noObservation = (reason: string): { readonly status: "not-observed"; readonly reason: string } => ({ status: "not-observed", reason });

const initialObservations = (mode: "layout" | "pdf"): TemplateRenderReport["observations"] => ({
  layout: noObservation("Typst wrapper layout was not observed"),
  fit: noObservation("Typst wrapper fit was not observed"),
  decisions: noObservation("Typst adapter decisions were not observed"),
  images: noObservation("Typst image placement is not observed by this runtime"),
  resourceFailures: noObservation("Typst resource diagnostics were not observed"),
  pdf: mode === "layout"
    ? { status: "not-applicable", reason: "PDF serialization was not requested" }
    : noObservation("Protected PDF inspection was not observed"),
  glyphFonts: noObservation("Glyph-font selection is not observed by this runtime"),
  resourceBytes: noObservation("Resource byte accounting is not observed by this runtime"),
});

const outcomeFor = (reason: ConstructorParameters<typeof TemplateArtifactError>[0]): TemplateRenderReport["outcome"] =>
  ["FIT_REJECTED", "ASSET_FAILED", "PDF_INSPECTION_FAILED", "UNSUPPORTED_REQUIREMENT"].includes(reason)
    ? "rejected"
    : "failed";

const profileRequirements = (
  descriptorRequirements: unknown,
  callerRequirements: unknown,
): Result<TemplateRenderRequirements, TemplateArtifactError> => {
  const descriptor = TemplateRenderRequirementsSchema.safeParse(descriptorRequirements);
  if (!descriptor.success) return failure("INVALID_PACKAGE", "Template package requirements are invalid");
  const caller = TemplateRenderRequirementsSchema.safeParse(callerRequirements);
  if (!caller.success) return failure("INPUT_INVALID", "Template render requirements are invalid");
  return ok({
    observations: [...new Set([...descriptor.data.observations, ...caller.data.observations])],
    guarantees: [...new Set([...descriptor.data.guarantees, ...caller.data.guarantees])],
  });
};

const packageIsAdmitted = (candidate: AdmittedTemplatePackage): boolean => {
  if (!candidate || typeof candidate !== "object") return false;
  if (!HashSchema.safeParse(candidate.digest).success) return false;
  if (
    !candidate.approval
    || candidate.approval.digest !== candidate.digest
    || typeof candidate.approval.approvedBy !== "string"
    || candidate.approval.approvedBy.length < 1
    || candidate.approval.approvedBy.length > 2048
    || typeof candidate.approval.approvedAt !== "string"
    || Number.isNaN(Date.parse(candidate.approval.approvedAt))
  ) return false;
  return Boolean(candidate.assetSnapshot && Array.isArray(candidate.assetSnapshot.assets) && typeof candidate.readAsset === "function");
};

const mappingDecision = (name: string, pointer: string, value: TemplateJsonValue): TemplateDecision => ({
  kind: "selection",
  binding: name,
  pointers: [pointer],
  reason: "Server-owned PressContent mapping selected this original input pointer",
  beforeCount: null,
  afterCount: null,
  effective: value,
});

const parameterDecision = (variantId: string, page: TemplatePageRequest): TemplateDecision => ({
  kind: "parameter",
  binding: "adapter",
  pointers: [],
  reason: "Server-owned Typst adapter execution parameters",
  beforeCount: null,
  afterCount: null,
  effective: {
    variantId,
    widthIn: page.widthIn,
    heightIn: page.heightIn,
    insetPt: page.insetPt,
    fitScope: "wrapper-returned-normal-flow",
  },
});

const executionParameters = (
  mapping: Mapping,
  variantId: string,
  page: TemplatePageRequest,
  runtime: TemplateWorkerRuntime,
): Record<string, TemplateJsonValue> => ({
  mapping: {
    schemaId: mapping.schemaId,
    bindings: mapping.bindings.map((binding) => ({ name: binding.name, pointer: binding.pointer, required: binding.required })),
  },
  variantId,
  page: { widthIn: page.widthIn, heightIn: page.heightIn, insetPt: page.insetPt },
  fitScope: runtime.fitScope,
  runtime: {
    imageId: runtime.imageId,
    wrapperSha256: runtime.wrapperSha256,
    wasmSha256: runtime.wasmSha256,
    lockSha256: runtime.lockSha256,
    bunVersion: runtime.bunVersion,
    pythonVersion: runtime.pythonVersion,
    jsVersion: runtime.jsVersion,
    osRelease: runtime.osRelease,
    architecture: runtime.architecture,
    fontAssetIds: [...runtime.fontAssetIds],
    mappedAssetIds: [...runtime.mappedAssetIds],
  },
});

const platformDecisions = (
  mapping: Mapping,
  bindings: Readonly<Record<string, TemplateJsonValue>>,
  variantId: string,
  page: TemplatePageRequest,
): TemplateDecision[] => [
  ...mapping.bindings.flatMap((binding) => {
    const value = bindings[binding.name];
    return value === undefined ? [] : [mappingDecision(binding.name, binding.pointer, value)];
  }),
  parameterDecision(variantId, page),
];

const makeReport = (
  request: TypstTemplateRenderRequest,
  profile: TemplateExecutionProfile,
  requirements: TemplateRenderRequirements,
  mapping: Mapping,
  bindings: Readonly<Record<string, TemplateJsonValue>>,
  inputSha256: string,
  mappedInputSha256: string,
  dataJsonSha256: string,
  startedAt: string,
  capture: TemplateWorkerCapture | null,
  outcome: TemplateRenderReport["outcome"],
  output: Uint8Array | null,
): TemplateRenderReport => {
  const observations = capture?.observations ?? initialObservations(request.mode);
  const report: TemplateRenderReport = {
    package: { id: request.package.descriptor.id, digest: request.package.digest },
    variantId: request.variantId,
    mode: request.mode,
    outcome,
    inputSha256,
    mappedInputSha256,
    renderInput: { kind: "engine-input", sha256: dataJsonSha256 },
    startedAt,
    engine: { name: ENGINE_NAME, version: capture?.engineVersion ?? ENGINE_VERSION, adapterBuild: "" },
    profile,
    requirements,
    effectiveParameters: capture ? executionParameters(mapping, request.variantId, request.page, capture.runtime) : {},
    requestedPage: { widthIn: request.page.widthIn, heightIn: request.page.heightIn },
    observations: {
      ...observations,
      decisions: capture?.observations.decisions.status === "observed"
        ? { status: "observed", value: platformDecisions(mapping, bindings, request.variantId, request.page) }
        : observations.decisions,
    },
    output: output === null ? null : { sha256: digest(output), byteLength: output.byteLength },
  };
  return report;
};

const compare = (left: number, right: number): boolean => Math.abs(left - right) <= PDF_GEOMETRY_TOLERANCE_PT;

const pdfGeometryError = (geometry: TemplatePdfGeometry, page: TemplatePageRequest): string | null => {
  if (geometry.pageCount !== 1) return "Typst PDF emitted more than one page for a single-page request";
  const widthPt = page.widthIn * 72;
  const heightPt = page.heightIn * 72;
  const first = geometry.pages[0];
  if (!first) return "Typst PDF did not contain its inspected first page";
  if (first.rotationDegrees !== 0) return "Typst PDF page rotation does not match the requested canvas";
  for (const box of [first.mediaBox, first.cropBox]) {
    if (!compare(box.x, 0) || !compare(box.y, 0) || !compare(box.width, widthPt) || !compare(box.height, heightPt)) {
      return "Typst PDF page geometry does not match the requested canvas";
    }
  }
  return null;
};

export type TypstTemplateRenderRequest = Readonly<{
  package: AdmittedTemplatePackage;
  inputJson: Uint8Array;
  variantId: string;
  mode: "layout" | "pdf";
  page: TemplatePageRequest;
  requirements: TemplateRenderRequirements;
}>;

export const renderTypstTemplate = async (
  request: TypstTemplateRenderRequest,
  context: { runtime: TemplateRuntime; adapterBuild: string; signal?: AbortSignal },
): Promise<Result<{ report: TemplateRenderReport; pdf: Uint8Array | null }, TemplateArtifactError>> => {
  const startedAt = new Date().toISOString();
  if (
    !request
    || typeof request !== "object"
    || Object.keys(request).some((key) => !REQUEST_KEYS.has(key))
    || !(request.inputJson instanceof Uint8Array)
    || (request.mode !== "layout" && request.mode !== "pdf")
    || !IdSchema.safeParse(request.variantId).success
  ) return failure("INPUT_INVALID", "Typst template render request is invalid");
  if (
    !context
    || !context.runtime
    || typeof context.runtime.execute !== "function"
    || typeof context.runtime.close !== "function"
    || typeof context.adapterBuild !== "string"
    || context.adapterBuild.length < 1
    || context.adapterBuild.length > 2048
  ) return failure("INPUT_INVALID", "Typst template render context is invalid");

  const page = TemplatePageRequestSchema.safeParse(request.page);
  if (!page.success) return failure("INPUT_INVALID", "Typst template page request is invalid");
  if (!packageIsAdmitted(request.package)) return failure("INVALID_PACKAGE", "Admitted Typst template package is invalid");

  const descriptor = TemplatePackageDescriptorSchema.safeParse(request.package.descriptor);
  if (!descriptor.success) return failure("INVALID_PACKAGE", "Typst template package descriptor is invalid");
  if (descriptor.data.source.kind !== "typst") return failure("ADAPTER_UNAVAILABLE", "Typst template source is unavailable");
  if (descriptor.data.source.engineVersion !== ENGINE_VERSION) return failure("ADAPTER_UNAVAILABLE", "Typst engine version is unsupported");

  const mapping = TemplateContentMappingSchema.safeParse(descriptor.data.content);
  if (!mapping.success) return failure("INVALID_PACKAGE", "Typst template content mapping is invalid");
  if (mapping.data.schemaId !== "press-content") return failure("ADAPTER_UNAVAILABLE", "Typst input model is unavailable");

  const variant = descriptor.data.variants.find((candidate) => candidate.id === request.variantId);
  if (!variant) return failure("INVALID_PACKAGE", "Typst template variant is not declared");
  if (variant.pagination !== "single-page" || !variant.outputs.includes(request.mode)) return failure("UNSUPPORTED_REQUIREMENT", "Typst template variant does not support the requested output");

  const requirements = profileRequirements(descriptor.data.requirements, request.requirements);
  if (!requirements.ok) return requirements;
  const requirementCheck = checkTemplateRequirements(requirements.value, context.runtime.profile, SUPPORTED_OBSERVATIONS, request.mode);
  if (!requirementCheck.ok) return requirementCheck;

  // This is deliberately the only content-preparation call. It performs the
  // raw bounded scan before model validation/defaulting and owns both hashes.
  const prepared = prepareTemplateContent(mapping.data, request.inputJson, [PRESS_CONTENT_INPUT_MODEL]);
  if (!prepared.ok) return prepared;
  const dataJsonBytes = new TextEncoder().encode(JSON.stringify({ bindings: prepared.value.bindings, variantId: request.variantId }));
  if (dataJsonBytes.byteLength > MAX_DATA_JSON_BYTES) return failure("LIMIT_EXCEEDED", "Typst worker data JSON exceeds its byte limit");
  const workerInput: TemplateWorkerInput = {
    jobId: randomUUID(),
    variantId: request.variantId,
    mode: request.mode,
    page: page.data,
    dataJson: new TextDecoder("utf-8", { fatal: true }).decode(dataJsonBytes),
    requirements: requirements.value,
  };
  if (context.signal?.aborted) return failure("RENDER_FAILED", "Typst template render was cancelled");

  let executed: Awaited<ReturnType<TemplateRuntime["execute"]>>;
  try {
    executed = await context.runtime.execute(workerInput, request.package, context.signal);
  } catch {
    return failure("RENDER_FAILED", "Typst template execution failed");
  }
  const renderHash = digest(dataJsonBytes);

  if (!executed.ok) {
    const captureResult = TemplateWorkerCaptureSchema.safeParse(executed.error.capture);
    if (!captureResult.success || captureResult.data.jobId !== workerInput.jobId || captureResult.data.renderInputSha256 !== renderHash) {
      return err(new TemplateArtifactError(executed.error.error.reason, executed.error.error.message));
    }
    const capture = captureResult.data;
    const partial = makeReport(request, context.runtime.profile, requirements.value, mapping.data, prepared.value.bindings, prepared.value.inputSha256, prepared.value.mappedInputSha256, renderHash, startedAt, capture, outcomeFor(executed.error.error.reason), null);
    const report = { ...partial, engine: { ...partial.engine, adapterBuild: context.adapterBuild } };
    const validated = TemplateRenderReportSchema.safeParse(report);
    if (!validated.success) return err(new TemplateArtifactError(executed.error.error.reason, executed.error.error.message));
    return err(new TemplateArtifactError(executed.error.error.reason, executed.error.error.message, validated.data));
  }

  const captureResult = TemplateWorkerCaptureSchema.safeParse(executed.value);
  if (!captureResult.success) return failure("RENDER_FAILED", "Typst worker capture failed validation");
  const capture = captureResult.data;
  if (capture.jobId !== workerInput.jobId || capture.renderInputSha256 !== renderHash) return failure("RENDER_FAILED", "Typst worker capture does not match the render input");
  if (capture.engineVersion !== ENGINE_VERSION) return failure("ADAPTER_UNAVAILABLE", "Typst worker engine identity is unsupported");
  if (capture.failure !== null) {
    const partial = makeReport(request, context.runtime.profile, requirements.value, mapping.data, prepared.value.bindings, prepared.value.inputSha256, prepared.value.mappedInputSha256, renderHash, startedAt, capture, outcomeFor(capture.failure.reason), null);
    const report = { ...partial, engine: { ...partial.engine, adapterBuild: context.adapterBuild } };
    const validated = TemplateRenderReportSchema.safeParse(report);
    if (!validated.success) return failure("RENDER_FAILED", "Typst worker failure evidence is invalid");
    return err(new TemplateArtifactError(capture.failure.reason, capture.failure.message, validated.data));
  }

  const base = makeReport(request, context.runtime.profile, requirements.value, mapping.data, prepared.value.bindings, prepared.value.inputSha256, prepared.value.mappedInputSha256, renderHash, startedAt, capture, "failed", null);
  let report: TemplateRenderReport = { ...base, engine: { ...base.engine, adapterBuild: context.adapterBuild } };

  const resources = report.observations.resourceFailures;
  if (resources.status === "observed" && resources.value.length > 0) return failure("ASSET_FAILED", "Typst resource resolution failed", { ...report, outcome: "rejected" });
  if (resources.status === "failed") return failure("ASSET_FAILED", resources.reason, { ...report, outcome: "rejected" });
  const fit = report.observations.fit;
  if (fit.status === "observed" && !fit.value.fits) return failure("FIT_REJECTED", "Typst layout does not fit the requested page", { ...report, outcome: "rejected" });
  if (fit.status !== "observed") return failure("UNSUPPORTED_REQUIREMENT", "Typst fit observation was not captured", report);
  for (const observation of ["layout", "decisions", "resourceFailures"] as const) {
    if (report.observations[observation].status !== "observed") return failure("UNSUPPORTED_REQUIREMENT", `Typst ${observation} observation was not captured`, report);
  }

  if (request.mode === "layout") {
    for (const observation of requirements.value.observations) {
      if (report.observations[observation].status !== "observed") return failure("UNSUPPORTED_REQUIREMENT", `Required Typst observation ${observation} was not captured`, report);
    }
    report = { ...report, outcome: "completed", output: null };
    const validated = TemplateRenderReportSchema.safeParse(report);
    if (!validated.success) return failure("RENDER_FAILED", "Typst render report failed validation");
    return ok({ report: validated.data, pdf: null });
  }

  const pdfObservation = report.observations.pdf;
  if (pdfObservation.status === "failed") return failure("PDF_INSPECTION_FAILED", pdfObservation.reason, { ...report, outcome: "rejected" });
  if (pdfObservation.status !== "observed") return failure("PDF_INSPECTION_FAILED", "Protected Typst PDF inspection was not observed", { ...report, outcome: "rejected" });
  const pdf = capture.pdfBytes;
  if (!(pdf instanceof Uint8Array) || pdf.byteLength === 0) return failure("RENDER_FAILED", "Typst worker did not return PDF output", report);
  if (pdf.byteLength > context.runtime.profile.limits.maxOutputBytes) return failure("LIMIT_EXCEEDED", "Typst PDF output exceeds the configured byte limit", report);
  const geometry = TemplatePdfGeometrySchema.safeParse(pdfObservation.value);
  if (!geometry.success) return failure("PDF_INSPECTION_FAILED", "Protected Typst PDF geometry is invalid", report);
  const geometryError = pdfGeometryError(geometry.data, page.data);
  if (geometryError !== null) return failure("FIT_REJECTED", geometryError, { ...report, outcome: "rejected" });
  for (const observation of requirements.value.observations) {
    if (report.observations[observation].status !== "observed") return failure("UNSUPPORTED_REQUIREMENT", `Required Typst observation ${observation} was not captured`, report);
  }
  report = { ...report, outcome: "completed", output: { sha256: digest(pdf), byteLength: pdf.byteLength } };
  const validated = TemplateRenderReportSchema.safeParse(report);
  if (!validated.success) return failure("RENDER_FAILED", "Typst render report failed validation");
  return ok({ report: validated.data, pdf: new Uint8Array(pdf) });
};
