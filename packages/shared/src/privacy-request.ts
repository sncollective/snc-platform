import { z } from "zod";

import { createPaginationQuery } from "./pagination.js";

// ── Registries ──

export const PRIVACY_REQUEST_TYPES = [
  "access",
  "export",
  "deletion",
  "correction",
  "opt_out",
] as const;
export type PrivacyRequestType = (typeof PRIVACY_REQUEST_TYPES)[number];
export const PrivacyRequestTypeSchema = z.enum(PRIVACY_REQUEST_TYPES);

export const PRIVACY_REQUEST_JURISDICTIONS = [
  "co_cpa",
  "eu_uk_gdpr",
  "ca_ccpa",
  "other",
] as const;
export type PrivacyRequestJurisdiction = (typeof PRIVACY_REQUEST_JURISDICTIONS)[number];
export const PrivacyRequestJurisdictionSchema = z.enum(PRIVACY_REQUEST_JURISDICTIONS);

export const PRIVACY_REQUEST_STATUSES = [
  "received",
  "in_progress",
  "completed",
  "denied",
  "appealed",
  "appeal_resolved",
] as const;
export type PrivacyRequestStatus = (typeof PRIVACY_REQUEST_STATUSES)[number];
export const PrivacyRequestStatusSchema = z.enum(PRIVACY_REQUEST_STATUSES);

export const PRIVACY_REQUEST_SOURCES = ["self_service", "email_admin"] as const;
export type PrivacyRequestSource = (typeof PRIVACY_REQUEST_SOURCES)[number];
export const PrivacyRequestSourceSchema = z.enum(PRIVACY_REQUEST_SOURCES);

export const PRIVACY_SUBJECT_HASH_VERSION = 1;

export const ALLOWED_PRIVACY_STATUS_TRANSITIONS = {
  received: ["in_progress", "completed", "denied"],
  in_progress: ["completed", "denied"],
  denied: ["appealed"],
  completed: ["appealed"],
  appealed: ["appeal_resolved"],
  appeal_resolved: [],
} as const satisfies Readonly<Record<PrivacyRequestStatus, readonly PrivacyRequestStatus[]>>;

// ── Date and transition helpers ──

const DAY_MS = 24 * 60 * 60 * 1_000;

/** Compute the GDPR 30-day or CPA/CCPA/default 45-day request deadline, or the 45-day appeal deadline. */
export const computePrivacyDueDate = (
  jurisdiction: PrivacyRequestJurisdiction,
  from: Date,
  kind: "request" | "appeal" = "request",
): Date => {
  const days = kind === "appeal" || jurisdiction !== "eu_uk_gdpr" ? 45 : 30;
  return new Date(from.getTime() + days * DAY_MS);
};

/** Return whether the privacy-request lifecycle permits the requested status transition. */
export const isAllowedPrivacyStatusTransition = (
  current: PrivacyRequestStatus,
  next: PrivacyRequestStatus,
): boolean =>
  (ALLOWED_PRIVACY_STATUS_TRANSITIONS[current] as readonly PrivacyRequestStatus[]).includes(next);

// ── API schemas ──

export const PrivacyRequestSchema = z.object({
  id: z.string().uuid(),
  subjectHash: z.string(),
  hashVersion: z.number().int(),
  userId: z.string().nullable(),
  requestType: PrivacyRequestTypeSchema,
  jurisdiction: PrivacyRequestJurisdictionSchema,
  source: PrivacyRequestSourceSchema,
  status: PrivacyRequestStatusSchema,
  receivedAt: z.string(),
  dueAt: z.string(),
  completedAt: z.string().nullable(),
  appealedAt: z.string().nullable(),
  appealDueAt: z.string().nullable(),
  appealResolvedAt: z.string().nullable(),
  resolutionSummary: z.string().nullable(),
  handledByUserId: z.string().nullable(),
  exportDayUtc: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PrivacyRequest = z.infer<typeof PrivacyRequestSchema>;

export const ListPrivacyRequestsQuerySchema = createPaginationQuery({
  max: 100,
  default: 20,
}).extend({
  status: PrivacyRequestStatusSchema.optional(),
  requestType: PrivacyRequestTypeSchema.optional(),
});
export type ListPrivacyRequestsQuery = z.infer<typeof ListPrivacyRequestsQuerySchema>;

export const ListPrivacyRequestsResponseSchema = z.object({
  items: z.array(PrivacyRequestSchema),
  nextCursor: z.string().nullable(),
});
export type ListPrivacyRequestsResponse = z.infer<typeof ListPrivacyRequestsResponseSchema>;

export const CreatePrivacyRequestSchema = z.object({
  subjectEmail: z.string().trim().email().max(254),
  requestType: PrivacyRequestTypeSchema,
  jurisdiction: PrivacyRequestJurisdictionSchema.default("co_cpa"),
  resolutionSummary: z.string().trim().max(500).optional(),
});
export type CreatePrivacyRequest = z.infer<typeof CreatePrivacyRequestSchema>;

export const UpdatePrivacyRequestSchema = z.object({
  status: PrivacyRequestStatusSchema,
  resolutionSummary: z.string().trim().max(500).optional(),
});
export type UpdatePrivacyRequest = z.infer<typeof UpdatePrivacyRequestSchema>;

export const PrivacyRequestResponseSchema = z.object({
  request: PrivacyRequestSchema,
});
export type PrivacyRequestResponse = z.infer<typeof PrivacyRequestResponseSchema>;

export const DeleteAccountRequestSchema = z.object({
  confirmation: z.literal("DELETE"),
  password: z.string().min(1).max(128).optional(),
});
export type DeleteAccountRequest = z.infer<typeof DeleteAccountRequestSchema>;

export const DeleteAccountResponseSchema = z.object({ deleted: z.literal(true) });
export type DeleteAccountResponse = z.infer<typeof DeleteAccountResponseSchema>;
