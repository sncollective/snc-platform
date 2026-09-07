import { AppError } from "@snc/shared";
import type { TemplateRenderReport } from "@snc/shared";

export const TEMPLATE_ARTIFACT_FAILURE_REASONS = [
  "INVALID_PACKAGE",
  "UNSUPPORTED_FORMAT",
  "PATH_INVALID",
  "LIMIT_EXCEEDED",
  "INTEGRITY_MISMATCH",
  "INPUT_INVALID",
  "UNSUPPORTED_REQUIREMENT",
  "FIT_REJECTED",
  "NOT_APPROVED",
  "INPUT_FORBIDDEN",
  "ADAPTER_UNAVAILABLE",
  "ASSET_FAILED",
  "PDF_INSPECTION_FAILED",
  "RENDER_FAILED",
  "RENDER_TIMEOUT",
] as const;
export type TemplateArtifactFailureReason = (typeof TEMPLATE_ARTIFACT_FAILURE_REASONS)[number];

const TEMPLATE_ARTIFACT_STATUS: Record<TemplateArtifactFailureReason, number> = {
  INVALID_PACKAGE: 400,
  UNSUPPORTED_FORMAT: 400,
  PATH_INVALID: 400,
  LIMIT_EXCEEDED: 400,
  INTEGRITY_MISMATCH: 400,
  INPUT_INVALID: 400,
  UNSUPPORTED_REQUIREMENT: 400,
  FIT_REJECTED: 400,
  NOT_APPROVED: 403,
  INPUT_FORBIDDEN: 403,
  ADAPTER_UNAVAILABLE: 503,
  ASSET_FAILED: 502,
  PDF_INSPECTION_FAILED: 502,
  RENDER_FAILED: 502,
  RENDER_TIMEOUT: 504,
};

const sanitizeMessage = (message: string): string =>
  message
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/(?:[A-Za-z]:)?\/(?:[^\s/]+\/)+[^\s]*/g, "[private path]")
    .slice(0, 512);

/** Predictable, report-aware failure at the template artifact boundary. */
export class TemplateArtifactError extends AppError {
  readonly reason: TemplateArtifactFailureReason;
  readonly report: TemplateRenderReport | null;

  constructor(
    reason: TemplateArtifactFailureReason,
    message: string,
    report: TemplateRenderReport | null = null,
  ) {
    super(`TEMPLATE_${reason}`, sanitizeMessage(message), TEMPLATE_ARTIFACT_STATUS[reason]);
    this.reason = reason;
    this.report = report;
  }
}

export const templateArtifactStatus = (reason: TemplateArtifactFailureReason): number =>
  TEMPLATE_ARTIFACT_STATUS[reason];
