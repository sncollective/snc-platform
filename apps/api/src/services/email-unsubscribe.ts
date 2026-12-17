import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";

import { NOTIFICATION_EVENT_TYPES, PRIVACY_POLICY_VERSION, err, ok } from "@snc/shared";
import type { Result } from "@snc/shared";

import { config } from "../config.js";
import { db } from "../db/connection.js";
import { consentLog } from "../db/schema/consent.schema.js";
import { notificationPreferences } from "../db/schema/notification.schema.js";
import { users } from "../db/schema/user.schema.js";
import { InvalidUnsubscribeTokenError, verifyUnsubscribeToken } from "../lib/unsubscribe-token.js";

// ── Public Types ──

/** Where an unsubscribe request came from, as the consent-log withdrawal row records it. */
export type EmailUnsubscribeSource = "one_click_unsubscribe" | "web_unsubscribe";

export interface EmailUnsubscribeOutcome {
  readonly userId: string;
  /**
   * False when the user no longer exists: nothing was written, and the request is still a
   * success because the account's notification rows were removed with it.
   */
  readonly applied: boolean;
}

// ── Public API ──

/**
 * Opt a user out of every notification email, in one transaction.
 *
 * Verifies the token first and touches nothing unless its signature and expiry hold. Then, for
 * a user that exists, it sets `enabled = false` on every event type on the `email` channel (a
 * preference row that does not exist yet is created disabled) and appends one `consent_log`
 * withdrawal row; the two writes commit together or not at all. Each accepted request appends
 * its own row, so a user who opts out again after re-enabling leaves a second row behind. A
 * user deleted meanwhile is read as absent, not an error: a concurrent account deletion waits
 * for this transaction instead of racing its foreign keys.
 *
 * @param source - Recorded on the withdrawal row: `one_click_unsubscribe` for an RFC 8058
 *   request, `web_unsubscribe` for the confirmation page.
 * @returns The user the token named and whether anything was written, or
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

  const { userId } = verified.value;
  let applied = false;

  await db.transaction(async (tx) => {
    // A key-share lock on the user row: an account deletion waits for this transaction, so a
    // user deleted mid-request reads as absent instead of failing the foreign keys below.
    const [user] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for("key share");
    if (!user) return;

    await tx
      .insert(notificationPreferences)
      .values(
        NOTIFICATION_EVENT_TYPES.map((eventType) => ({
          userId,
          eventType,
          channel: "email" as const,
          enabled: false,
        })),
      )
      .onConflictDoUpdate({
        target: [
          notificationPreferences.userId,
          notificationPreferences.eventType,
          notificationPreferences.channel,
        ],
        set: { enabled: false, updatedAt: new Date() },
      });

    await tx.insert(consentLog).values({
      id: randomUUID(),
      userId,
      consentType: "email_unsubscribe",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: null,
      source,
    });

    applied = true;
  });

  return ok({ userId, applied });
};
