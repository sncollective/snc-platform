/**
 * Integration test: invite acceptance against real PostgreSQL.
 *
 * Concurrent calls exercise the conditional update that claims an invite before
 * any creator or membership write. No email is sent by the acceptance path.
 */

import { createHash, randomBytes, randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";

import { db } from "../../src/db/connection.js";
import { inviteTokens } from "../../src/db/schema/invite.schema.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { users } from "../../src/db/schema/user.schema.js";
import { acceptInvite } from "../../src/services/invites.js";

const RUN = randomUUID().slice(0, 8);
const ADMIN_ID = randomUUID();
const OWNER_USER_ID = randomUUID();
const TEAM_USER_ID = randomUUID();
const TEAM_CREATOR_ID = `creator_it_invite_${RUN}`;
const ALL_USER_IDS = [ADMIN_ID, OWNER_USER_ID, TEAM_USER_ID];
const inviteIds: string[] = [];
const createdCreatorIds: string[] = [TEAM_CREATOR_ID];

const insertInvite = async (input: {
  email: string;
  type: "creator_owner" | "team_member";
  payload: Record<string, unknown>;
}): Promise<string> => {
  const id = `invite_it_${randomUUID()}`;
  const rawToken = randomBytes(32).toString("base64url");
  inviteIds.push(id);
  await db.insert(inviteTokens).values({
    id,
    type: input.type,
    email: input.email,
    payload: input.payload,
    tokenHash: createHash("sha256").update(rawToken).digest("hex"),
    expiresAt: new Date(Date.now() + 60_000),
    createdBy: ADMIN_ID,
  });
  return rawToken;
};

beforeAll(async () => {
  const now = new Date();
  await db.insert(users).values([
    { id: ADMIN_ID, name: "Invite admin", email: `invite-admin-${RUN}@example.test`, createdAt: now, updatedAt: now },
    { id: OWNER_USER_ID, name: "Owner invitee", email: `invite-owner-${RUN}@example.test`, createdAt: now, updatedAt: now },
    { id: TEAM_USER_ID, name: "Team invitee", email: `invite-team-${RUN}@example.test`, createdAt: now, updatedAt: now },
  ]);
  await db.insert(creatorProfiles).values({
    id: TEAM_CREATOR_ID,
    displayName: "Invite integration team",
    handle: `invite-team-${RUN}`,
    status: "inactive",
  });
});

afterAll(async () => {
  await db.delete(inviteTokens).where(inArray(inviteTokens.id, inviteIds));
  await db.delete(creatorProfiles).where(inArray(creatorProfiles.id, createdCreatorIds));
  await db.delete(users).where(inArray(users.id, ALL_USER_IDS));
});

describe("acceptInvite atomic claim", () => {
  it("allows one creator_owner acceptance across concurrent and duplicate calls", async () => {
    const rawToken = await insertInvite({
      type: "creator_owner",
      email: `invite-owner-${RUN}@example.test`,
      payload: { displayName: `Invite owner ${RUN}` },
    });

    const results = await Promise.all([
      acceptInvite(rawToken, OWNER_USER_ID),
      acceptInvite(rawToken, OWNER_USER_ID),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const rejected = results.find((result) => !result.ok);
    expect(rejected).toBeDefined();
    if (rejected && !rejected.ok) expect(rejected.error.code).toBe("INVITE_INVALID");

    const accepted = results.find((result) => result.ok);
    expect(accepted).toBeDefined();
    if (!accepted || !accepted.ok) return;
    createdCreatorIds.push(accepted.value.creatorId);

    const profiles = await db
      .select({ id: creatorProfiles.id })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.id, accepted.value.creatorId));
    const memberships = await db
      .select({ creatorId: creatorMembers.creatorId })
      .from(creatorMembers)
      .where(eq(creatorMembers.userId, OWNER_USER_ID));
    expect(profiles).toHaveLength(1);
    expect(memberships).toEqual([{ creatorId: accepted.value.creatorId }]);

    const duplicate = await acceptInvite(rawToken, OWNER_USER_ID);
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.error.code).toBe("INVITE_INVALID");
  });

  it("creates only one membership when two team_member acceptances race", async () => {
    const rawToken = await insertInvite({
      type: "team_member",
      email: `invite-team-${RUN}@example.test`,
      payload: { creatorId: TEAM_CREATOR_ID, role: "editor" },
    });

    const results = await Promise.all([
      acceptInvite(rawToken, TEAM_USER_ID),
      acceptInvite(rawToken, TEAM_USER_ID),
    ]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const rejected = results.find((result) => !result.ok);
    expect(rejected).toBeDefined();
    if (rejected && !rejected.ok) expect(rejected.error.code).toBe("INVITE_INVALID");

    const memberships = await db
      .select({ role: creatorMembers.role })
      .from(creatorMembers)
      .where(eq(creatorMembers.userId, TEAM_USER_ID));
    expect(memberships).toEqual([{ role: "editor" }]);
  });
});
