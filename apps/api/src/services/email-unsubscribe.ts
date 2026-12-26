import { randomUUID } from "node:crypto";

import { and, eq, sql } from "drizzle-orm";

import { NOTIFICATION_EVENT_TYPES, PRIVACY_POLICY_VERSION, err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { config } from "../config.js";
import { db, type DbTransaction } from "../db/connection.js";
import { consentLog } from "../db/schema/consent.schema.js";
import {
  mailingListConsentEvents,
  mailingListSubscribers,
} from "../db/schema/mailing-list.schema.js";
import { notificationPreferences } from "../db/schema/notification.schema.js";
import { studioInquiries } from "../db/schema/studio.schema.js";
import { users } from "../db/schema/user.schema.js";
import { InvalidUnsubscribeTokenError, verifyUnsubscribeToken } from "../lib/unsubscribe-token.js";

// ── Types ──

/** Where an unsubscribe request came from, as the consent rows record it. */
export type EmailUnsubscribeSource = "one_click_unsubscribe" | "web_unsubscribe";

export interface EmailUnsubscribeOutcome {
  /** The account the token named, for a `v: 1` user token; `null` for a mailing-list token. */
  readonly userId: string | null;
  /** The subscriber the token named, for a `v: 2` mailing-list token; `null` for a user token. */
  readonly subscriberId: string | null;
  /**
   * True when at least one of the two stores had a row for the address, whether or not a
   * transition was still needed. False when neither did, in which case nothing was written.
   */
  readonly applied: boolean;
}

// ── Private Helpers ──

/**
 * Turn off every email event type for each account that has the address, creating a disabled
 * preference row where none existed, and append one withdrawal row per account.
 *
 * @returns Whether any account matched.
 */
const optOutAccountsByEmail = async (
  tx: DbTransaction,
  email: string,
  source: EmailUnsubscribeSource,
): Promise<boolean> => {
  // Key-share locks: a concurrent account deletion waits for this transaction, so an account
  // deleted mid-request reads as absent instead of failing the foreign keys below.
  const accounts = await tx
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = lower(${email})`)
    .for("key share");
  if (accounts.length === 0) return false;

  const now = new Date();
  await tx
    .insert(notificationPreferences)
    .values(
      accounts.flatMap(({ id }) =>
        NOTIFICATION_EVENT_TYPES.map((eventType) => ({
          userId: id,
          eventType,
          channel: "email" as const,
          enabled: false,
        })),
      ),
    )
    .onConflictDoUpdate({
      target: [
        notificationPreferences.userId,
        notificationPreferences.eventType,
        notificationPreferences.channel,
      ],
      set: { enabled: false, updatedAt: now },
    });

  await tx.insert(consentLog).values(
    accounts.map(({ id }) => ({
      id: randomUUID(),
      userId: id,
      consentType: "email_unsubscribe",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: null,
      source,
    })),
  );
  return true;
};

/**
 * Move each mailing-list subscriber that has the address to `unsubscribed` and append the
 * `'unsubscribed'` event. A row already `unsubscribed` is left as it is and nothing is
 * appended: the history records transitions, and this one already happened.
 *
 * @returns Whether any subscriber matched.
 */
const optOutMailingListByEmail = async (
  tx: DbTransaction,
  email: string,
  source: EmailUnsubscribeSource,
): Promise<boolean> => {
  const [subscriber] = await tx
    .select({ id: mailingListSubscribers.id, status: mailingListSubscribers.status })
    .from(mailingListSubscribers)
    .where(sql`lower(${mailingListSubscribers.email}) = lower(${email})`)
    .for("update");
  if (!subscriber || subscriber.status === "unsubscribed") return subscriber !== undefined;

  const now = new Date();
  await tx
    .update(mailingListSubscribers)
    .set({ status: "unsubscribed", unsubscribedAt: now, updatedAt: now })
    .where(eq(mailingListSubscribers.id, subscriber.id));
  await tx.insert(mailingListConsentEvents).values({
    id: randomUUID(),
    subscriberId: subscriber.id,
    eventType: "unsubscribed",
    policyVersion: PRIVACY_POLICY_VERSION,
    consentTextVersion: null,
    source,
    createdAt: now,
  });
  return true;
};

/**
 * Clear the newsletter opt-in on every studio inquiry with the address. The consent versions
 * are cleared with the flag to preserve the schema's consent-evidence invariant.
 */
const optOutStudioInquiriesByEmail = async (
  tx: DbTransaction,
  email: string,
): Promise<void> => {
  await tx
    .update(studioInquiries)
    .set({
      newsletterOptIn: false,
      newsletterConsentTextVersion: null,
      newsletterPolicyVersion: null,
      updatedAt: new Date(),
    })
    .where(and(
      sql`lower(${studioInquiries.email}) = lower(${email})`,
      eq(studioInquiries.newsletterOptIn, true),
    ));
};

// ── Public API ──

/**
 * Opt an address out of every email, account notifications, mailing list and studio newsletter
 * alike, in one transaction.
 *
 * Verifies the token first and touches nothing unless its signature and expiry hold. A
 * `v: 1` user token and a `v: 2` mailing-list token are handled the same way from the
 * address onward: the row the token names is read under a lock to resolve the address, then
 * every account with that address has `enabled = false` set on every event type on the
 * `email` channel and one `consent_log` withdrawal row appended, and every mailing-list
 * subscriber with that address is set `unsubscribed` with one `'unsubscribed'` consent event
 * appended, and matching studio inquiries have `newsletter_opt_in` and its consent versions
 * cleared. "Unsubscribe from all emails" is therefore true for a person present in any of
 * these stores, whichever link they used. All writes commit together or not at all. An account
 * opted out again after re-enabling leaves a second withdrawal row behind.
 *
 * When the row the token names no longer exists, the address cannot be resolved, so nothing is
 * written and the request still succeeds: the account's rows went with the account, and a
 * deleted subscriber is already gone.
 *
 * @param source - Recorded on the withdrawal rows: `one_click_unsubscribe` for an RFC 8058
 *   request, `web_unsubscribe` for the confirmation page.
 * @returns Who the token named and whether either store had a row for the address, or
 *   `InvalidUnsubscribeTokenError` (400) for a malformed, tampered, wrong-version or expired
 *   token. Every refusal is the same 400 to the caller; the reason is on the error for logs.
 * @throws When the transaction fails (for example the database is unreachable). Nothing is
 *   left half-written.
 */
export const unsubscribeFromAllEmails = async (
  token: string,
  source: EmailUnsubscribeSource,
): Promise<Result<EmailUnsubscribeOutcome, InvalidUnsubscribeTokenError>> => {
  const verified = verifyUnsubscribeToken(token, config);
  if (!verified.ok) return verified;
  const named = verified.value;

  let accountApplied = false;
  let mailingListApplied = false;

  await db.transaction(async (tx) => {
    // Resolve the address from the row the token names, locking it for the transaction.
    const email =
      named.kind === "user"
        ? (
            await tx
              .select({ email: users.email })
              .from(users)
              .where(eq(users.id, named.userId))
              .for("key share")
          )[0]?.email
        : (
            await tx
              .select({ email: mailingListSubscribers.email })
              .from(mailingListSubscribers)
              .where(eq(mailingListSubscribers.id, named.subscriberId))
              .for("update")
          )[0]?.email;

    if (email === undefined) return;

    accountApplied = await optOutAccountsByEmail(tx, email, source);
    mailingListApplied = await optOutMailingListByEmail(tx, email, source);
    await optOutStudioInquiriesByEmail(tx, email);
  });

  return ok({
    userId: named.kind === "user" ? named.userId : null,
    subscriberId: named.kind === "mailing_list" ? named.subscriberId : null,
    applied: accountApplied || mailingListApplied,
  });
};
