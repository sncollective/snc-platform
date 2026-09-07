import { z } from "zod";

const ASCII_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/;
const ASCII_PATH_COMPONENT_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9._-]*$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/;

/** Stable identifiers used by package declarations and render evidence. */
export const IdSchema = z.string().regex(ASCII_ID_PATTERN);
export type Id = z.infer<typeof IdSchema>;

/** Lowercase SHA-256 digest. */
export const HashSchema = z.string().regex(SHA256_PATTERN);
export type Hash = z.infer<typeof HashSchema>;

/** Human-readable, bounded text carried in an artifact. */
export const TextSchema = z.string().max(2048);
export type Text = z.infer<typeof TextSchema>;

/** A relative, ASCII, POSIX package path. */
export const PathSchema = z.string().min(1).max(240).superRefine((path, context) => {
  if (!/^[\x21-\x7e]+$/.test(path) || path.includes("\\") || path.includes("%")) {
    context.addIssue({ code: "custom", message: "Path must use printable ASCII without escapes" });
    return;
  }
  const components = path.split("/");
  if (components.some((component) => !component || component === "." || component === "..")) {
    context.addIssue({ code: "custom", message: "Path components must be non-empty and normalized" });
    return;
  }
  if (components.some((component) => !ASCII_PATH_COMPONENT_PATTERN.test(component))) {
    context.addIssue({ code: "custom", message: "Path component contains an unsupported character" });
  }
});
export type Path = z.infer<typeof PathSchema>;

const PositiveSchema = z.number().finite().positive();
const NonnegativeSchema = z.number().finite().nonnegative();
export { PositiveSchema, NonnegativeSchema };
export const PositiveIntegerSchema = z.number().finite().int().positive();
export const NonnegativeIntegerSchema = z.number().finite().int().nonnegative();

const isPlainJsonObject = (value: object): boolean => {
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * Validate finite JSON iteratively so hostile nesting cannot make the schema
 * recurse without a bound. Root depth is one; keys count as nodes too.
 */
const isBoundedFiniteJson = (value: unknown): value is TemplateJsonValue => {
  const pending: Array<{ value: unknown; depth: number }> = [{ value, depth: 1 }];
  const seen = new WeakSet<object>();
  let nodes = 0;

  while (pending.length > 0) {
    const current = pending.pop();
    if (!current) return false;
    nodes += 1;
    if (nodes > 50_000 || current.depth > 32) return false;

    if (current.value === null || typeof current.value === "string" || typeof current.value === "boolean") {
      continue;
    }
    if (typeof current.value === "number") {
      if (!Number.isFinite(current.value)) return false;
      continue;
    }
    if (typeof current.value !== "object") return false;
    if (seen.has(current.value)) return false;
    seen.add(current.value);

    if (Array.isArray(current.value)) {
      for (let index = current.value.length - 1; index >= 0; index -= 1) {
        pending.push({ value: current.value[index], depth: current.depth + 1 });
      }
      continue;
    }
    if (!isPlainJsonObject(current.value)) return false;
    const objectValue = current.value as Record<string, unknown>;
    const keys = Object.keys(objectValue);
    for (let index = keys.length - 1; index >= 0; index -= 1) {
      const key = keys[index];
      if (key === undefined) return false;
      nodes += 1;
      if (nodes > 50_000) return false;
      pending.push({ value: objectValue[key], depth: current.depth + 1 });
    }
  }
  return true;
};

export type TemplateJsonPrimitive = string | number | boolean | null;
export type TemplateJsonValue =
  | TemplateJsonPrimitive
  | TemplateJsonValue[]
  | { readonly [key: string]: TemplateJsonValue };

/** Bounded finite JSON data used by trusted input models and report parameters. */
export const TemplateJsonValueSchema = z.custom<TemplateJsonValue>(isBoundedFiniteJson, {
  message: "Expected bounded finite JSON data",
});
export const JsonObjectSchema = z.custom<Record<string, TemplateJsonValue>>(
  (value): value is Record<string, TemplateJsonValue> =>
    typeof value === "object" && value !== null && !Array.isArray(value) && isBoundedFiniteJson(value),
  { message: "Expected a bounded finite JSON object" },
);

const uniqueBy = <T>(values: readonly T[], key: (value: T) => string): boolean => {
  const seen = new Set<string>();
  for (const value of values) {
    const itemKey = key(value);
    if (seen.has(itemKey)) return false;
    seen.add(itemKey);
  }
  return true;
};

const strictIdArray = z.array(IdSchema);

export const TemplateAssetProvenanceSchema = z.strictObject({
  origin: TextSchema,
  revision: TextSchema.nullable(),
  license: TextSchema,
  redistribution: z.enum(["allowed", "denied", "unknown"]),
  embedding: z.enum(["allowed", "denied", "unknown"]),
});
export type TemplateAssetProvenance = z.infer<typeof TemplateAssetProvenanceSchema>;

export const TemplateAssetSchema = z.strictObject({
  id: IdSchema,
  path: PathSchema,
  kind: z.enum(["data", "image", "font", "source", "preview", "license"]),
  sha256: HashSchema,
  byteLength: PositiveIntegerSchema,
  provenance: TemplateAssetProvenanceSchema,
});
export type TemplateAsset = z.infer<typeof TemplateAssetSchema>;

export const TemplateContentBindingSchema = z.strictObject({
  name: IdSchema,
  pointer: z.string(),
  required: z.boolean(),
});
export type TemplateContentBinding = z.infer<typeof TemplateContentBindingSchema>;

export const TemplateContentMappingSchema = z.strictObject({
  schemaId: IdSchema,
  bindings: z.array(TemplateContentBindingSchema).min(1).max(32).superRefine((bindings, context) => {
    if (!uniqueBy(bindings, (binding) => binding.name)) {
      context.addIssue({ code: "custom", message: "Binding names must be unique" });
    }
  }),
});
export type TemplateContentMapping = z.infer<typeof TemplateContentMappingSchema>;

export const TemplateObservationKeySchema = z.enum([
  "layout",
  "fit",
  "decisions",
  "images",
  "resourceFailures",
  "pdf",
  "glyphFonts",
  "resourceBytes",
]);
export type TemplateObservationKey = z.infer<typeof TemplateObservationKeySchema>;

export const TemplateGuaranteeSchema = z.enum([
  "hard-cpu",
  "hard-memory",
  "process-tree-cancellation",
  "no-network",
  "package-root-only",
]);
export type TemplateGuarantee = z.infer<typeof TemplateGuaranteeSchema>;

export const TemplateRenderRequirementsSchema = z.strictObject({
  observations: z.array(TemplateObservationKeySchema).superRefine((observations, context) => {
    if (!uniqueBy(observations, (observation) => observation)) {
      context.addIssue({ code: "custom", message: "Observation requirements must be unique" });
    }
  }),
  guarantees: z.array(TemplateGuaranteeSchema).superRefine((guarantees, context) => {
    if (!uniqueBy(guarantees, (guarantee) => guarantee)) {
      context.addIssue({ code: "custom", message: "Guarantee requirements must be unique" });
    }
  }),
});
export type TemplateRenderRequirements = z.infer<typeof TemplateRenderRequirementsSchema>;

export const TemplateVariantDescriptorSchema = z.strictObject({
  id: IdSchema,
  pagination: z.enum(["single-page", "web-pagination"]),
  imageSlots: strictIdArray,
  outputs: z.array(z.enum(["layout", "pdf"])),
}).superRefine((variant, context) => {
  if (!uniqueBy(variant.imageSlots, (slot) => slot)) {
    context.addIssue({ code: "custom", path: ["imageSlots"], message: "Image slots must be unique" });
  }
  if (!uniqueBy(variant.outputs, (output) => output)) {
    context.addIssue({ code: "custom", path: ["outputs"], message: "Variant outputs must be unique" });
  }
});
export type TemplateVariantDescriptor = z.infer<typeof TemplateVariantDescriptorSchema>;

export const TemplateFixtureDeclarationSchema = z.strictObject({
  id: IdSchema,
  kind: z.enum(["normal", "equal-wrap", "overflow"]),
  variantId: IdSchema,
  inputAssetId: IdSchema,
  previewAssetIds: strictIdArray,
  guidance: TextSchema,
});
export type TemplateFixtureDeclaration = z.infer<typeof TemplateFixtureDeclarationSchema>;

const AdapterTemplateSourceSchema = z.strictObject({
  kind: z.literal("adapter"),
  adapterId: IdSchema,
  revision: TextSchema,
});
const TypstTemplateSourceSchema = z.strictObject({
  kind: z.literal("typst"),
  entrypointAssetId: IdSchema,
  revision: TextSchema,
  engineVersion: z.string().regex(/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/),
});
export const TemplateSourceSchema = z.discriminatedUnion("kind", [
  AdapterTemplateSourceSchema,
  TypstTemplateSourceSchema,
]);
export type TemplateSource = z.infer<typeof TemplateSourceSchema>;

export const TemplatePackageDescriptorSchema = z.strictObject({
  id: IdSchema,
  title: TextSchema,
  source: TemplateSourceSchema,
  content: TemplateContentMappingSchema,
  assets: z.array(TemplateAssetSchema).min(1).max(128),
  variants: z.array(TemplateVariantDescriptorSchema).min(1).max(16),
  requirements: TemplateRenderRequirementsSchema,
  fixtures: z.array(TemplateFixtureDeclarationSchema).max(64),
}).superRefine((descriptor, context) => {
  if (!uniqueBy(descriptor.assets, (asset) => asset.id)) {
    context.addIssue({ code: "custom", path: ["assets"], message: "Asset IDs must be unique" });
  }
  if (!uniqueBy(descriptor.assets, (asset) => asset.path)) {
    context.addIssue({ code: "custom", path: ["assets"], message: "Asset paths must be unique" });
  }
  if (!uniqueBy(descriptor.variants, (variant) => variant.id)) {
    context.addIssue({ code: "custom", path: ["variants"], message: "Variant IDs must be unique" });
  }
  if (!uniqueBy(descriptor.fixtures, (fixture) => fixture.id)) {
    context.addIssue({ code: "custom", path: ["fixtures"], message: "Fixture IDs must be unique" });
  }

  const assetsById = new Map(descriptor.assets.map((asset) => [asset.id, asset]));
  const variantsById = new Map(descriptor.variants.map((variant) => [variant.id, variant]));
  const source = descriptor.source;
  if (source.kind === "typst") {
    const entrypoint = assetsById.get(source.entrypointAssetId);
    if (!entrypoint || entrypoint.kind !== "source" || !entrypoint.path.endsWith(".typ")) {
      context.addIssue({ code: "custom", path: ["source", "entrypointAssetId"], message: "Typst entrypoint must reference a source asset" });
    }
  }
  for (const [variantIndex, variant] of descriptor.variants.entries()) {
    for (const [slotIndex, slot] of variant.imageSlots.entries()) {
      const asset = assetsById.get(slot);
      if (!asset || asset.kind !== "image") {
        context.addIssue({ code: "custom", path: ["variants", variantIndex, "imageSlots", slotIndex], message: "Image slots must reference image assets" });
      }
    }
    const fixtures = descriptor.fixtures.filter((fixture) => fixture.variantId === variant.id);
    if (fixtures.filter((fixture) => fixture.kind === "normal").length < 1) {
      context.addIssue({ code: "custom", path: ["fixtures"], message: `Variant ${variant.id} needs a normal fixture` });
    }
    if (fixtures.filter((fixture) => fixture.kind === "equal-wrap").length < 2) {
      context.addIssue({ code: "custom", path: ["fixtures"], message: `Variant ${variant.id} needs two equal-wrap fixtures` });
    }
    if (fixtures.filter((fixture) => fixture.kind === "overflow").length < 1) {
      context.addIssue({ code: "custom", path: ["fixtures"], message: `Variant ${variant.id} needs an overflow fixture` });
    }
  }
  for (const [fixtureIndex, fixture] of descriptor.fixtures.entries()) {
    if (!variantsById.has(fixture.variantId)) {
      context.addIssue({ code: "custom", path: ["fixtures", fixtureIndex, "variantId"], message: "Fixture variant does not exist" });
    }
    const input = assetsById.get(fixture.inputAssetId);
    if (!input || input.kind !== "data") {
      context.addIssue({ code: "custom", path: ["fixtures", fixtureIndex, "inputAssetId"], message: "Fixture input must reference a data asset" });
    }
    for (const [assetIndex, assetId] of fixture.previewAssetIds.entries()) {
      const preview = assetsById.get(assetId);
      if (!preview || preview.kind !== "preview") {
        context.addIssue({ code: "custom", path: ["fixtures", fixtureIndex, "previewAssetIds", assetIndex], message: "Fixture previews must reference preview assets" });
      }
    }
  }
});
export type TemplatePackageDescriptor = z.infer<typeof TemplatePackageDescriptorSchema>;

const CpuQuotaSchema = z.strictObject({
  quotaMicros: PositiveIntegerSchema,
  periodMicros: PositiveIntegerSchema,
});

export const TemplateExecutionProfileSchema = z.strictObject({
  id: IdSchema,
  guarantees: z.array(TemplateGuaranteeSchema).superRefine((guarantees, context) => {
    if (!uniqueBy(guarantees, (guarantee) => guarantee)) {
      context.addIssue({ code: "custom", message: "Profile guarantees must be unique" });
    }
  }),
  limits: z.strictObject({
    wallMs: PositiveIntegerSchema,
    concurrency: PositiveIntegerSchema,
    maxOutputBytes: PositiveIntegerSchema,
    maxPdfPages: PositiveIntegerSchema,
    cpuMs: PositiveIntegerSchema.nullable(),
    cpuQuota: CpuQuotaSchema.nullable(),
    memoryBytes: PositiveIntegerSchema.nullable(),
  }),
});
export type TemplateExecutionProfile = z.infer<typeof TemplateExecutionProfileSchema>;

export const TemplateDecisionSchema = z.strictObject({
  kind: z.enum(["selection", "truncation", "fallback", "parameter"]),
  binding: IdSchema,
  pointers: z.array(z.string()),
  reason: TextSchema,
  beforeCount: NonnegativeIntegerSchema.nullable(),
  afterCount: NonnegativeIntegerSchema.nullable(),
  effective: TemplateJsonValueSchema,
});
export type TemplateDecision = z.infer<typeof TemplateDecisionSchema>;

export const TemplateRectSchema = z.strictObject({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().nonnegative(),
  height: z.number().finite().nonnegative(),
});
export type TemplateRect = z.infer<typeof TemplateRectSchema>;

const DomMetricsSchema = z.strictObject({
  clientWidth: z.number().finite().nonnegative(),
  clientHeight: z.number().finite().nonnegative(),
  scrollWidth: z.number().finite().nonnegative(),
  scrollHeight: z.number().finite().nonnegative(),
});

export const TemplateLayoutGeometrySchema = z.strictObject({
  unit: z.enum(["css-px", "pt"]),
  root: TemplateRectSchema,
  regions: z.array(z.strictObject({
    id: IdSchema,
    box: TemplateRectSchema,
    dom: DomMetricsSchema.nullable(),
  })).superRefine((regions, context) => {
    if (!uniqueBy(regions, (region) => region.id)) {
      context.addIssue({ code: "custom", message: "Layout region IDs must be unique" });
    }
  }),
});
export type TemplateLayoutGeometry = z.infer<typeof TemplateLayoutGeometrySchema>;

export const TemplateFitSchema = z.strictObject({
  fits: z.boolean(),
  issues: z.array(z.strictObject({
    code: IdSchema,
    regionId: IdSchema.nullable(),
    message: TextSchema,
  })),
});
export type TemplateFit = z.infer<typeof TemplateFitSchema>;

export const TemplateImageObservationSchema = z.strictObject({
  ref: TextSchema,
  inputPointer: z.string().nullable(),
  assetId: IdSchema.nullable(),
  outcome: z.enum(["ready", "failed", "fallback", "omitted"]),
  reason: TextSchema.nullable(),
  targetPixels: z.strictObject({ width: PositiveIntegerSchema, height: PositiveIntegerSchema }).nullable(),
  naturalPixels: z.strictObject({ width: NonnegativeIntegerSchema, height: NonnegativeIntegerSchema }).nullable(),
  domBox: TemplateRectSchema.nullable(),
});
export type TemplateImageObservation = z.infer<typeof TemplateImageObservationSchema>;

export const TemplateResourceFailureSchema = z.strictObject({
  ref: TextSchema,
  kind: z.enum(["blocked", "request-failed", "http-error", "readiness-timeout"]),
  resourceType: IdSchema,
  status: z.number().int().nullable(),
  message: TextSchema,
});
export type TemplateResourceFailure = z.infer<typeof TemplateResourceFailureSchema>;

export const TemplatePdfGeometrySchema = z.strictObject({
  pageCount: PositiveIntegerSchema,
  pages: z.array(z.strictObject({
    index: NonnegativeIntegerSchema,
    mediaBox: TemplateRectSchema,
    cropBox: TemplateRectSchema,
    rotationDegrees: z.number().finite(),
  })).superRefine((pages, context) => {
    for (const [index, page] of pages.entries()) {
      if (page.index !== index) {
        context.addIssue({ code: "custom", path: [index, "index"], message: "PDF page indexes must be contiguous from zero" });
      }
    }
  }),
}).superRefine((pdf, context) => {
  if (pdf.pages.length !== pdf.pageCount) {
    context.addIssue({ code: "custom", path: ["pages"], message: "PDF page count must match pages" });
  }
});
export type TemplatePdfGeometry = z.infer<typeof TemplatePdfGeometrySchema>;

const observation = <T extends z.ZodType>(value: T) => z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("observed"), value }),
  z.strictObject({ status: z.literal("not-observed"), reason: TextSchema }),
  z.strictObject({ status: z.literal("failed"), reason: TextSchema }),
  z.strictObject({ status: z.literal("not-applicable"), reason: TextSchema }),
]);

export const TemplateRenderReportSchema = z.strictObject({
  package: z.strictObject({ id: IdSchema, digest: HashSchema }),
  variantId: IdSchema,
  mode: z.enum(["layout", "pdf"]),
  outcome: z.enum(["completed", "rejected", "failed"]),
  inputSha256: HashSchema,
  mappedInputSha256: HashSchema,
  renderInput: z.strictObject({ kind: z.enum(["print-dom", "engine-input"]), sha256: HashSchema }).nullable(),
  startedAt: z.iso.datetime(),
  engine: z.strictObject({ name: IdSchema, version: TextSchema.nullable(), adapterBuild: TextSchema }),
  profile: TemplateExecutionProfileSchema,
  requirements: TemplateRenderRequirementsSchema,
  effectiveParameters: JsonObjectSchema,
  requestedPage: z.strictObject({ widthIn: PositiveSchema, heightIn: PositiveSchema }),
  observations: z.strictObject({
    layout: observation(TemplateLayoutGeometrySchema),
    fit: observation(TemplateFitSchema),
    decisions: observation(z.array(TemplateDecisionSchema)),
    images: observation(z.array(TemplateImageObservationSchema)),
    resourceFailures: observation(z.array(TemplateResourceFailureSchema)),
    pdf: observation(TemplatePdfGeometrySchema),
    glyphFonts: observation(z.never()),
    resourceBytes: observation(z.never()),
  }),
  output: z.strictObject({ sha256: HashSchema, byteLength: PositiveIntegerSchema }).nullable(),
});
export type TemplateRenderReport = z.infer<typeof TemplateRenderReportSchema>;
