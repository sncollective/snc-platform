import { and, eq } from "drizzle-orm";

import {
  CREATOR_ROLE_PERMISSIONS,
  ForbiddenError,
} from "@snc/shared";
import type { CreatorMemberRole, CreatorPermission } from "@snc/shared";

import { db } from "../db/connection.js";
import { creatorMembers } from "../db/schema/creator.schema.js";
import { getUserRoles } from "../auth/user-roles.js";
import { rootLogger } from "../logging/logger.js";

/**
 * Get all creator IDs the user is a member of (with roles).
 */
export const getCreatorMemberships = async (
  userId: string,
): Promise<Array<{ creatorId: string; role: CreatorMemberRole }>> => {
  const rows = await db
    .select({ creatorId: creatorMembers.creatorId, role: creatorMembers.role })
    .from(creatorMembers)
    .where(eq(creatorMembers.userId, userId));
  return rows;
};

/**
 * Check whether a user has a specific permission for a creator entity.
 *
 * The platform `admin` role bypasses every check and each bypass is audited: one
 * `creator_authz_admin_bypass` log line carrying only the user, creator and permission ids.
 * No other outcome is logged here. In particular a non-admin `false` result is silent, so
 * the caller chooses the refusal status (403, or 404 where existence must not leak) and logs
 * the request-scoped denial itself.
 *
 * When `userRoles` is prefetched (e.g. the Hono context after `requireAuth`), the
 * `getUserRoles` DB query is skipped. An admin is admitted before any membership lookup.
 */
export const checkCreatorPermission = async (
  userId: string,
  creatorId: string,
  permission: CreatorPermission,
  userRoles?: string[],
): Promise<boolean> => {
  const roles = userRoles ?? await getUserRoles(userId);
  if (roles.includes("admin")) {
    rootLogger.info(
      {
        event: "creator_authz_admin_bypass",
        userId,
        creatorId,
        permission,
      },
      "Creator permission granted by admin bypass",
    );
    return true;
  }

  const rows = await db
    .select({ role: creatorMembers.role })
    .from(creatorMembers)
    .where(
      and(
        eq(creatorMembers.userId, userId),
        eq(creatorMembers.creatorId, creatorId),
      ),
    );

  if (rows.length === 0) return false;
  const role = rows[0]!.role;
  return CREATOR_ROLE_PERMISSIONS[role][permission] === true;
};

/**
 * Throw ForbiddenError if the user does not have the given permission.
 */
export const requireCreatorPermission = async (
  userId: string,
  creatorId: string,
  permission: CreatorPermission,
  userRoles?: string[],
): Promise<void> => {
  const allowed = await checkCreatorPermission(
    userId,
    creatorId,
    permission,
    userRoles,
  );
  if (!allowed) {
    rootLogger.warn(
      {
        event: "creator_authz_denial",
        userId,
        creatorId,
        permission,
      },
      "Creator permission denied",
    );
    throw new ForbiddenError("Insufficient permissions");
  }
};
