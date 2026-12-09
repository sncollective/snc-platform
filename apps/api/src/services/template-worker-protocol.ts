import { z } from "zod";

import {
  HashSchema,
  IdSchema,
  TemplateExecutionProfileSchema,
  TemplateRenderReportSchema,
  TemplateRenderRequirementsSchema,
} from "@snc/shared";
import type { TemplateRenderReport, TemplateRenderRequirements } from "@snc/shared";

import type { TemplateArtifactError } from "./template-artifact-error.js";
import { TEMPLATE_ARTIFACT_FAILURE_REASONS } from "./template-artifact-error.js";

const MAX_HEADER_BYTES = 256 * 1024;
const MAX_DATA_JSON_BYTES = 1024 * 1024;
const MAX_CAPTURE_TEXT = 4096;

const boundedText = z.string().max(MAX_CAPTURE_TEXT);
const digest64 = z.string().regex(/^[a-f0-9]{64}$/);

/** The only immutable image identities accepted by the runtime. */
const repositoryDigestSchema = z.string().superRefine((reference, context) => {
  const at = reference.lastIndexOf("@");
  const name = at > 0 ? reference.slice(0, at) : "";
  const digest = at > 0 ? reference.slice(at + 1) : "";
  const components = name.split("/");
  const first = components[0] ?? "";
  const hostWithPort = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?:[0-9]+$/.test(first);
  const validHost = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(first);
  const validPath = components.slice(1).every((part) => /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(part));
  if (!/^sha256:[a-f0-9]{64}$/.test(digest) || !name || components.length < 1 || (!validHost && !hostWithPort) || !validPath || name.length > 255 || name.includes(":") && !hostWithPort) {
    context.addIssue({ code: "custom", message: "Repository image reference must be an explicit SHA-256 digest without a tag" });
  }
});

export const TemplateRuntimeImageReferenceSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("local-image-id"),
    imageId: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  }),
  z.strictObject({
    kind: z.literal("repository-digest"),
    reference: repositoryDigestSchema,
  }),
]);
export type TemplateRuntimeImageReference = Readonly<z.infer<typeof TemplateRuntimeImageReferenceSchema>>;

export const TemplateRuntimeConfigSchema = z.strictObject({
  imageRef: TemplateRuntimeImageReferenceSchema,
  jobRoot: z.string().min(1).max(4096).superRefine((path, context) => {
    if (!path.startsWith("/") || path.includes("\0")) context.addIssue({ code: "custom", message: "jobRoot must be an absolute private path" });
  }),
  deploymentId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/),
});
export type TemplateRuntimeConfig = Readonly<z.infer<typeof TemplateRuntimeConfigSchema>>;

export const TemplatePageRequestSchema = z.strictObject({
  widthIn: z.number().finite().gte(1).lte(24),
  heightIn: z.number().finite().gte(1).lte(24),
  insetPt: z.number().finite().positive().lt(864),
}).superRefine((page, context) => {
  if (page.insetPt >= page.widthIn * 72 / 2 || page.insetPt >= page.heightIn * 72 / 2) {
    context.addIssue({ code: "custom", path: ["insetPt"], message: "Page inset must leave a positive layout area" });
  }
});
export type TemplatePageRequest = Readonly<z.infer<typeof TemplatePageRequestSchema>>;

export const TemplateWorkerInputSchema = z.strictObject({
  jobId: IdSchema,
  variantId: IdSchema,
  mode: z.enum(["layout", "pdf"]),
  page: TemplatePageRequestSchema,
  dataJson: z.string().max(MAX_DATA_JSON_BYTES).superRefine((value, context) => {
    if (new TextEncoder().encode(value).byteLength > MAX_DATA_JSON_BYTES) context.addIssue({ code: "custom", message: "dataJson exceeds its UTF-8 byte limit" });
  }),
  requirements: TemplateRenderRequirementsSchema,
});
export type TemplateWorkerInput = Readonly<z.infer<typeof TemplateWorkerInputSchema>>;

export const TemplateWorkerRuntimeSchema = z.strictObject({
  imageId: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  wrapperSha256: digest64,
  wasmSha256: digest64,
  lockSha256: digest64,
  bunVersion: boundedText,
  pythonVersion: boundedText,
  jsVersion: boundedText,
  osRelease: boundedText,
  architecture: boundedText,
  fontAssetIds: z.array(IdSchema).max(128),
  mappedAssetIds: z.array(IdSchema).max(128),
  fitScope: z.literal("wrapper-returned-normal-flow"),
});
export type TemplateWorkerRuntime = Readonly<z.infer<typeof TemplateWorkerRuntimeSchema>>;

const observationsSchema = TemplateRenderReportSchema.shape.observations;
export const TemplateWorkerFailureSchema = z.strictObject({
  reason: z.enum(TEMPLATE_ARTIFACT_FAILURE_REASONS),
  message: boundedText,
});
export type TemplateWorkerFailure = Readonly<z.infer<typeof TemplateWorkerFailureSchema>>;

/** API-side capture. PDF bytes are deliberately transported outside JSON. */
export const TemplateWorkerCaptureSchema = z.strictObject({
  jobId: IdSchema,
  engineVersion: boundedText,
  renderInputSha256: digest64,
  observations: observationsSchema,
  runtime: TemplateWorkerRuntimeSchema,
  failure: TemplateWorkerFailureSchema.nullable(),
  pdfBytes: z.custom<Uint8Array>((value) => value instanceof Uint8Array).nullable(),
});
export type TemplateWorkerCapture = Readonly<z.infer<typeof TemplateWorkerCaptureSchema>>;

export interface TemplateRuntimeFailure {
  readonly error: TemplateArtifactError;
  readonly capture: TemplateWorkerCapture | null;
}

/** The bounded JSON portion of the one-frame supervisor protocol. */
export const TemplateWorkerFrameHeaderSchema = z.strictObject({
  status: z.enum(["ok", "failure"]),
  jobId: IdSchema,
  engineVersion: boundedText,
  renderInputSha256: digest64,
  observations: observationsSchema,
  runtime: TemplateWorkerRuntimeSchema.omit({ imageId: true }),
  failure: TemplateWorkerFailureSchema.nullable(),
  pdfByteLength: z.number().int().nonnegative().lte(16 * 1024 * 1024),
});
export type TemplateWorkerFrameHeader = Readonly<z.infer<typeof TemplateWorkerFrameHeaderSchema>>;

export const TemplateRuntimeProofCheckSchema = z.strictObject({
  id: IdSchema,
  passed: z.boolean(),
  evidence: z.string().max(MAX_CAPTURE_TEXT),
});
export type TemplateRuntimeProofCheck = Readonly<z.infer<typeof TemplateRuntimeProofCheckSchema>>;

export const TemplateRuntimeProofSchema = z.strictObject({
  imageId: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  daemonId: boundedText,
  daemonVersion: boundedText,
  kernelRelease: boundedText,
  architecture: boundedText,
  profile: TemplateExecutionProfileSchema,
  checks: z.array(TemplateRuntimeProofCheckSchema).min(1).max(128),
  checkedAt: z.iso.datetime(),
});
export type TemplateRuntimeProof = Readonly<z.infer<typeof TemplateRuntimeProofSchema>>;

export const TEMPLATE_WORKER_PROTOCOL_MAX_HEADER_BYTES = MAX_HEADER_BYTES;
export const TEMPLATE_WORKER_PROTOCOL_MAX_DATA_JSON_BYTES = MAX_DATA_JSON_BYTES;
export type { TemplateRenderReport, TemplateRenderRequirements };

/** Keep this assertion close to the protocol so accidental schema drift is obvious. */
export const parseWorkerHeader = (bytes: Uint8Array): TemplateWorkerFrameHeader | null => {
  if (bytes.byteLength > MAX_HEADER_BYTES) return null;
  try {
    const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
    const result = TemplateWorkerFrameHeaderSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
};
