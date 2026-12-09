import { createHash } from "node:crypto";

import {
  CreatorBrandColorSchema,
  HashSchema,
  TemplateContentMappingSchema,
  TemplatePackageDescriptorSchema,
  TemplateRenderRequirementsSchema,
  err,
  isLibraryAssetKey,
  isOwnedPressKey,
  ok,
} from "@snc/shared";
import type {
  PressContent,
  TemplateRenderRequirements,
  TemplateDecision,
  TemplateExecutionProfile,
  TemplateImageObservation,
  TemplateJsonValue,
  TemplateRenderReport,
  TemplateVariantDescriptor,
  Result,
} from "@snc/shared";

import { getFrontendBaseUrl } from "../lib/route-utils.js";
import { canUseAsset, type LibraryActor } from "./library.js";
import type {
  OneSheetOrientation,
  PdfExportIdentity,
  PdfExportTheme,
  PreparedPressTemplate,
  RenderCreatorOneSheetInput,
  RenderOnePagerInput,
  RenderReleaseEpkInput,
  RenderReleaseOneSheetInput,
} from "./press-pdf.js";
import { PRESS_TEMPLATE_REGISTRY } from "./press-template-registry.js";
import type { PressProductId } from "./press-template-registry.js";
import {
  renderBrowserPdfWithReport,
  type BrowserPdfCapture,
} from "./browser-pdf.js";
import { inspectTemplatePdf } from "./template-pdf-inspection.js";
import { TemplateArtifactError } from "./template-artifact-error.js";
import { checkTemplateRequirements } from "./template-admission.js";
import { prepareTemplateContent } from "./template-content-binding.js";
import { PRESS_CONTENT_INPUT_MODEL, PRESS_RELEASE_INPUT_MODEL } from "./press-template-input-models.js";

const PROFILE: TemplateExecutionProfile = Object.freeze({
  id: "trusted-css-existing",
  guarantees: [],
  limits: {
    wallMs: 30_000,
    concurrency: 2,
    maxOutputBytes: 16 * 1024 * 1024,
    maxPdfPages: 100,
    cpuMs: null,
    cpuQuota: null,
    memoryBytes: null,
  },
});

const SUPPORTED_OBSERVATIONS = ["layout", "fit", "decisions", "images", "resourceFailures", "pdf"] as const;
const digest = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

export type PressTemplateRenderRequest = Readonly<{
  package: import("./template-admission.js").AdmittedTemplatePackage;
  inputJson: Uint8Array;
  variantId?: string;
  mode: "layout" | "pdf";
  requirements: TemplateRenderRequirements;
  parameters: {
    orientation?: OneSheetOrientation;
    theme?: PdfExportTheme;
    destinationUrl?: string;
  };
}>;

export type PressTemplateServerContext = Readonly<{
  actor: LibraryActor;
  creator: RenderCreatorOneSheetInput["creator"];
  exportIdentity: Omit<PdfExportIdentity, "theme">;
  pressPageUrl: string;
  adapterBuild: string;
}>;

type ImageReference = Readonly<{ path: string; key: string }>;

type ProductRegistration =
  | typeof PRESS_TEMPLATE_REGISTRY.bandSheet
  | typeof PRESS_TEMPLATE_REGISTRY.releaseSheet
  | typeof PRESS_TEMPLATE_REGISTRY.releaseEpk
  | typeof PRESS_TEMPLATE_REGISTRY.livePageOnePager;

type PreparedInput = RenderCreatorOneSheetInput | RenderReleaseOneSheetInput | RenderReleaseEpkInput | RenderOnePagerInput;

const failure = (
  reason: ConstructorParameters<typeof TemplateArtifactError>[0],
  message: string,
  report: TemplateRenderReport | null = null,
): Result<never, TemplateArtifactError> => err(new TemplateArtifactError(reason, message, report));

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;

const collectImageReferences = (content: PressContent): readonly ImageReference[] => {
  const references: ImageReference[] = [];
  const add = (path: string, key: string | null | undefined): void => {
    if (typeof key === "string" && key.length > 0) references.push({ path, key });
  };
  add("/banner/key", content.banner?.key);
  add("/aboutPhoto/key", content.aboutPhoto?.key);
  content.members.forEach((member, index) => add(`/members/${index}/photo/key`, member.photo?.key));
  content.highlights.forEach((highlight, index) => add(`/highlights/${index}/coverArt/key`, highlight.coverArt?.key));
  content.gallery.forEach((image, index) => add(`/gallery/${index}/key`, image.key));
  content.photos.forEach((key, index) => add(`/photos/${index}`, key));
  content.releases.forEach((release, index) => {
    add(`/releases/${index}/artKey`, release.artKey);
    release.photos.forEach((image, photoIndex) => add(`/releases/${index}/photos/${photoIndex}/key`, image.key));
  });
  return references;
};

const collectReleaseImageReferences = (release: RenderReleaseOneSheetInput["release"]): readonly ImageReference[] => {
  const references: ImageReference[] = [];
  if (release.artKey) references.push({ path: "/artKey", key: release.artKey });
  release.photos.forEach((image, index) => references.push({ path: `/photos/${index}/key`, key: image.key }));
  return references;
};

const authorizeImages = async (
  references: readonly ImageReference[],
  actor: LibraryActor,
): Promise<Result<void, TemplateArtifactError>> => {
  const byKey = new Map<string, string[]>();
  for (const reference of references) {
    const paths = byKey.get(reference.key) ?? [];
    paths.push(reference.path);
    byKey.set(reference.key, paths);
  }
  for (const [key, paths] of byKey) {
    if (key.includes("..") || key.includes("\\") || key.includes("\0")) return failure("INPUT_FORBIDDEN", `Image at ${paths.join(", ")} is not available to this creator`);
    if (isOwnedPressKey(key, actor.creatorId)) continue;
    if (!isLibraryAssetKey(key)) return failure("INPUT_FORBIDDEN", `Image at ${paths.join(", ")} is not available to this creator`);
    let allowed = false;
    try {
      allowed = await canUseAsset(actor, key);
    } catch {
      return failure("ASSET_FAILED", "Image authorization could not be checked");
    }
    if (!allowed) return failure("INPUT_FORBIDDEN", `Image at ${paths.join(", ")} is not available to this creator`);
  }
  return ok(undefined);
};

const expectedMapping = (product: PressProductId): { readonly schemaId: string; readonly bindings: readonly [{ readonly name: string; readonly pointer: ""; readonly required: true }] } =>
  product === "release-sheet" || product === "release-epk"
    ? { schemaId: "press-release", bindings: [{ name: "release", pointer: "", required: true }] }
    : { schemaId: "press-content", bindings: [{ name: "content", pointer: "", required: true }] };

const sameMapping = (left: unknown, right: { readonly schemaId: string; readonly bindings: readonly [{ readonly name: string; readonly pointer: ""; readonly required: true }] }): boolean => {
  const candidate = asRecord(left);
  const bindings = candidate?.bindings;
  if (candidate?.schemaId !== right.schemaId || !Array.isArray(bindings) || bindings.length !== 1) return false;
  const binding = asRecord(bindings[0]);
  return binding?.name === right.bindings[0].name && binding.pointer === "" && binding.required === true;
};

const profileRequirements = (
  descriptorRequirements: TemplateRenderRequirements,
  callerRequirements: TemplateRenderRequirements,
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

const validatePressPageUrl = (value: unknown, context: PressTemplateServerContext): Result<URL, TemplateArtifactError> => {
  if (typeof value !== "string") return failure("INPUT_INVALID", "Press page URL is invalid");
  let actual: URL;
  let configured: URL;
  try {
    actual = new URL(value);
    configured = new URL(getFrontendBaseUrl());
  } catch {
    return failure("INPUT_INVALID", "Press page URL is invalid");
  }
  const expectedPath = `/creators/${encodeURIComponent(context.creator.id)}/press`;
  if (actual.origin !== configured.origin || actual.username || actual.password || actual.search || actual.hash || actual.pathname !== expectedPath) {
    return failure("INPUT_FORBIDDEN", "Press page URL is not the server-composed creator press page");
  }
  return ok(actual);
};

const validateDestination = (value: string | undefined): Result<string | undefined, TemplateArtifactError> => {
  if (value === undefined) return ok(undefined);
  if (typeof value !== "string" || value.length > 2048) return failure("INPUT_INVALID", "Destination URL is invalid");
  try {
    const parsed = new URL(value);
    if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password) return failure("INPUT_INVALID", "Destination URL is invalid");
  } catch {
    return failure("INPUT_INVALID", "Destination URL is invalid");
  }
  return ok(value);
};

const registrationFor = (product: PressProductId): ProductRegistration => {
  if (product === "band-sheet") return PRESS_TEMPLATE_REGISTRY.bandSheet;
  if (product === "release-sheet") return PRESS_TEMPLATE_REGISTRY.releaseSheet;
  if (product === "release-epk") return PRESS_TEMPLATE_REGISTRY.releaseEpk;
  return PRESS_TEMPLATE_REGISTRY.livePageOnePager;
};

const productSource = (value: unknown): PressProductId | null => {
  const source = asRecord(value);
  if (!source || source.kind !== "adapter" || typeof source.adapterId !== "string") return null;
  return ["band-sheet", "release-sheet", "release-epk", "live-page-one-pager"].includes(source.adapterId)
    ? source.adapterId as PressProductId
    : null;
};

const variantMatches = (variant: TemplateVariantDescriptor, registration: ProductRegistration, mode: "layout" | "pdf"): boolean => {
  const candidate = registration.variants.find((entry) => entry.id === variant.id);
  if (!candidate || candidate.pagination !== variant.pagination || !variant.outputs.includes(mode)) return false;
  const slots = candidate.slotReferences.map((reference) => reference.slot);
  return slots.length === variant.imageSlots.length && slots.every((slot, index) => slot === variant.imageSlots[index]);
};

const mergeImages = (
  prepared: readonly TemplateImageObservation[],
  captured: BrowserPdfCapture["observations"]["images"],
): TemplateImageObservation[] => {
  if (captured.status !== "observed") return [...prepared];
  const byRef = new Map(captured.value.map((image) => [image.ref, image]));
  const merged = prepared.map((image) => {
    const observed = byRef.get(image.ref);
    return observed ? { ...image, domBox: observed.domBox, naturalPixels: observed.naturalPixels, outcome: observed.outcome } : image;
  });
  const preparedRefs = new Set(prepared.map((image) => image.ref));
  return [...merged, ...captured.value.filter((image) => !preparedRefs.has(image.ref))]
    .sort((left, right) => left.ref.localeCompare(right.ref));
};

const withReport = (
  request: PressTemplateRenderRequest,
  context: PressTemplateServerContext,
  product: PressProductId,
  prepared: PreparedPressTemplate,
  mappedInputSha256: string,
  inputSha256: string,
  capture: BrowserPdfCapture | null,
  outcome: TemplateRenderReport["outcome"],
  requirements: TemplateRenderRequirements,
): TemplateRenderReport => {
  const browserObservations = capture?.observations;
  const live = product === "live-page-one-pager";
  const layout = browserObservations?.layout ?? { status: "not-observed" as const, reason: "Browser capture did not complete" };
  const fit = live
    ? { status: "not-applicable" as const, reason: "Web-pagination does not have a single-sheet fit" }
    : browserObservations?.fit ?? { status: "not-observed" as const, reason: "Browser capture did not complete" };
  const images = browserObservations?.images ?? { status: "not-observed" as const, reason: "Browser capture did not complete; image observations are unavailable" };
  const resourceFailures = browserObservations?.resourceFailures ?? { status: "not-observed" as const, reason: "Browser capture did not complete; resource failure observations are unavailable" };
  const pdf = browserObservations?.pdf ?? { status: request.mode === "layout" ? "not-applicable" as const : "not-observed" as const, reason: request.mode === "layout" ? "PDF serialization skipped in layout mode" : "PDF was not inspected" };
  return {
    package: { id: request.package.descriptor.id, digest: request.package.digest },
    variantId: prepared.variantId,
    mode: request.mode,
    outcome,
    inputSha256,
    mappedInputSha256,
    renderInput: capture?.printDomSha256 ? { kind: "print-dom", sha256: capture.printDomSha256 } : null,
    startedAt: new Date().toISOString(),
    engine: { name: "chromium", version: capture?.browserVersion ?? null, adapterBuild: context.adapterBuild },
    profile: PROFILE,
    requirements,
    effectiveParameters: prepared.effectiveParameters,
    requestedPage: capture?.requestedPage ?? { widthIn: product === "release-epk" ? 5.5 : 8.5, heightIn: product === "release-epk" ? 8.5 : 11 },
    observations: {
      layout: layout.status === "observed" ? { status: "observed", value: layout.value } : layout,
      fit,
      decisions: { status: "observed", value: [...prepared.decisions] },
      images: images.status === "observed"
        ? prepared.images.some((image) => !images.value.some((observed) => observed.ref === image.ref))
          ? { status: "not-observed" as const, reason: "Browser capture omitted one or more prepared image observations" }
          : { status: "observed" as const, value: mergeImages(prepared.images, images) }
        : images,
      resourceFailures,
      pdf,
      glyphFonts: { status: "not-observed", reason: "CSS readiness does not observe glyph usage" },
      resourceBytes: { status: "not-observed", reason: "CSS capture does not identify downloaded resource bytes" },
    },
    output: null,
  };
};

const reportWithOutput = (report: TemplateRenderReport, bytes: Uint8Array): TemplateRenderReport => ({
  ...report,
  outcome: "completed",
  output: { sha256: digest(bytes), byteLength: bytes.byteLength },
});

const resolvedVariantId = (
  product: PressProductId,
  content: PressContent | null,
  release: RenderReleaseOneSheetInput["release"] | null,
  request: PressTemplateRenderRequest,
): string => {
  if (product === "band-sheet") return PRESS_TEMPLATE_REGISTRY.bandSheet.resolveVariant(request.parameters.orientation ?? "auto", content!).id;
  if (product === "release-epk") return PRESS_TEMPLATE_REGISTRY.releaseEpk.resolveMode(release!);
  if (product === "release-sheet") return "standard";
  return "web";
};

const preparedInput = (
  product: PressProductId,
  content: PressContent,
  release: RenderReleaseOneSheetInput["release"] | null,
  context: PressTemplateServerContext,
  request: PressTemplateRenderRequest,
  destinationUrl: string | undefined,
): PreparedInput => {
  const exportIdentity = { ...context.exportIdentity, theme: request.parameters.theme ?? "light" };
  if (product === "band-sheet") {
    return {
      creator: context.creator,
      content,
      isAdmin: context.actor.isAdmin,
      pressPageUrl: context.pressPageUrl,
      exportIdentity,
      orientation: request.parameters.orientation ?? "auto",
      ...(destinationUrl === undefined ? {} : { destinationUrl }),
    };
  }
  if (product === "release-sheet") return { release: release!, creatorId: context.creator.id, isAdmin: context.actor.isAdmin, pressPageUrl: context.pressPageUrl, exportIdentity };
  if (product === "release-epk") return {
    release: release!,
    creatorId: context.creator.id,
    isAdmin: context.actor.isAdmin,
    pressPageUrl: context.pressPageUrl,
    exportIdentity,
    ...(destinationUrl === undefined ? {} : { destinationUrl }),
  };
  return { pageUrl: context.pressPageUrl, exportIdentity };
};

const prepareFor = async (product: PressProductId, input: PreparedInput): Promise<PreparedPressTemplate> => {
  if (product === "band-sheet") return PRESS_TEMPLATE_REGISTRY.bandSheet.prepare(input as RenderCreatorOneSheetInput);
  if (product === "release-sheet") return PRESS_TEMPLATE_REGISTRY.releaseSheet.prepare(input as RenderReleaseOneSheetInput);
  if (product === "release-epk") return PRESS_TEMPLATE_REGISTRY.releaseEpk.prepare(input as RenderReleaseEpkInput);
  return PRESS_TEMPLATE_REGISTRY.livePageOnePager.prepare(input as RenderOnePagerInput);
};

/** Execute one admitted, source-bound CSS adapter render and assemble its report. */
export const renderPressTemplate = async (
  request: PressTemplateRenderRequest,
  context: PressTemplateServerContext,
): Promise<Result<{ report: TemplateRenderReport; pdf: Uint8Array | null }, TemplateArtifactError>> => {
  const rawRequest = asRecord(request);
  if (!rawRequest || !(request.inputJson instanceof Uint8Array) || (request.mode !== "layout" && request.mode !== "pdf") || !asRecord(request.parameters)) return failure("INPUT_INVALID", "Template render request is invalid");
  if (
    typeof context.adapterBuild !== "string"
    || context.adapterBuild.length > 2048
    || !context.actor
    || typeof context.actor.creatorId !== "string"
    || typeof context.actor.isAdmin !== "boolean"
    || !context.creator
    || typeof context.creator.id !== "string"
    || typeof context.creator.displayName !== "string"
    || (context.creator.handle !== null && typeof context.creator.handle !== "string")
    || !Array.isArray(context.creator.socialLinks)
    || context.creator.socialLinks.some((link) => {
      const value = asRecord(link);
      return !value || typeof value.platform !== "string" || typeof value.url !== "string";
    })
  ) return failure("INPUT_INVALID", "Template render context is invalid");
  if (context.creator.id !== context.actor.creatorId) return failure("INPUT_FORBIDDEN", "Render creator does not match the authorized actor");
  const identity = asRecord(context.exportIdentity);
  if (!identity || (identity.producingUnit !== null && typeof identity.producingUnit !== "string") || (identity.federationHandle !== null && typeof identity.federationHandle !== "string") || (identity.creatorBrandColor !== null && !CreatorBrandColorSchema.safeParse(identity.creatorBrandColor).success)) return failure("INPUT_INVALID", "Template export identity is invalid");
  const parameters = asRecord(request.parameters);
  if (!parameters || Object.keys(parameters).some((key) => !["orientation", "theme", "destinationUrl"].includes(key))) return failure("INPUT_INVALID", "Template render parameters are invalid");
  if (parameters.orientation !== undefined && !["auto", "horizontal", "vertical"].includes(parameters.orientation as string)) return failure("INPUT_INVALID", "Template orientation is invalid");
  if (parameters.theme !== undefined && !["light", "dark"].includes(parameters.theme as string)) return failure("INPUT_INVALID", "Template theme is invalid");
  const pageUrl = validatePressPageUrl(context.pressPageUrl, context);
  if (!pageUrl.ok) return pageUrl;
  if (!request.package || !HashSchema.safeParse(request.package.digest).success) return failure("INVALID_PACKAGE", "Template package handle is invalid");
  const descriptorResult = TemplatePackageDescriptorSchema.safeParse(request.package.descriptor);
  if (!descriptorResult.success) return failure("INVALID_PACKAGE", "Template package descriptor is invalid");
  const product = productSource(descriptorResult.data.source);
  if (!product) return failure("ADAPTER_UNAVAILABLE", "Template adapter is unavailable");
  const registration = registrationFor(product);
  const mapping = TemplateContentMappingSchema.safeParse(descriptorResult.data.content);
  if (!mapping.success) return failure("INVALID_PACKAGE", "Template content mapping is invalid");
  const expected = expectedMapping(product);
  if (mapping.data.schemaId !== expected.schemaId) return failure("ADAPTER_UNAVAILABLE", "Template input model is unavailable");
  if (!sameMapping(mapping.data, expected)) return failure("INVALID_PACKAGE", "Registered press adapter requires its exact content mapping");
  const requestedVariantId = request.variantId;
  const variant = requestedVariantId ? descriptorResult.data.variants.find((entry) => entry.id === requestedVariantId) : descriptorResult.data.variants[0];
  if (!variant || !variantMatches(variant, registration, request.mode)) return failure("INVALID_PACKAGE", "Template variant declaration does not match the registered adapter");
  const requirements = profileRequirements(descriptorResult.data.requirements, request.requirements);
  if (!requirements.ok) return requirements;
  const requirementCheck = checkTemplateRequirements(requirements.value, PROFILE, SUPPORTED_OBSERVATIONS, request.mode);
  if (!requirementCheck.ok) return requirementCheck;
  const destination = validateDestination(request.parameters.destinationUrl);
  if (!destination.ok) return destination;
  const contentResult = product === "release-sheet" || product === "release-epk"
    ? prepareTemplateContent(mapping.data, request.inputJson, [PRESS_RELEASE_INPUT_MODEL])
    : prepareTemplateContent(mapping.data, request.inputJson, [PRESS_CONTENT_INPUT_MODEL]);
  if (!contentResult.ok) return contentResult;
  const content = product === "release-sheet" || product === "release-epk" ? null : contentResult.value.bindings.content as PressContent;
  const release = product === "release-sheet" || product === "release-epk" ? contentResult.value.bindings.release as RenderReleaseOneSheetInput["release"] : null;
  const resolvedId = resolvedVariantId(product, content, release, request);
  const resolvedDeclaration = descriptorResult.data.variants.find((entry) => entry.id === resolvedId);
  if (!resolvedDeclaration || !variantMatches(resolvedDeclaration, registration, request.mode) || (request.variantId !== undefined && request.variantId !== resolvedId)) return failure("INVALID_PACKAGE", "Resolved template variant is not declared by the package");
  const authorization = await authorizeImages(release ? collectReleaseImageReferences(release) : collectImageReferences(content!), context.actor);
  if (!authorization.ok) return authorization;
  const input = preparedInput(product, content!, release, context, request, destination.value);
  let prepared: PreparedPressTemplate;
  try {
    prepared = await prepareFor(product, input);
  } catch (cause) {
    return failure("RENDER_FAILED", cause instanceof Error ? cause.message : "Template preparation failed");
  }
  const actualVariant = descriptorResult.data.variants.find((entry) => entry.id === prepared.variantId);
  if (!actualVariant || !variantMatches(actualVariant, registration, request.mode) || (request.variantId !== undefined && request.variantId !== prepared.variantId)) return failure("INVALID_PACKAGE", "Resolved template variant is not declared by the package");
  const captureResult = await renderBrowserPdfWithReport(prepared.options, {
    mode: request.mode,
    maxOutputBytes: PROFILE.limits.maxOutputBytes,
    maxPdfPages: PROFILE.limits.maxPdfPages,
  });
  if (!captureResult.ok) {
    const report = withReport(request, context, product, prepared, contentResult.value.mappedInputSha256, contentResult.value.inputSha256, captureResult.error.capture, "failed", requirements.value);
    return err(new TemplateArtifactError(captureResult.error.error.reason, captureResult.error.error.message, report));
  }
  const capture = captureResult.value;
  let report = withReport(request, context, product, prepared, contentResult.value.mappedInputSha256, contentResult.value.inputSha256, capture, "failed", requirements.value);
  const resources = report.observations.resourceFailures;
  if (resources.status === "observed" && resources.value.length > 0) return failure("ASSET_FAILED", "Template resources failed during browser capture", report);
  const fit = report.observations.fit;
  if (fit.status === "observed" && !fit.value.fits) return failure("FIT_REJECTED", "Template layout does not fit its requested page", report);
  if (request.mode === "layout") {
    for (const observation of requirements.value.observations) {
      const value = report.observations[observation];
      if (value.status !== "observed") return failure("UNSUPPORTED_REQUIREMENT", `Required observation ${observation} was not observed`, report);
    }
    report = { ...report, outcome: "completed" };
    return ok({ report, pdf: null });
  }
  if (!capture.pdf) return failure("RENDER_FAILED", "Browser did not return PDF output", report);
  const inspected = await inspectTemplatePdf(capture.pdf, { maxOutputBytes: PROFILE.limits.maxOutputBytes, maxPdfPages: PROFILE.limits.maxPdfPages });
  if (!inspected.ok) {
    const failedReport: TemplateRenderReport = {
      ...report,
      observations: {
        ...report.observations,
        pdf: { status: "failed", reason: inspected.error.message },
      },
    };
    return failure(inspected.error.reason, inspected.error.message, failedReport);
  }
  // Preserve the genuine PDF inspection before applying the registered
  // pagination policy, including the rejected multi-page case.
  report = { ...report, observations: { ...report.observations, pdf: { status: "observed", value: inspected.value } } };
  const pagination = registration.variants.find((entry) => entry.id === prepared.variantId)?.pagination;
  if (pagination === "single-page" && inspected.value.pageCount !== 1) return failure("FIT_REJECTED", "Single-page template emitted multiple pages", report);
  for (const observation of requirements.value.observations) {
    const value = report.observations[observation];
    if (value.status !== "observed") return failure("UNSUPPORTED_REQUIREMENT", `Required observation ${observation} was not observed`, report);
  }
  const completed = reportWithOutput(report, capture.pdf);
  return ok({ report: completed, pdf: capture.pdf });
};
