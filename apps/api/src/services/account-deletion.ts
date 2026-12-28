import { and, asc, eq, inArray, ne, or, sql } from "drizzle-orm";
import { verifyPassword } from "better-auth/crypto";

import {
  AppError,
  ConflictError,
  err,
  ok,
  ReauthRequiredError,
  UnauthorizedError,
} from "@snc/shared";
import type { DeleteAccountRequest, Result } from "@snc/shared";

import { db } from "../db/connection.js";
import type { DbTransaction } from "../db/connection.js";
import { creatorMembers, creatorProfiles } from "../db/schema/creator.schema.js";
import { inviteTokens } from "../db/schema/invite.schema.js";
import { contentAssetGrants } from "../db/schema/library.schema.js";
import { mailingListSubscribers } from "../db/schema/mailing-list.schema.js";
import { studioInquiries } from "../db/schema/studio.schema.js";
import { userSubscriptions } from "../db/schema/subscription.schema.js";
import { accounts, sessions, userRoles, users, verifications } from "../db/schema/user.schema.js";
import { failedDeletePasswordThrottle } from "../lib/account-deletion-security.js";

import { recordSelfServiceDeletion } from "./privacy-requests.js";

const FRESH_SESSION_MS = 10 * 60 * 1_000;
const ACTIVE_SUBSCRIPTION_MESSAGE =
  "Cancel your active recurring subscription in billing settings before deleting your account so you are not billed further.";

export interface DeleteAccountResult {
  readonly deleted: true;
  readonly emailKeyedDeleted: boolean;
}

/** Verify the credential password or authoritative fresh session before any erasure side effect. */
const verifyReauthentication = async (
  tx: DbTransaction,
  userId: string,
  sessionId: string,
  input: DeleteAccountRequest,
  now: Date,
): Promise<Result<true>> => {
  const credentialAccounts = await tx.select({ password: accounts.password })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")))
    .orderBy(asc(accounts.createdAt), asc(accounts.id));
  const credential = credentialAccounts.find((account) => account.password !== null);
  if (credential?.password) {
    failedDeletePasswordThrottle.assertAllowed(userId);
    const valid = input.password !== undefined && await verifyPassword({
      hash: credential.password,
      password: input.password,
    });
    if (!valid) {
      failedDeletePasswordThrottle.recordFailure(userId);
      return err(new UnauthorizedError("Invalid password"));
    }
    failedDeletePasswordThrottle.clear(userId);
    return ok(true);
  }

  const [session] = await tx.select({ createdAt: sessions.createdAt })
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .limit(1);
  if (!session || now.getTime() - session.createdAt.getTime() >= FRESH_SESSION_MS) {
    return err(new ReauthRequiredError());
  }
  return ok(true);
};

/** Refuse to remove the final platform admin after locking the ordered role rows and counting them in JS. */
const assertNotSoleAdmin = async (tx: DbTransaction, userId: string): Promise<void> => {
  const adminRows = await tx.select({ userId: userRoles.userId })
    .from(userRoles)
    .where(eq(userRoles.role, "admin"))
    .orderBy(asc(userRoles.userId))
    .for("update");
  if (adminRows.some((row) => row.userId === userId) && adminRows.length <= 1) {
    throw new ConflictError("Assign another platform admin before deleting the sole admin account");
  }
};

/** Refuse to orphan a non-archived creator after locking its ordered owner rows and counting them in JS. */
const assertNotSoleActiveCreatorOwner = async (tx: DbTransaction, userId: string): Promise<void> => {
  const ownedCreators = await tx.select({ creatorId: creatorMembers.creatorId })
    .from(creatorMembers)
    .innerJoin(creatorProfiles, eq(creatorMembers.creatorId, creatorProfiles.id))
    .where(and(
      eq(creatorMembers.userId, userId),
      eq(creatorMembers.role, "owner"),
      ne(creatorProfiles.status, "archived"),
    ))
    .orderBy(asc(creatorMembers.creatorId));
  if (ownedCreators.length === 0) return;

  const ownerRows = await tx.select({
    creatorId: creatorMembers.creatorId,
    userId: creatorMembers.userId,
  }).from(creatorMembers).where(and(
    inArray(creatorMembers.creatorId, ownedCreators.map((row) => row.creatorId)),
    eq(creatorMembers.role, "owner"),
  )).orderBy(asc(creatorMembers.creatorId), asc(creatorMembers.userId)).for("update");
  const ownerCounts = new Map<string, number>();
  for (const row of ownerRows) {
    ownerCounts.set(row.creatorId, (ownerCounts.get(row.creatorId) ?? 0) + 1);
  }
  if (ownedCreators.some((row) => (ownerCounts.get(row.creatorId) ?? 0) <= 1)) {
    throw new ConflictError("Transfer ownership of every active creator profile before deleting its sole owner");
  }
};

/** Remove all non-active queue payloads whose user id or verified email matches, if pg-boss is installed. */
const deletePgbossPayloads = async (
  tx: DbTransaction,
  userId: string,
  normalizedEmail: string,
  emailVerified: boolean,
): Promise<void> => {
  const probe = await tx.execute<{ tbl: string | null }>(sql`SELECT to_regclass('pgboss.job') AS tbl`);
  if (!probe[0]?.tbl) return;
  if (emailVerified) {
    await tx.execute(sql`DELETE FROM pgboss.job WHERE state != 'active' AND (data->>'userId' = ${userId} OR lower(data->>'email') = ${normalizedEmail})`);
    return;
  }
  await tx.execute(sql`DELETE FROM pgboss.job WHERE state != 'active' AND data->>'userId' = ${userId}`);
};

/** Erase user-keyed verification rows and, only for a verified email, every Better Auth OTP identifier for that email. */
const deleteVerificationRows = async (
  tx: DbTransaction,
  userId: string,
  normalizedEmail: string,
  emailVerified: boolean,
): Promise<void> => {
  const emailIdentifiers = [
    normalizedEmail,
    `sign-in-otp-${normalizedEmail}`,
    `email-verification-otp-${normalizedEmail}`,
    `forget-password-otp-${normalizedEmail}`,
    `change-email-otp-${normalizedEmail}`,
  ];
  await tx.delete(verifications).where(or(
    eq(verifications.value, userId),
    ...(emailVerified ? [sql`lower(${verifications.identifier}) IN (${sql.join(emailIdentifiers.map((value) => sql`${value}`), sql`, `)})`] : []),
  ));
};

/**
 * Re-authenticate and transactionally erase an account after admin, creator, and subscription guards.
 * Email-keyed foreign rows are touched only for a verified account email; active pg-boss jobs are left to drain.
 */
export const deleteAccount = async (
  userId: string,
  sessionId: string,
  input: DeleteAccountRequest,
  now: Date = new Date(),
): Promise<Result<DeleteAccountResult>> => db.transaction(async (tx) => {
  const [user] = await tx.select({
    id: users.id,
    email: users.email,
    emailVerified: users.emailVerified,
  }).from(users).where(eq(users.id, userId)).for("update");
  if (!user) return err(new UnauthorizedError());

  // Serializing the guard section avoids a cycle when two admins each hold their own user row
  // and then request the other's admin row in deterministic order.
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('snc-account-delete-guards'))`);

  const reauth = await verifyReauthentication(tx, userId, sessionId, input, now);
  if (!reauth.ok) return reauth;

  await assertNotSoleAdmin(tx, userId);
  await assertNotSoleActiveCreatorOwner(tx, userId);

  const blockingSubscriptions = await tx.select({ id: userSubscriptions.id })
    .from(userSubscriptions)
    .where(and(
      eq(userSubscriptions.userId, userId),
      or(
        inArray(userSubscriptions.status, ["past_due", "incomplete"]),
        and(eq(userSubscriptions.status, "active"), eq(userSubscriptions.cancelAtPeriodEnd, false)),
      ),
    ))
    .limit(1);
  if (blockingSubscriptions.length > 0) throw new ConflictError(ACTIVE_SUBSCRIPTION_MESSAGE);

  const emailVerified = user.emailVerified === true;
  const normalizedEmail = user.email.trim().toLowerCase();
  if (emailVerified) {
    await Promise.all([
      tx.delete(mailingListSubscribers).where(sql`lower(${mailingListSubscribers.email}) = ${normalizedEmail}`),
      tx.delete(studioInquiries).where(sql`lower(${studioInquiries.email}) = ${normalizedEmail}`),
      tx.delete(inviteTokens).where(sql`lower(${inviteTokens.email}) = ${normalizedEmail}`),
    ]);
  }
  await deleteVerificationRows(tx, userId, normalizedEmail, emailVerified);
  await deletePgbossPayloads(tx, userId, normalizedEmail, emailVerified);
  await tx.delete(contentAssetGrants).where(eq(contentAssetGrants.grantedByUserId, userId));
  await recordSelfServiceDeletion(tx, user, now);
  await tx.delete(users).where(eq(users.id, userId));
  failedDeletePasswordThrottle.clear(userId);
  return ok({ deleted: true as const, emailKeyedDeleted: emailVerified });
}).catch((error: unknown) => {
  if (error instanceof AppError) return err(error);
  throw error;
});
