import { randomUUID } from "node:crypto";

import { and, eq, desc, lt, gt, notExists } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { ok, err, NotFoundError, ForbiddenError } from "@snc/shared";
import type { Result, ModerationAction, AppError } from "@snc/shared";

import { db } from "../db/connection.js";
import { chatRooms, chatModerationActions } from "../db/schema/chat.schema.js";
import { users } from "../db/schema/user.schema.js";
import { canModerateRoom, isUserBanned } from "./chat-moderation-auth.js";
import { rootLogger } from "../logging/logger.js";

// ── Constants ──

const DEFAULT_HISTORY_LIMIT = 50;

// ── Private Helpers ──

/**
 * The audit table under a second name, so a ban can be compared with the unbans
 * that follow it.
 */
const laterUnban = alias(chatModerationActions, "later_unban");

const toModerationActionResponse = (
  row: typeof chatModerationActions.$inferSelect,
): ModerationAction => ({
  id: row.id,
  roomId: row.roomId,
  targetUserId: row.targetUserId,
  targetUserName: row.targetUserName,
  moderatorUserId: row.moderatorUserId,
  moderatorUserName: row.moderatorUserName,
  action: row.action as ModerationAction["action"],
  durationSeconds: row.durationSeconds,
  reason: row.reason,
  createdAt: row.createdAt.toISOString(),
  expiresAt: row.expiresAt?.toISOString() ?? null,
});

// ── Public API ──

/**
 * Time out a user in a room. Creates an audit record and returns the action.
 *
 * @throws {ForbiddenError} If moderator lacks authority or attempts to timeout themselves.
 */
export const timeoutUser = async (opts: {
  roomId: string;
  targetUserId: string;
  moderatorUserId: string;
  moderatorUserName: string;
  durationSeconds: number;
  reason?: string;
}): Promise<Result<ModerationAction, AppError>> => {
  if (opts.targetUserId === opts.moderatorUserId) {
    return err(new ForbiddenError("You cannot timeout yourself"));
  }

  const authResult = await canModerateRoom(opts.moderatorUserId, opts.roomId);
  if (!authResult.ok) return authResult;

  // Resolve target user name
  const [targetUser] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, opts.targetUserId));

  if (!targetUser) {
    return err(new NotFoundError("Target user not found"));
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + opts.durationSeconds * 1000);

  const [created] = await db
    .insert(chatModerationActions)
    .values({
      id: randomUUID(),
      roomId: opts.roomId,
      targetUserId: opts.targetUserId,
      targetUserName: targetUser.name,
      moderatorUserId: opts.moderatorUserId,
      moderatorUserName: opts.moderatorUserName,
      action: "timeout",
      durationSeconds: opts.durationSeconds,
      reason: opts.reason ?? null,
      expiresAt,
    })
    .returning();

  rootLogger.info(
    {
      event: "chat_user_timed_out",
      roomId: opts.roomId,
      moderatorUserId: opts.moderatorUserId,
      targetUserId: opts.targetUserId,
      durationSeconds: opts.durationSeconds,
    },
    "Chat user timed out",
  );

  return ok(toModerationActionResponse(created!));
};

/**
 * Ban a user from a room. Creates an audit record and returns the action.
 * Idempotent — returns existing active ban if the user is already banned.
 *
 * @throws {ForbiddenError} If moderator lacks authority or attempts to ban themselves.
 */
export const banUser = async (opts: {
  roomId: string;
  targetUserId: string;
  moderatorUserId: string;
  moderatorUserName: string;
  reason?: string;
}): Promise<Result<ModerationAction, AppError>> => {
  if (opts.targetUserId === opts.moderatorUserId) {
    return err(new ForbiddenError("You cannot ban yourself"));
  }

  const authResult = await canModerateRoom(opts.moderatorUserId, opts.roomId);
  if (!authResult.ok) return authResult;

  // Check if already banned — return existing ban action if so
  const alreadyBanned = await isUserBanned(opts.targetUserId, opts.roomId);
  if (alreadyBanned) {
    const [existingBan] = await db
      .select()
      .from(chatModerationActions)
      .where(
        and(
          eq(chatModerationActions.targetUserId, opts.targetUserId),
          eq(chatModerationActions.roomId, opts.roomId),
          eq(chatModerationActions.action, "ban"),
        ),
      )
      .orderBy(desc(chatModerationActions.createdAt))
      .limit(1);

    if (existingBan) {
      return ok(toModerationActionResponse(existingBan));
    }
  }

  // Resolve target user name
  const [targetUser] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, opts.targetUserId));

  if (!targetUser) {
    return err(new NotFoundError("Target user not found"));
  }

  const [created] = await db
    .insert(chatModerationActions)
    .values({
      id: randomUUID(),
      roomId: opts.roomId,
      targetUserId: opts.targetUserId,
      targetUserName: targetUser.name,
      moderatorUserId: opts.moderatorUserId,
      moderatorUserName: opts.moderatorUserName,
      action: "ban",
      durationSeconds: null,
      reason: opts.reason ?? null,
      expiresAt: null,
    })
    .returning();

  rootLogger.info(
    {
      event: "chat_user_banned",
      roomId: opts.roomId,
      moderatorUserId: opts.moderatorUserId,
      targetUserId: opts.targetUserId,
    },
    "Chat user banned",
  );

  return ok(toModerationActionResponse(created!));
};

/**
 * Unban a user from a room. Creates an audit record and returns the action.
 *
 * @throws {ForbiddenError} If moderator lacks authority.
 * @throws {NotFoundError} If user is not currently banned.
 */
export const unbanUser = async (opts: {
  roomId: string;
  targetUserId: string;
  moderatorUserId: string;
  moderatorUserName: string;
}): Promise<Result<ModerationAction, AppError>> => {
  const authResult = await canModerateRoom(opts.moderatorUserId, opts.roomId);
  if (!authResult.ok) return authResult;

  const banned = await isUserBanned(opts.targetUserId, opts.roomId);
  if (!banned) {
    return err(new NotFoundError("User is not currently banned"));
  }

  // Resolve target user name
  const [targetUser] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, opts.targetUserId));

  if (!targetUser) {
    return err(new NotFoundError("Target user not found"));
  }

  const [created] = await db
    .insert(chatModerationActions)
    .values({
      id: randomUUID(),
      roomId: opts.roomId,
      targetUserId: opts.targetUserId,
      targetUserName: targetUser.name,
      moderatorUserId: opts.moderatorUserId,
      moderatorUserName: opts.moderatorUserName,
      action: "unban",
      durationSeconds: null,
      reason: null,
      expiresAt: null,
    })
    .returning();

  rootLogger.info(
    {
      event: "chat_user_unbanned",
      roomId: opts.roomId,
      moderatorUserId: opts.moderatorUserId,
      targetUserId: opts.targetUserId,
    },
    "Chat user unbanned",
  );

  return ok(toModerationActionResponse(created!));
};

/**
 * Set slow mode for a room. Updates the room's slowModeSeconds column.
 * Pass 0 to disable.
 *
 * @throws {ForbiddenError} If moderator lacks authority.
 */
export const setSlowMode = async (opts: {
  roomId: string;
  moderatorUserId: string;
  seconds: number;
}): Promise<Result<{ seconds: number }, AppError>> => {
  const authResult = await canModerateRoom(opts.moderatorUserId, opts.roomId);
  if (!authResult.ok) return authResult;

  await db
    .update(chatRooms)
    .set({ slowModeSeconds: opts.seconds })
    .where(eq(chatRooms.id, opts.roomId));

  rootLogger.info(
    {
      event: "chat_slow_mode_updated",
      roomId: opts.roomId,
      moderatorUserId: opts.moderatorUserId,
      seconds: opts.seconds,
    },
    "Chat slow mode updated",
  );

  return ok({ seconds: opts.seconds });
};

/**
 * Get moderation action history for a room, cursor-paginated by createdAt.
 */
export const getModerationHistory = async (opts: {
  roomId: string;
  before?: string;
  limit?: number;
}): Promise<Result<{ actions: ModerationAction[]; hasMore: boolean }, AppError>> => {
  const limit = opts.limit ?? DEFAULT_HISTORY_LIMIT;

  const conditions = [eq(chatModerationActions.roomId, opts.roomId)];
  if (opts.before) {
    conditions.push(lt(chatModerationActions.createdAt, new Date(opts.before)));
  }

  const rows = await db
    .select()
    .from(chatModerationActions)
    .where(and(...conditions))
    .orderBy(desc(chatModerationActions.createdAt))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  const actions = rows.slice(0, limit).map(toModerationActionResponse);

  return ok({ actions, hasMore });
};

/**
 * Get the active bans and timeouts for a room: bans first, newest first.
 *
 * A user's newest ban stays active until an unban follows it, so banning again —
 * after an unban or not — yields exactly the newer ban. A timeout stays active until
 * it expires. Each set is read with one query whatever the number of users, and both
 * queries run concurrently. Returns `ok` with the sanctions; database failures throw.
 */
export const getActiveSanctions = async (
  roomId: string,
): Promise<Result<ModerationAction[], AppError>> => {
  const now = new Date();

  const [activeBans, activeTimeouts] = await Promise.all([
    // One row per user — their newest ban — kept only when no unban follows it.
    db
      .selectDistinctOn([chatModerationActions.targetUserId])
      .from(chatModerationActions)
      .where(
        and(
          eq(chatModerationActions.roomId, roomId),
          eq(chatModerationActions.action, "ban"),
          notExists(
            db
              .select({ id: laterUnban.id })
              .from(laterUnban)
              .where(
                and(
                  eq(laterUnban.roomId, chatModerationActions.roomId),
                  eq(laterUnban.targetUserId, chatModerationActions.targetUserId),
                  eq(laterUnban.action, "unban"),
                  gt(laterUnban.createdAt, chatModerationActions.createdAt),
                ),
              ),
          ),
        ),
      )
      // DISTINCT ON requires its column first; the response order is restored below.
      .orderBy(chatModerationActions.targetUserId, desc(chatModerationActions.createdAt)),
    db
      .select()
      .from(chatModerationActions)
      .where(
        and(
          eq(chatModerationActions.roomId, roomId),
          eq(chatModerationActions.action, "timeout"),
          gt(chatModerationActions.expiresAt, now),
        ),
      ),
  ]);

  // Array.prototype.sort is stable, so bans sharing a timestamp keep their query order.
  activeBans.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  const allActive = [...activeBans, ...activeTimeouts].map(
    toModerationActionResponse,
  );

  return ok(allActive);
};
