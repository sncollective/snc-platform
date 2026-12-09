/**
 * Integration test: active sanctions of a chat room against real PostgreSQL.
 *
 * The active-ban rule — a user's newest ban, unless a later ban or unban supersedes
 * it — is expressed as one anti-joined query. A mocked database cannot show that the
 * SQL decides ban / unban / re-ban sequences the way the per-user lookups it replaces
 * did, or that the query count no longer grows with the number of banned users.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";

import type { ModerationAction } from "@snc/shared";

afterEach(() => {
  vi.resetModules();
});

// ── Stable test IDs ──

const PREFIX = "test-sanctions";
const ROOM_ID = `${PREFIX}-room`;
const OTHER_ROOM_ID = `${PREFIX}-other-room`;
const MODERATOR_ID = `${PREFIX}-moderator`;
const BANNED_ID = `${PREFIX}-banned`;
const UNBANNED_ID = `${PREFIX}-unbanned`;
const REBANNED_ID = `${PREFIX}-rebanned`;
const BANNED_TWICE_ID = `${PREFIX}-banned-twice`;
const NEWER_BAN_ID = `${PREFIX}-newer-ban`;
const OLDER_BAN_ID = `${PREFIX}-older-ban`;
const TIMED_OUT_ID = `${PREFIX}-timed-out`;
const EXPIRED_TIMEOUT_ID = `${PREFIX}-expired-timeout`;
const BANNED_ELSEWHERE_ID = `${PREFIX}-banned-elsewhere`;
const USER_IDS = [
  MODERATOR_ID,
  BANNED_ID,
  UNBANNED_ID,
  REBANNED_ID,
  BANNED_TWICE_ID,
  NEWER_BAN_ID,
  OLDER_BAN_ID,
  TIMED_OUT_ID,
  EXPIRED_TIMEOUT_ID,
  BANNED_ELSEWHERE_ID,
];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const T1 = new Date("2026-01-01T00:00:00Z");
const T2 = new Date(T1.getTime() + MINUTE);
const T3 = new Date(T1.getTime() + 2 * MINUTE);

// ── Fixtures ──

const cleanup = async (): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { chatRooms } = await import("../../src/db/schema/chat.schema.js");
  const { users } = await import("../../src/db/schema/user.schema.js");

  // Moderation actions cascade from both the room and the users they name.
  await db
    .delete(chatRooms)
    .where(inArray(chatRooms.id, [ROOM_ID, OTHER_ROOM_ID]));
  await db.delete(users).where(inArray(users.id, USER_IDS));
};

const seedRoomsAndUsers = async (): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { chatRooms } = await import("../../src/db/schema/chat.schema.js");
  const { users } = await import("../../src/db/schema/user.schema.js");

  const now = new Date();
  await db.insert(users).values(
    USER_IDS.map((id) => ({
      id,
      name: id,
      email: `${id}@snc-test.invalid`,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.insert(chatRooms).values([
    { id: ROOM_ID, type: "platform", name: "Sanctions test room" },
    { id: OTHER_ROOM_ID, type: "platform", name: "Other sanctions test room" },
  ]);
};

type SeedRow = {
  target: string;
  action: "ban" | "unban" | "timeout";
  createdAt: Date;
  roomId?: string;
  expiresAt?: Date;
};

const seedActions = async (rows: SeedRow[]): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { chatModerationActions } = await import(
    "../../src/db/schema/chat.schema.js"
  );

  await db.insert(chatModerationActions).values(
    rows.map((row) => ({
      id: randomUUID(),
      roomId: row.roomId ?? ROOM_ID,
      targetUserId: row.target,
      targetUserName: row.target,
      moderatorUserId: MODERATOR_ID,
      moderatorUserName: MODERATOR_ID,
      action: row.action,
      durationSeconds: null,
      reason: null,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt ?? null,
    })),
  );
};

/** Who was sanctioned, how and when — in response order. */
const summary = (sanctions: ModerationAction[]): unknown[] =>
  sanctions.map((sanction) => ({
    targetUserId: sanction.targetUserId,
    action: sanction.action,
    createdAt: sanction.createdAt,
  }));

const banAt = (targetUserId: string, createdAt: Date): unknown => ({
  targetUserId,
  action: "ban",
  createdAt: createdAt.toISOString(),
});

const getActiveSanctions = async (
  roomId: string,
): Promise<ModerationAction[]> => {
  const { getActiveSanctions } = await import(
    "../../src/services/chat-moderation.js"
  );
  const result = await getActiveSanctions(roomId);
  if (!result.ok) throw result.error;
  return result.value;
};

beforeEach(async () => {
  await cleanup();
  await seedRoomsAndUsers();
});
afterAll(cleanup);

// ── Tests ──

describe("getActiveSanctions (real DB)", () => {
  it("returns nothing for a room without sanctions", async () => {
    expect(await getActiveSanctions(ROOM_ID)).toEqual([]);
  });

  it("keeps a ban active only until an unban follows it", async () => {
    await seedActions([
      { target: BANNED_ID, action: "ban", createdAt: T1 },
      { target: UNBANNED_ID, action: "ban", createdAt: T1 },
      { target: UNBANNED_ID, action: "unban", createdAt: T2 },
    ]);

    const sanctions = await getActiveSanctions(ROOM_ID);

    expect(summary(sanctions)).toEqual([banAt(BANNED_ID, T1)]);
  });

  it("returns exactly the newer ban when a user is banned again, whether or not an unban came between", async () => {
    await seedActions([
      { target: REBANNED_ID, action: "ban", createdAt: T1 },
      { target: REBANNED_ID, action: "unban", createdAt: T2 },
      { target: REBANNED_ID, action: "ban", createdAt: T3 },
      { target: BANNED_TWICE_ID, action: "ban", createdAt: T1 },
      { target: BANNED_TWICE_ID, action: "ban", createdAt: T2 },
    ]);

    const sanctions = await getActiveSanctions(ROOM_ID);

    expect(summary(sanctions)).toEqual([
      banAt(REBANNED_ID, T3),
      banAt(BANNED_TWICE_ID, T2),
    ]);
  });

  it("lists bans newest first, ahead of only the timeouts that have not expired", async () => {
    await seedActions([
      { target: OLDER_BAN_ID, action: "ban", createdAt: T1 },
      { target: NEWER_BAN_ID, action: "ban", createdAt: T2 },
      {
        target: TIMED_OUT_ID,
        action: "timeout",
        createdAt: T1,
        expiresAt: new Date(Date.now() + HOUR),
      },
      {
        target: EXPIRED_TIMEOUT_ID,
        action: "timeout",
        createdAt: T1,
        expiresAt: new Date(Date.now() - HOUR),
      },
    ]);

    const sanctions = await getActiveSanctions(ROOM_ID);

    expect(summary(sanctions)).toEqual([
      banAt(NEWER_BAN_ID, T2),
      banAt(OLDER_BAN_ID, T1),
      { targetUserId: TIMED_OUT_ID, action: "timeout", createdAt: T1.toISOString() },
    ]);
  });

  it("lets only the same user's later actions in the same room supersede a ban", async () => {
    await seedActions([
      { target: BANNED_ID, action: "ban", createdAt: T1 },
      // An unban in another room, and another user's unban in this one, change nothing here.
      { target: BANNED_ID, action: "unban", createdAt: T2, roomId: OTHER_ROOM_ID },
      { target: UNBANNED_ID, action: "unban", createdAt: T2 },
      // Nor is a ban placed in another room a sanction of this one.
      {
        target: BANNED_ELSEWHERE_ID,
        action: "ban",
        createdAt: T2,
        roomId: OTHER_ROOM_ID,
      },
    ]);

    const sanctions = await getActiveSanctions(ROOM_ID);

    expect(summary(sanctions)).toEqual([banAt(BANNED_ID, T1)]);
  });

  it("reads bans and timeouts with a fixed number of queries however many users are banned", async () => {
    await seedActions([
      { target: BANNED_ID, action: "ban", createdAt: T1 },
      { target: UNBANNED_ID, action: "ban", createdAt: T1 },
      { target: UNBANNED_ID, action: "unban", createdAt: T2 },
      { target: REBANNED_ID, action: "ban", createdAt: T1 },
      { target: REBANNED_ID, action: "unban", createdAt: T2 },
      { target: REBANNED_ID, action: "ban", createdAt: T3 },
      { target: NEWER_BAN_ID, action: "ban", createdAt: T2 },
    ]);

    const { db } = await import("../../src/db/connection.js");
    const selectSpy = vi.spyOn(db, "select");
    const distinctOnSpy = vi.spyOn(db, "selectDistinctOn");

    const sanctions = await getActiveSanctions(ROOM_ID);

    expect(sanctions.map((sanction) => sanction.targetUserId)).toEqual([
      REBANNED_ID,
      NEWER_BAN_ID,
      BANNED_ID,
    ]);
    // One ban lookup, its superseding-action check and one timeout lookup — not one per user.
    expect(distinctOnSpy).toHaveBeenCalledTimes(1);
    expect(selectSpy).toHaveBeenCalledTimes(2);
  });
});
