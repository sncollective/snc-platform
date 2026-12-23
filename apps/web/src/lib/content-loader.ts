import { CREATOR_ROLE_PERMISSIONS } from "@snc/shared/creator-constants";
import type { CreatorMemberRole, FeedItem, SubscriptionPlan } from "@snc/shared";

import { fetchApiServer, fetchAuthStateServer } from "./api-server.js";
import type { AuthState } from "./auth.js";
import { isFeatureEnabled } from "./config.js";

/** Check whether a content item's media is gated behind a subscription. */
export function isContentLocked(item: FeedItem): boolean {
  return item.visibility === "subscribers" && item.mediaUrl === null && item.body === null;
}

/** Fetch subscription plans for locked content. Returns [] on failure or when subscriptions are disabled. */
export async function fetchLockedContentPlans(
  item: FeedItem,
): Promise<readonly SubscriptionPlan[]> {
  if (!isContentLocked(item) || !isFeatureEnabled("subscription")) return [];
  try {
    const data: { plans: SubscriptionPlan[] } = await fetchApiServer({
      data: `/api/subscriptions/plans?creatorId=${encodeURIComponent(item.creatorId)}`,
    });
    return data.plans;
  } catch {
    // Plans fetch failure is non-fatal — SubscribeCta will show
    // the platform subscription fallback link instead
    return [];
  }
}

/**
 * Check whether the current user can manage the given creator's content.
 *
 * @param authState - Optional pre-fetched auth state to avoid a redundant /api/me call.
 */
export async function resolveCanManage(creatorId: string, authState?: AuthState | null): Promise<boolean> {
  const auth = authState ?? await fetchAuthStateServer();
  const me = auth.user ? { user: auth.user, roles: auth.roles } : null;
  if (!me?.user) return false;
  if (me.roles.includes("admin")) return true;

  let membersRes: { members: Array<{ userId: string; role: string }> };
  try {
    membersRes = await fetchApiServer({
      data: `/api/creators/${encodeURIComponent(creatorId)}/members`,
    });
  } catch {
    // Not a member — can't manage
    return false;
  }
  const membership = membersRes.members.find((m) => m.userId === me.user.id);
  if (membership) {
    const role = membership.role as CreatorMemberRole;
    return CREATOR_ROLE_PERMISSIONS[role].manageContent === true;
  }
  return false;
}
