/**
 * Integration test: batched inbox notifications against real PostgreSQL.
 *
 * `createNotifications` promises that a failed batch stores nothing. That is a property
 * of the single INSERT it issues, so it is shown with a real foreign-key violation
 * instead of a mocked insert.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

afterEach(() => {
  vi.resetModules();
});

// ── Stable test IDs ──

const USER_ID = "test-inbox-batch-user";
/** Never created: naming it in a batch must trip the foreign key on `inbox_notifications`. */
const MISSING_USER_ID = "test-inbox-batch-nobody";

const seedUser = async (): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { users } = await import("../../src/db/schema/user.schema.js");

  const now = new Date();
  await db.insert(users).values({
    id: USER_ID,
    name: USER_ID,
    email: `${USER_ID}@snc-test.invalid`,
    createdAt: now,
    updatedAt: now,
  });
};

const cleanup = async (): Promise<void> => {
  const { db } = await import("../../src/db/connection.js");
  const { users } = await import("../../src/db/schema/user.schema.js");

  // Inbox notifications cascade from their recipient.
  await db.delete(users).where(eq(users.id, USER_ID));
};

beforeEach(async () => {
  await cleanup();
  await seedUser();
});
afterAll(cleanup);

// ── Tests ──

describe("createNotifications (real DB)", () => {
  it("stores none of the batch when one notification names an unknown user", async () => {
    const { db } = await import("../../src/db/connection.js");
    const { inboxNotifications } = await import(
      "../../src/db/schema/notification-inbox.schema.js"
    );
    const { createNotifications } = await import(
      "../../src/services/notification-inbox.js"
    );
    const notification = {
      type: "go_live",
      title: "Stream is live!",
      body: "Creator is streaming",
    } as const;

    // Drizzle wraps the driver's error; its cause carries the SQLSTATE.
    await expect(
      createNotifications([
        { userId: USER_ID, ...notification },
        { userId: MISSING_USER_ID, ...notification },
      ]),
    ).rejects.toMatchObject({ cause: { code: "23503" } });

    const stored = await db
      .select({ id: inboxNotifications.id })
      .from(inboxNotifications)
      .where(eq(inboxNotifications.userId, USER_ID));
    expect(stored).toEqual([]);
  });
});
