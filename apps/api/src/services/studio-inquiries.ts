import { randomUUID } from "node:crypto";

import { and, desc, eq, gte, sql } from "drizzle-orm";

import {
  AppError,
  err,
  NotFoundError,
  ok,
  PRIVACY_POLICY_VERSION,
} from "@snc/shared";
import type {
  CreateStudioInquiry,
  ListStudioInquiriesQuery,
  ListStudioInquiriesResponse,
  Result,
  StudioInquiryRecord,
  StudioInquiryStatus,
  UpdateStudioInquiry,
} from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import { studioInquiries } from "../db/schema/studio.schema.js";
import { isEmailConfigured, sendEmail } from "../email/send.js";
import {
  formatStudioInquiryConfirmationEmail,
  formatStudioInquiryNotificationEmail,
} from "../email/templates.js";
import { buildCursorCondition, buildPaginatedResponse, decodeCursor } from "../lib/cursor.js";
import { toISO, toISOOrNull } from "../lib/response-helpers.js";
import { getFrontendBaseUrl } from "../lib/route-utils.js";
import { rootLogger } from "../logging/logger.js";
import type { Logger } from "../logging/logger.js";
import { subscribeToMailingList } from "./mailing-list.js";

export const STUDIO_CONFIRMATION_CAP_24H = 2;

type StudioInquiryRow = typeof studioInquiries.$inferSelect;
type StudioInquiryLogger = Pick<Logger, "info" | "warn" | "error">;

type SubmitStudioInquiryResult =
  | { readonly persisted: false }
  | { readonly persisted: true; readonly inquiry: StudioInquiryRecord };

const inquiryColumns = {
  id: studioInquiries.id,
  name: studioInquiries.name,
  bandOrProjectName: studioInquiries.bandOrProjectName,
  email: studioInquiries.email,
  phone: studioInquiries.phone,
  preferredContactMethod: studioInquiries.preferredContactMethod,
  musicLinks: studioInquiries.musicLinks,
  background: studioInquiries.background,
  services: studioInquiries.services,
  projectType: studioInquiries.projectType,
  projectDetails: studioInquiries.projectDetails,
  availability: studioInquiries.availability,
  budgetRange: studioInquiries.budgetRange,
  demoInterest: studioInquiries.demoInterest,
  referralSource: studioInquiries.referralSource,
  newsletterOptIn: studioInquiries.newsletterOptIn,
  newsletterConsentTextVersion: studioInquiries.newsletterConsentTextVersion,
  newsletterPolicyVersion: studioInquiries.newsletterPolicyVersion,
  status: studioInquiries.status,
  internalNotes: studioInquiries.internalNotes,
  notifiedAt: studioInquiries.notifiedAt,
  updatedBy: studioInquiries.updatedBy,
  createdAt: studioInquiries.createdAt,
  updatedAt: studioInquiries.updatedAt,
};

const toRecord = (row: StudioInquiryRow): StudioInquiryRecord => ({
  id: row.id,
  name: row.name,
  bandOrProjectName: row.bandOrProjectName,
  email: row.email,
  phone: row.phone,
  preferredContactMethod: row.preferredContactMethod,
  musicLinks: row.musicLinks,
  background: row.background,
  services: row.services,
  projectType: row.projectType,
  projectDetails: row.projectDetails,
  availability: row.availability,
  budgetRange: row.budgetRange,
  demoInterest: row.demoInterest,
  referralSource: row.referralSource,
  newsletterOptIn: row.newsletterOptIn,
  newsletterConsentTextVersion: row.newsletterConsentTextVersion,
  newsletterPolicyVersion: row.newsletterPolicyVersion,
  status: row.status,
  internalNotes: row.internalNotes,
  notifiedAt: toISOOrNull(row.notifiedAt),
  updatedBy: row.updatedBy,
  createdAt: toISO(row.createdAt),
  updatedAt: toISO(row.updatedAt),
});

const normalizeOptionalText = (value: string | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

/**
 * Persist a public studio inquiry, start double opt-in when newsletter consent was given,
 * then make best-effort notification and confirmation email deliveries. A filled honeypot
 * returns success without writing or sending. SMTP absence or failure never drops a persisted
 * lead; logs contain identifiers, not PII.
 */
export async function submitStudioInquiry(
  input: CreateStudioInquiry,
  logger: StudioInquiryLogger = rootLogger,
): Promise<Result<SubmitStudioInquiryResult, AppError>> {
  if (input.contactRef?.trim()) {
    logger.info({ event: "studio_inquiry_honeypot_dropped" });
    return ok({ persisted: false });
  }

  const now = new Date();
  const [row] = await db.insert(studioInquiries).values({
    id: randomUUID(),
    name: input.name,
    bandOrProjectName: normalizeOptionalText(input.bandOrProjectName),
    email: input.email,
    phone: normalizeOptionalText(input.phone),
    preferredContactMethod: input.preferredContactMethod,
    musicLinks: normalizeOptionalText(input.musicLinks),
    background: normalizeOptionalText(input.background),
    services: [...new Set(input.services)],
    projectType: input.projectType ?? null,
    projectDetails: normalizeOptionalText(input.projectDetails),
    availability: normalizeOptionalText(input.availability),
    budgetRange: input.budgetRange ?? null,
    demoInterest: config.STUDIO_FREE_DEMO_ENABLED ? input.demoInterest ?? null : null,
    referralSource: input.referralSource ?? null,
    newsletterOptIn: input.newsletterOptIn,
    newsletterConsentTextVersion: input.newsletterOptIn
      ? input.newsletterConsentTextVersion ?? null
      : null,
    newsletterPolicyVersion: input.newsletterOptIn ? PRIVACY_POLICY_VERSION : null,
    status: "new",
    internalNotes: "",
    notifiedAt: null,
    createdAt: now,
    updatedAt: now,
  }).returning();
  if (!row) return err(new AppError("INTERNAL_ERROR", "Studio inquiry insert returned no row", 500));
  const record = toRecord(row);

  const newsletterConsentTextVersion = record.newsletterConsentTextVersion;
  if (record.newsletterOptIn && newsletterConsentTextVersion !== null) {
    try {
      const subscription = await subscribeToMailingList({
        name: record.name,
        email: record.email,
        consent: true,
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: newsletterConsentTextVersion,
      }, logger);
      if (!subscription.ok) throw subscription.error;
    } catch {
      // The inquiry is already durable. Its success response stays independent of list state
      // and mail delivery, so it cannot reveal whether the address was already subscribed.
      logger.error({ event: "studio_newsletter_signup_failed", inquiryId: record.id });
    }
  }

  if (!isEmailConfigured()) {
    logger.warn({ event: "studio_inquiry_email_skipped", inquiryId: record.id });
    return ok({ persisted: true, inquiry: record });
  }

  const [recipientCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(studioInquiries)
    .where(and(
      sql`lower(${studioInquiries.email}) = lower(${record.email})`,
      gte(studioInquiries.createdAt, sql`now() - interval '24 hours'`),
    ));
  const confirmationSuppressed = (recipientCount?.count ?? 0) > STUDIO_CONFIRMATION_CAP_24H;
  if (confirmationSuppressed) {
    logger.warn({
      event: "studio_inquiry_confirmation_suppressed",
      inquiryId: record.id,
      reason: "recipient_daily_cap",
    });
  }

  const inboxUrl = `${getFrontendBaseUrl()}/studio/inquiries?selected=${encodeURIComponent(record.id)}`;
  const notification = formatStudioInquiryNotificationEmail(record, inboxUrl);
  const deliveries: Array<{
    readonly kind: "studio_notification" | "submitter_confirmation";
    readonly send: Promise<void>;
  }> = [{
    kind: "studio_notification",
    send: sendEmail({
      to: config.STUDIO_INQUIRY_EMAIL ?? config.EMAIL_FROM,
      replyTo: record.email,
      ...notification,
    }),
  }];
  if (!confirmationSuppressed) {
    deliveries.push({
      kind: "submitter_confirmation",
      send: sendEmail({
        to: record.email,
        ...formatStudioInquiryConfirmationEmail(record.services),
      }),
    });
  }

  const outcomes = await Promise.allSettled(deliveries.map((delivery) => delivery.send));
  for (const [index, outcome] of outcomes.entries()) {
    const delivery = deliveries[index];
    if (!delivery) continue;
    if (outcome.status === "rejected") {
      logger.error({
        event: "studio_inquiry_email_failed",
        inquiryId: record.id,
        emailKind: delivery.kind,
      });
      continue;
    }
    if (delivery.kind !== "studio_notification") continue;
    try {
      await db.update(studioInquiries).set({ notifiedAt: new Date() }).where(eq(studioInquiries.id, record.id));
    } catch {
      logger.warn({ event: "studio_inquiry_notified_at_failed", inquiryId: record.id });
    }
  }

  return ok({ persisted: true, inquiry: record });
}

/**
 * List inquiries newest-first with optional status filtering and keyset pagination.
 * Invalid cursors raise ValidationError through the shared cursor decoder.
 */
export async function listStudioInquiries(
  query: ListStudioInquiriesQuery,
): Promise<Result<ListStudioInquiriesResponse, AppError>> {
  const conditions = [];
  if (query.status) conditions.push(eq(studioInquiries.status, query.status));
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor, { timestampField: "createdAt", idField: "id" });
    conditions.push(buildCursorCondition(studioInquiries.createdAt, studioInquiries.id, decoded, "desc"));
  }
  const rows = await db.select(inquiryColumns).from(studioInquiries)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(studioInquiries.createdAt), desc(studioInquiries.id))
    .limit(query.limit + 1);
  const { items, nextCursor } = buildPaginatedResponse(rows, query.limit, (last) => ({
    createdAt: last.createdAt.toISOString(),
    id: last.id,
  }));
  return ok({ items: items.map(toRecord), nextCursor });
}

/** Read one stakeholder inquiry, returning NotFoundError for an unknown id. */
export async function getStudioInquiryById(
  id: string,
): Promise<Result<StudioInquiryRecord, AppError>> {
  const [row] = await db.select(inquiryColumns).from(studioInquiries).where(eq(studioInquiries.id, id)).limit(1);
  return row ? ok(toRecord(row)) : err(new NotFoundError("Studio inquiry not found"));
}

/**
 * Apply last-write-wins triage fields and record the actor. Unknown ids return
 * NotFoundError; the caller supplies a schema-valid patch with at least one field.
 */
export async function updateStudioInquiry(
  id: string,
  patch: UpdateStudioInquiry,
  actorUserId: string,
): Promise<Result<StudioInquiryRecord, AppError>> {
  const changes: {
    status?: StudioInquiryStatus;
    internalNotes?: string;
    updatedBy: string;
    updatedAt: Date;
  } = { updatedBy: actorUserId, updatedAt: new Date() };
  if (patch.status !== undefined) changes.status = patch.status;
  if (patch.internalNotes !== undefined) changes.internalNotes = patch.internalNotes;
  const [row] = await db.update(studioInquiries).set(changes).where(eq(studioInquiries.id, id)).returning();
  return row ? ok(toRecord(row)) : err(new NotFoundError("Studio inquiry not found"));
}

/**
 * Permanently delete one studio inquiry for an erasure request. Unknown ids return
 * NotFoundError; audit logging belongs to the admin route so it can record the actor and IP.
 */
export async function deleteStudioInquiry(
  id: string,
): Promise<Result<{ readonly deleted: true }, AppError>> {
  const deleted = await db
    .delete(studioInquiries)
    .where(eq(studioInquiries.id, id))
    .returning({ id: studioInquiries.id });
  return deleted.length > 0
    ? ok({ deleted: true as const })
    : err(new NotFoundError("Studio inquiry not found"));
}
