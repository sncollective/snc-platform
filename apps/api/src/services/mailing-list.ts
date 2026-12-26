import { randomUUID } from "node:crypto";

import { and, desc, eq, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import {
  CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
  NotFoundError,
  PRIVACY_POLICY_VERSION,
  ValidationError,
  err,
  ok,
} from "@snc/shared";
import type {
  AppError,
  ListMailingListQuery,
  ListMailingListResponse,
  MailingListConsentEventType,
  MailingListConsentSource,
  MailingListSubscriberItem,
  Result,
} from "@snc/shared";

import { config } from "../config.js";
import { db, type DbTransaction } from "../db/connection.js";
import {
  mailingListConsentEvents,
  mailingListSubscribers,
} from "../db/schema/mailing-list.schema.js";
import type { MailingListSubscriberRow } from "../db/schema/mailing-list.schema.js";
import { isEmailConfigured, sendEmail } from "../email/send.js";
import { buildMailingListConfirmEmail } from "../email/templates.js";
import { buildUnsubscribePageUrl } from "../email/unsubscribe-links.js";
import { buildCursorCondition, buildPaginatedResponse, decodeCursor } from "../lib/cursor.js";
import {
  InvalidMailingListConfirmTokenError,
  signMailingListConfirmToken,
  verifyMailingListConfirmToken,
} from "../lib/mailing-list-confirm-token.js";
import { toISO, toISOOrNull } from "../lib/response-helpers.js";
import { getFrontendBaseUrl } from "../lib/route-utils.js";
import { signMailingListUnsubscribeToken } from "../lib/unsubscribe-token.js";
import { rootLogger } from "../logging/logger.js";
import type { Logger } from "../logging/logger.js";

// ── Constants ──

/**
 * Minimum gap between two confirmation emails to one address. A pending address asked again
 * sooner gets the same `201` and no second email, so the endpoint cannot be used to flood a
 * mailbox.
 */
export const MAILING_LIST_CONFIRMATION_RESEND_COOLDOWN_MS = 5 * 60 * 1_000;

const CONFIRM_PAGE_PATH = "/mailing-list/confirm";

/**
 * Addresses the e2e-only token helper may serve. The local part is namespaced by journey, as
 * the soft-launch cleanup guard is, and the domain is RFC 2606 `example.com`, so the helper can
 * only ever mint tokens for throwaway subscribers.
 */
export const MAILING_LIST_E2E_EMAIL_PATTERN = /^e2e-mailing-list-[a-z0-9-]+@example\.com$/;

/** CSV columns of the active-subscriber export, in order. */
const EXPORT_COLUMNS = ["name", "email", "confirmedAt", "unsubscribeUrl"] as const;

/**
 * A cell a spreadsheet would evaluate as a formula: optional whitespace, then a character that
 * opens a formula, a signed number or a tab- or CR-delimited command. OWASP's recommendation.
 */
const CSV_FORMULA_PREFIX = /^[\s]*[=+\-@\t\r]/;

// ── Types ──

type MailingListLogger = Pick<Logger, "info" | "warn" | "error">;

/** Validated signup fields; studio inquiries may carry their own registered consent copy. */
export interface MailingListSubscriptionInput {
  readonly name: string;
  readonly email: string;
  readonly consent: true;
  readonly policyVersion: string;
  readonly consentTextVersion: string;
}

export interface MailingListSubscribeOutcome {
  readonly submitted: true;
  /** Null only when a concurrent admin deletion removed the row between insert and lock. */
  readonly subscriberId: string | null;
  /** Whether a confirmation email was handed to the transport: false when suppressed or unconfigured. */
  readonly confirmationSent: boolean;
}

export interface MailingListConfirmOutcome {
  readonly confirmed: true;
  /** `activated` from pending, `reactivated` from unsubscribed, `already_active` when nothing changed. */
  readonly transition: "activated" | "reactivated" | "already_active";
}

export interface MailingListExport {
  readonly csv: string;
  readonly rowCount: number;
}

export interface MailingListExportRow {
  readonly name: string;
  readonly email: string;
  readonly confirmedAt: string;
  readonly unsubscribeUrl: string;
}

export interface MailingListE2eTokens {
  readonly subscriberId: string;
  readonly confirmToken: string;
  readonly unsubscribeToken: string;
}

// ── Private Helpers ──

const subscriberColumns = {
  id: mailingListSubscribers.id,
  email: mailingListSubscribers.email,
  name: mailingListSubscribers.name,
  status: mailingListSubscribers.status,
  confirmedAt: mailingListSubscribers.confirmedAt,
  unsubscribedAt: mailingListSubscribers.unsubscribedAt,
  lastConfirmationSentAt: mailingListSubscribers.lastConfirmationSentAt,
  createdAt: mailingListSubscribers.createdAt,
  updatedAt: mailingListSubscribers.updatedAt,
};

const toSubscriberItem = (row: MailingListSubscriberRow): MailingListSubscriberItem => ({
  id: row.id,
  email: row.email,
  name: row.name,
  status: row.status,
  confirmedAt: toISOOrNull(row.confirmedAt),
  unsubscribedAt: toISOOrNull(row.unsubscribedAt),
  lastConfirmationSentAt: toISOOrNull(row.lastConfirmationSentAt),
  createdAt: toISO(row.createdAt),
  updatedAt: toISO(row.updatedAt),
});

/** The case-insensitive match every lookup uses, mirroring the `lower(email)` unique index. */
const lowerEmailEquals = (email: string): SQL =>
  sql`lower(${mailingListSubscribers.email}) = lower(${email})`;

interface ConsentEventInput {
  readonly subscriberId: string;
  readonly eventType: MailingListConsentEventType;
  readonly policyVersion: string;
  readonly consentTextVersion: string | null;
  readonly source: MailingListConsentSource;
  readonly createdAt: Date;
}

const appendConsentEvent = async (tx: DbTransaction, event: ConsentEventInput): Promise<void> => {
  await tx.insert(mailingListConsentEvents).values({
    id: randomUUID(),
    subscriberId: event.subscriberId,
    eventType: event.eventType,
    policyVersion: event.policyVersion,
    consentTextVersion: event.consentTextVersion,
    source: event.source,
    createdAt: event.createdAt,
  });
};

/**
 * Hand the confirmation email to the transport without awaiting it, and report whether one
 * was handed over. With no SMTP host configured nothing is sent and the skip is a warning:
 * the signup row and its `requested` event are already durable, and the person can ask again
 * once mail is configured. The request has already been answered by the time the SMTP
 * conversation runs, so a slow or down relay is never a timing oracle for whether an address
 * is known, and never turns the `201` into a failure. Only the `AppError` code is logged on
 * failure: transport messages quote recipient addresses.
 */
const dispatchConfirmationEmail = (
  recipient: { readonly subscriberId: string; readonly email: string },
  claims: { readonly policyVersion: string; readonly consentTextVersion: string },
  logger: MailingListLogger,
  nowMs: number,
): boolean => {
  const { subscriberId } = recipient;
  if (!isEmailConfigured()) {
    logger.warn(
      { event: "mailing_list_confirm_email_skipped", subscriberId, reason: "email_not_configured" },
      "Mailing-list confirmation email skipped",
    );
    return false;
  }

  // Signed at the instant the send was recorded, so the link's `iat` and the row's
  // `lastConfirmationSentAt` tell the same story when a later confirm compares them.
  const confirmToken = signMailingListConfirmToken(
    { subscriberId, policyVersion: claims.policyVersion, consentTextVersion: claims.consentTextVersion },
    config,
    nowMs,
  );
  const email = buildMailingListConfirmEmail({
    confirmUrl: `${getFrontendBaseUrl()}${CONFIRM_PAGE_PATH}?token=${confirmToken}`,
  });

  void sendEmail({ to: recipient.email, ...email }).catch((error: unknown) => {
    logger.error(
      {
        event: "mailing_list_confirm_email_failed",
        subscriberId,
        errorCode: error instanceof Error && "code" in error ? String(error.code) : "unknown",
      },
      "Mailing-list confirmation email failed",
    );
  });
  return true;
};

/** Quote one CSV field per RFC 4180, after neutralizing a formula prefix. */
const csvField = (value: string): string => {
  const safe = CSV_FORMULA_PREFIX.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

// ── Public API ──

/**
 * Render the active-subscriber export as RFC 4180 CSV with CRLF line endings and a header row.
 * A field that a spreadsheet would read as a formula (`=cmd`, `+1`, `-1`, `@SUM`, or the same
 * after leading whitespace) is prefixed with an apostrophe. Name, email and timestamp are
 * neutralized alike; the URL is server-built from the web origin and so never opens with such a
 * character. The pure half of `exportActiveMailingListCsv`, so the encoding is testable without
 * rows in the database.
 */
export const renderMailingListCsv = (rows: readonly MailingListExportRow[]): string =>
  [
    EXPORT_COLUMNS.join(","),
    ...rows.map((row) =>
      [row.name, row.email, row.confirmedAt, row.unsubscribeUrl].map(csvField).join(","),
    ),
  ].join("\r\n") + "\r\n";

/**
 * Record a signup and send the double-opt-in confirmation, whatever state the address is in.
 *
 * One transaction decides and writes. An address not yet in the table is inserted `pending`
 * with `lastConfirmationSentAt` set and a `'requested'` event. An address that exists is read
 * under a row lock: an `active` row is left completely untouched and no email is sent; a
 * `pending` row takes the submitted name, so a later resubmission by the address owner
 * replaces a name a third party typed; an `unsubscribed` row stays `unsubscribed` until the
 * link is confirmed. For a `pending` or `unsubscribed` row whose last confirmation email is at
 * least `MAILING_LIST_CONFIRMATION_RESEND_COOLDOWN_MS` old, `lastConfirmationSentAt` is set and
 * a `'requested'` event is appended; otherwise nothing more is written.
 *
 * Two simultaneous first-time submissions for one address do not race: the loser's
 * `INSERT ... ON CONFLICT DO NOTHING` waits for the winner to commit, then reads the fresh
 * `lastConfirmationSentAt` under the lock and sends nothing.
 *
 * The confirmation email is dispatched after the transaction commits and not awaited, so the
 * outcome of the SMTP conversation never reaches the caller. Its content repeats nothing the
 * submitter typed.
 *
 * @param logger - Receives the ids-only audit rows.
 * @param nowMs - Injected clock for both the cooldown comparison and the written timestamps.
 * @returns `{ submitted: true }` with the subscriber id and whether an email was handed to the
 *   transport, or an `AppError` if the transaction itself failed (nothing is left
 *   half-written). Only `submitted` is ever echoed to the caller.
 */
export const subscribeToMailingList = async (
  input: MailingListSubscriptionInput,
  logger: MailingListLogger = rootLogger,
  nowMs: number = Date.now(),
): Promise<Result<MailingListSubscribeOutcome, AppError>> => {
  const now = new Date(nowMs);
  const consent = {
    policyVersion: input.policyVersion,
    consentTextVersion: input.consentTextVersion,
  };

  // The row the request resolved to, and the address to mail, or `null` when nothing is sent.
  const decision = await db.transaction(async (tx): Promise<{
    readonly subscriberId: string;
    readonly recipient: string | null;
  } | null> => {
    const subscriberId = randomUUID();
    // A raw statement because drizzle's conflict target accepts columns only, and the unique
    // index is on `lower(email)`. The column list names each column unqualified, as INSERT
    // requires; every value is a bound parameter. A raw parameter carries no column type, so
    // the timestamps travel as ISO strings and PostgreSQL casts them.
    const nowIso = now.toISOString();
    const inserted = (await tx.execute(sql`
      insert into ${mailingListSubscribers}
        (${sql.join(
          [
            mailingListSubscribers.id.name,
            mailingListSubscribers.email.name,
            mailingListSubscribers.name.name,
            mailingListSubscribers.status.name,
            mailingListSubscribers.lastConfirmationSentAt.name,
            mailingListSubscribers.createdAt.name,
            mailingListSubscribers.updatedAt.name,
          ].map((name) => sql.identifier(name)),
          sql.raw(", "),
        )})
      values (${subscriberId}, ${input.email}, ${input.name}, ${"pending"}, ${nowIso}, ${nowIso}, ${nowIso})
      on conflict (lower(${mailingListSubscribers.email})) do nothing
      returning ${mailingListSubscribers.id}
    `)) as Array<{ id: string }>;

    if (inserted.length > 0) {
      await appendConsentEvent(tx, {
        subscriberId,
        eventType: "requested",
        consentTextVersion: consent.consentTextVersion,
        policyVersion: consent.policyVersion,
        source: "web_subscribe",
        createdAt: now,
      });
      return { subscriberId, recipient: input.email };
    }

    const [existing] = await tx
      .select({
        id: mailingListSubscribers.id,
        email: mailingListSubscribers.email,
        status: mailingListSubscribers.status,
        lastConfirmationSentAt: mailingListSubscribers.lastConfirmationSentAt,
      })
      .from(mailingListSubscribers)
      .where(lowerEmailEquals(input.email))
      .for("update");

    // Removed by an admin between the insert attempt and the lock: nothing left to act on.
    if (!existing) return null;
    // Already subscribed: no field is overwritten and no email goes out.
    if (existing.status === "active") return { subscriberId: existing.id, recipient: null };

    const cooldownElapsed =
      existing.lastConfirmationSentAt === null ||
      nowMs - existing.lastConfirmationSentAt.getTime() >= MAILING_LIST_CONFIRMATION_RESEND_COOLDOWN_MS;

    if (existing.status === "pending" || cooldownElapsed) {
      await tx
        .update(mailingListSubscribers)
        .set({
          ...(existing.status === "pending" ? { name: input.name } : {}),
          ...(cooldownElapsed ? { lastConfirmationSentAt: now } : {}),
          updatedAt: now,
        })
        .where(eq(mailingListSubscribers.id, existing.id));
    }

    if (!cooldownElapsed) return { subscriberId: existing.id, recipient: null };

    await appendConsentEvent(tx, {
      subscriberId: existing.id,
      eventType: "requested",
      consentTextVersion: consent.consentTextVersion,
      policyVersion: consent.policyVersion,
      source: "web_subscribe",
      createdAt: now,
    });
    return { subscriberId: existing.id, recipient: existing.email };
  });

  const confirmationSent =
    decision?.recipient !== null && decision?.recipient !== undefined
      ? dispatchConfirmationEmail(
          { subscriberId: decision.subscriberId, email: decision.recipient },
          consent,
          logger,
          nowMs,
        )
      : false;
  return ok({
    submitted: true as const,
    subscriberId: decision?.subscriberId ?? null,
    confirmationSent,
  });
};

/**
 * Confirm a subscription from the signed link, in one transaction.
 *
 * The token is verified first and nothing is touched unless its signature and expiry hold.
 * The subscriber row is then locked: a `pending` or `unsubscribed` row becomes `active`, with
 * `confirmedAt` set and `unsubscribedAt` cleared, and a `'confirmed'` event is appended that
 * carries the policy and consent-text versions the subscriber agreed to at signup. An
 * `active` row is left as it is and nothing is appended. A link issued at or before the
 * row's `unsubscribedAt` is refused: it predates the opt-out, and only a link from a signup
 * made after it may reactivate the address.
 *
 * @param logger - Receives the ids-only confirmation row. A refusal is not logged here: the
 *   caller logs each refused request once, from the reason and the subscriber id (when the link
 *   verified) that the error carries.
 * @param nowMs - Injected clock, checked against the token's expiry.
 * @returns `{ confirmed: true }`, or `InvalidMailingListConfirmTokenError` (400) for a
 *   malformed, tampered, wrong-version or expired link, for a link that predates an
 *   unsubscribe, or for a subscriber that no longer exists. Every refusal is the same 400 to
 *   the caller; the reason is on the error for logs.
 * @throws When the transaction fails. Nothing is left half-written.
 */
export const confirmMailingListSubscription = async (
  token: string,
  logger: MailingListLogger = rootLogger,
  nowMs: number = Date.now(),
): Promise<Result<MailingListConfirmOutcome, InvalidMailingListConfirmTokenError>> => {
  const verified = verifyMailingListConfirmToken(token, config, nowMs);
  if (!verified.ok) return verified;
  const claims = verified.value;

  const now = new Date(nowMs);

  const settled = await db.transaction(async (tx): Promise<
    | { readonly ok: true; readonly outcome: MailingListConfirmOutcome }
    | { readonly ok: false; readonly refusal: InvalidMailingListConfirmTokenError }
  > => {
    const [subscriber] = await tx
      .select({
        status: mailingListSubscribers.status,
        unsubscribedAt: mailingListSubscribers.unsubscribedAt,
      })
      .from(mailingListSubscribers)
      .where(eq(mailingListSubscribers.id, claims.subscriberId))
      .for("update");

    if (!subscriber) {
      return { ok: false, refusal: new InvalidMailingListConfirmTokenError("not_found", claims.subscriberId) };
    }
    if (subscriber.status === "active") {
      return { ok: true, outcome: { confirmed: true as const, transition: "already_active" } };
    }
    if (subscriber.unsubscribedAt !== null && claims.issuedAt <= subscriber.unsubscribedAt.getTime()) {
      return { ok: false, refusal: new InvalidMailingListConfirmTokenError("superseded", claims.subscriberId) };
    }

    await tx
      .update(mailingListSubscribers)
      .set({ status: "active", confirmedAt: now, unsubscribedAt: null, updatedAt: now })
      .where(eq(mailingListSubscribers.id, claims.subscriberId));
    await appendConsentEvent(tx, {
      subscriberId: claims.subscriberId,
      eventType: "confirmed",
      policyVersion: claims.policyVersion,
      consentTextVersion: claims.consentTextVersion,
      source: "email_confirm",
      createdAt: now,
    });
    return {
      ok: true,
      outcome: {
        confirmed: true as const,
        transition: subscriber.status === "unsubscribed" ? "reactivated" : "activated",
      },
    };
  });

  if (!settled.ok) return err(settled.refusal);

  logger.info(
    { event: "mailing_list_confirmed", subscriberId: claims.subscriberId, transition: settled.outcome.transition },
    "Mailing-list subscription confirmed",
  );
  return ok(settled.outcome);
}

/**
 * List subscribers newest-first with an optional status filter, keyset pagination on
 * `(createdAt, id)`, and counts over the whole table whatever the filter is. The page and the
 * counts are read concurrently.
 *
 * @returns The page, the cursor to the next one or `null`, and `{ active, pending,
 *   unsubscribed, total }`.
 * @throws {ValidationError} For a malformed cursor, through the shared cursor decoder.
 */
export const listMailingListSubscribers = async (
  query: ListMailingListQuery,
): Promise<Result<ListMailingListResponse, AppError>> => {
  const conditions: SQL[] = [];
  if (query.status !== "all") {
    conditions.push(eq(mailingListSubscribers.status, query.status));
  }
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor, { timestampField: "createdAt", idField: "id" });
    conditions.push(
      buildCursorCondition(mailingListSubscribers.createdAt, mailingListSubscribers.id, decoded, "desc"),
    );
  }

  const [rows, countRows] = await Promise.all([
    db
      .select(subscriberColumns)
      .from(mailingListSubscribers)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(mailingListSubscribers.createdAt), desc(mailingListSubscribers.id))
      .limit(query.limit + 1),
    db
      .select({
        status: mailingListSubscribers.status,
        count: sql<number>`count(*)::int`,
      })
      .from(mailingListSubscribers)
      .groupBy(mailingListSubscribers.status),
  ]);

  const counts = { active: 0, pending: 0, unsubscribed: 0, total: 0 };
  for (const row of countRows) {
    counts[row.status] = row.count;
    counts.total += row.count;
  }

  const { items, nextCursor } = buildPaginatedResponse(rows, query.limit, (last) => ({
    createdAt: last.createdAt.toISOString(),
    id: last.id,
  }));

  return ok({ items: items.map(toSubscriberItem), nextCursor, counts });
};

/**
 * Every `active` subscriber, most recently confirmed first, as CSV. Each row carries a
 * freshly signed unsubscribe link for the web confirmation page, valid for the unsubscribe
 * token's 90 days, so a campaign sent from the export has a working opt-out.
 *
 * @returns The CSV text and the number of subscriber rows it holds.
 */
export const exportActiveMailingListCsv = async (): Promise<
  Result<MailingListExport, AppError>
> => {
  const rows = await db
    .select({
      id: mailingListSubscribers.id,
      email: mailingListSubscribers.email,
      name: mailingListSubscribers.name,
      confirmedAt: mailingListSubscribers.confirmedAt,
    })
    .from(mailingListSubscribers)
    .where(eq(mailingListSubscribers.status, "active"))
    .orderBy(desc(mailingListSubscribers.confirmedAt), desc(mailingListSubscribers.id));

  return ok({
    rowCount: rows.length,
    csv: renderMailingListCsv(
      rows.map((row) => ({
        name: row.name,
        email: row.email,
        confirmedAt: row.confirmedAt?.toISOString() ?? "",
        unsubscribeUrl: buildUnsubscribePageUrl(signMailingListUnsubscribeToken(row.id, config)),
      })),
    ),
  });
};

/**
 * Opt a subscriber out on an administrator's behalf. A `pending` or `active` row becomes
 * `unsubscribed` with `unsubscribedAt` set and an `'admin_unsubscribed'` event appended; a row
 * already `unsubscribed` is left as it is and nothing is appended.
 *
 * @returns `{ unsubscribed: true }` with whether the row changed, or `NotFoundError` (404)
 *   when no subscriber has that id.
 * @throws When the transaction fails. Nothing is left half-written.
 */
export const adminUnsubscribeMailingListSubscriber = async (
  id: string,
): Promise<Result<{ readonly unsubscribed: true; readonly changed: boolean }, AppError>> => {
  const now = new Date();

  const changed = await db.transaction(async (tx): Promise<boolean | null> => {
    const [subscriber] = await tx
      .select({ status: mailingListSubscribers.status })
      .from(mailingListSubscribers)
      .where(eq(mailingListSubscribers.id, id))
      .for("update");
    // Null for a subscriber that does not exist.
    if (!subscriber) return null;
    if (subscriber.status === "unsubscribed") return false;

    await tx
      .update(mailingListSubscribers)
      .set({ status: "unsubscribed", unsubscribedAt: now, updatedAt: now })
      .where(eq(mailingListSubscribers.id, id));
    await appendConsentEvent(tx, {
      subscriberId: id,
      eventType: "admin_unsubscribed",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: null,
      source: "admin",
      createdAt: now,
    });
    return true;
  });

  if (changed === null) return err(new NotFoundError("Mailing-list subscriber not found"));
  return ok({ unsubscribed: true as const, changed });
}

/**
 * Erase a subscriber and, through the foreign key, every consent event that records them.
 *
 * @returns `{ deleted: true }`, or `NotFoundError` (404) when no subscriber has that id.
 */
export const adminDeleteMailingListSubscriber = async (
  id: string,
): Promise<Result<{ readonly deleted: true }, AppError>> => {
  const deleted = await db
    .delete(mailingListSubscribers)
    .where(eq(mailingListSubscribers.id, id))
    .returning({ id: mailingListSubscribers.id });

  if (deleted.length === 0) return err(new NotFoundError("Mailing-list subscriber not found"));
  return ok({ deleted: true as const });
};

/**
 * Mint the signed links an e2e run would otherwise have to read from an inbox: the
 * confirmation link for the subscriber's pending signup and the unsubscribe link for the
 * export. Only addresses in the reserved e2e namespace are served, so the helper can never
 * produce a working link for a real subscriber, and it is reachable only behind the e2e
 * test-control profile and secret.
 *
 * @returns The subscriber id and both tokens, or `ValidationError` (400) for an address
 *   outside the namespace and `NotFoundError` (404) when no subscriber has it.
 */
export const issueMailingListE2eTokens = async (
  email: string,
): Promise<Result<MailingListE2eTokens, AppError>> => {
  if (!MAILING_LIST_E2E_EMAIL_PATTERN.test(email)) {
    return err(
      new ValidationError("Only reserved mailing-list e2e addresses can be issued tokens"),
    );
  }

  const [subscriber] = await db
    .select({ id: mailingListSubscribers.id })
    .from(mailingListSubscribers)
    .where(lowerEmailEquals(email))
    .limit(1);
  if (!subscriber) return err(new NotFoundError("No mailing-list subscriber for that address"));

  return ok({
    subscriberId: subscriber.id,
    confirmToken: signMailingListConfirmToken(
      {
        subscriberId: subscriber.id,
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
      },
      config,
    ),
    unsubscribeToken: signMailingListUnsubscribeToken(subscriber.id, config),
  });
};
