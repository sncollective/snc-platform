import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { Hono } from "hono";

import type { CreatorMemberRole } from "@snc/shared";

import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import { creatorMembers, creatorProfiles } from "../../src/db/schema/creator.schema.js";
import { users } from "../../src/db/schema/user.schema.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { creatorMemberRoutes } from "../../src/routes/creator-members.routes.js";

// The last-owner guards of the creator member routes against real PostgreSQL:
// a creator keeps an owner through any role change or removal, and an owner
// can hand the role over once someone else holds it. Only the Better Auth
// session lookup is replaced, to choose who is calling.

const ownerId = randomUUID();
const otherMemberId = randomUUID();
const creatorId = randomUUID();

const signInAs = (userId: string): void => {
  const now = new Date();
  vi.spyOn(auth.api, "getSession").mockResolvedValue({
    user: {
      id: userId,
      name: "Last-owner test user",
      email: `last-owner-${userId}@example.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: randomUUID(),
      userId,
      token: randomUUID(),
      expiresAt: new Date(now.getTime() + 60_000),
      createdAt: now,
      updatedAt: now,
    },
  } as unknown as Awaited<ReturnType<typeof auth.api.getSession>>);
};

const app = new Hono();
app.onError(errorHandler);
app.route("/api/creators", creatorMemberRoutes);

const memberPath = (userId: string): string =>
  `/api/creators/${creatorId}/members/${userId}`;

const setRole = (
  userId: string,
  role: CreatorMemberRole,
): Response | Promise<Response> =>
  app.request(memberPath(userId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });

/** Role stored for the user in this creator's team. */
const roleOf = async (userId: string): Promise<CreatorMemberRole | undefined> => {
  const [row] = await db
    .select({ role: creatorMembers.role })
    .from(creatorMembers)
    .where(eq(creatorMembers.userId, userId));
  return row?.role;
};

beforeAll(async () => {
  const now = new Date();
  await db.insert(users).values(
    [ownerId, otherMemberId].map((id) => ({
      id,
      name: "Last-owner test user",
      email: `last-owner-${id}@example.test`,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db
    .insert(creatorProfiles)
    .values({ id: creatorId, displayName: "Last-owner test creator" });
  await db.insert(creatorMembers).values([
    { creatorId, userId: ownerId, role: "owner" },
    { creatorId, userId: otherMemberId, role: "viewer" },
  ]);
});

beforeEach(async () => {
  // Every case starts from one owner and one viewer.
  await Promise.all([
    db
      .update(creatorMembers)
      .set({ role: "owner" })
      .where(eq(creatorMembers.userId, ownerId)),
    db
      .update(creatorMembers)
      .set({ role: "viewer" })
      .where(eq(creatorMembers.userId, otherMemberId)),
  ]);
});

afterAll(async () => {
  // Member rows cascade from the profile.
  await db.delete(creatorProfiles).where(eq(creatorProfiles.id, creatorId));
  await db.delete(users).where(inArray(users.id, [ownerId, otherMemberId]));
});

describe("creator member routes keep an owner (real DB)", () => {
  it("refuses to demote the only owner and leaves the role as it was", async () => {
    signInAs(ownerId);

    const res = await setRole(ownerId, "editor");

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Cannot demote the last owner of a creator",
      },
    });
    expect(await roleOf(ownerId)).toBe("owner");
  });

  it("lets an owner step down once another member is an owner", async () => {
    signInAs(ownerId);
    const promoted = await setRole(otherMemberId, "owner");
    expect(promoted.status).toBe(200);

    const res = await setRole(ownerId, "editor");

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      members: expect.arrayContaining([
        expect.objectContaining({ userId: ownerId, role: "editor" }),
        expect.objectContaining({ userId: otherMemberId, role: "owner" }),
      ]),
    });
    expect(await roleOf(ownerId)).toBe("editor");
    expect(await roleOf(otherMemberId)).toBe("owner");
  });

  it("still refuses to remove the only owner", async () => {
    signInAs(ownerId);

    const res = await app.request(memberPath(ownerId), { method: "DELETE" });

    expect(res.status).toBe(400);
    expect(await roleOf(ownerId)).toBe("owner");
  });
});
