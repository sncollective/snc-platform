/**
 * Integration test: GET /api/admin/users search (`q`) and cursor pagination
 * against real PostgreSQL.
 *
 * Verifies case-insensitive `ILIKE` matching on `name` and `email`, literal
 * escaping of `%`, `_`, and `\` metacharacters, whitespace-only no-op behavior,
 * cursor pagination composition, validation bounds, and admin authorization.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { inArray } from "drizzle-orm";
import { Hono } from "hono";

import type { AdminUsersResponse } from "@snc/shared";

import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import { userRoles, users } from "../../src/db/schema/user.schema.js";
import { errorHandler } from "../../src/middleware/error-handler.js";
import { adminRoutes } from "../../src/routes/admin.routes.js";

const RUN_TAG = `admsrch-${randomUUID().slice(0, 8)}`;

const ADMIN_ID = randomUUID();
const MEMBER_ID = randomUUID();
const ALPHA_ID = randomUUID();
const BRAVO_ID = randomUUID();
const CHARLIE_ID = randomUUID();
const EMAIL_ONLY_ID = randomUUID();
const PERCENT_ID = randomUUID();
const UNDERSCORE_ID = randomUUID();
const BACKSLASH_ID = randomUUID();
const PLAIN_SIMILAR_ID = randomUUID();

const ALL_USER_IDS = [
  ADMIN_ID,
  MEMBER_ID,
  ALPHA_ID,
  BRAVO_ID,
  CHARLIE_ID,
  EMAIL_ONLY_ID,
  PERCENT_ID,
  UNDERSCORE_ID,
  BACKSLASH_ID,
  PLAIN_SIMILAR_ID,
];

const SEARCH_TAG_USER_IDS_DESC = [
  PLAIN_SIMILAR_ID,
  BACKSLASH_ID,
  UNDERSCORE_ID,
  PERCENT_ID,
  EMAIL_ONLY_ID,
  CHARLIE_ID,
  BRAVO_ID,
  ALPHA_ID,
];

const app = new Hono();
app.onError(errorHandler);
app.route("/api/admin", adminRoutes);

const signInAs = (userId: string | null): void => {
  const now = new Date();
  const spy = vi.spyOn(auth.api, "getSession");
  if (userId === null) {
    spy.mockResolvedValue(
      null as unknown as Awaited<ReturnType<typeof auth.api.getSession>>,
    );
    return;
  }
  spy.mockResolvedValue({
    user: {
      id: userId,
      name: "Admin search test actor",
      email: `actor-${userId}@example.test`,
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

const fetchUsers = async (params: Record<string, string> = {}): Promise<Response> => {
  const qs = new URLSearchParams(params).toString();
  const path = qs ? `/api/admin/users?${qs}` : "/api/admin/users";
  return app.request(path, { method: "GET" });
};

beforeAll(async () => {
  // Use well-spaced future timestamps so keyset ordering across seeded rows is deterministic.
  const baseMs = Date.UTC(2035, 0, 1, 0, 0, 0);
  const ts = (offsetMinutes: number): Date => new Date(baseMs + offsetMinutes * 60_000);

  await db.insert(users).values([
    {
      id: ADMIN_ID,
      name: "Admin Operator",
      email: `admin-op-${randomUUID().slice(0, 8)}@example.test`,
      emailVerified: true,
      createdAt: ts(1),
      updatedAt: ts(1),
    },
    {
      id: MEMBER_ID,
      name: "Regular Member",
      email: `member-op-${randomUUID().slice(0, 8)}@example.test`,
      emailVerified: true,
      createdAt: ts(2),
      updatedAt: ts(2),
    },
    {
      id: ALPHA_ID,
      name: `Alpha ${RUN_TAG} One`,
      email: `one-${RUN_TAG}@example.test`,
      emailVerified: true,
      createdAt: ts(10),
      updatedAt: ts(10),
    },
    {
      id: BRAVO_ID,
      name: `Bravo ${RUN_TAG} Two`,
      email: `two-${RUN_TAG}@example.test`,
      emailVerified: true,
      createdAt: ts(20),
      updatedAt: ts(20),
    },
    {
      id: CHARLIE_ID,
      name: `Charlie ${RUN_TAG} Three`,
      email: `three-${RUN_TAG}@example.test`,
      emailVerified: true,
      createdAt: ts(30),
      updatedAt: ts(30),
    },
    {
      id: EMAIL_ONLY_ID,
      name: "Unrelated Display Name",
      email: `EmailHit-${RUN_TAG}@example.test`,
      emailVerified: true,
      createdAt: ts(40),
      updatedAt: ts(40),
    },
    {
      id: PERCENT_ID,
      name: `50% Off ${RUN_TAG}`,
      email: `percent-${RUN_TAG}@example.test`,
      emailVerified: true,
      createdAt: ts(50),
      updatedAt: ts(50),
    },
    {
      id: UNDERSCORE_ID,
      name: `under_score ${RUN_TAG}`,
      email: `underscore-${RUN_TAG}@example.test`,
      emailVerified: true,
      createdAt: ts(60),
      updatedAt: ts(60),
    },
    {
      id: BACKSLASH_ID,
      name: `back\\slash ${RUN_TAG}`,
      email: `backslash-${RUN_TAG}@example.test`,
      emailVerified: true,
      createdAt: ts(70),
      updatedAt: ts(70),
    },
    {
      id: PLAIN_SIMILAR_ID,
      name: `50X Off ${RUN_TAG} underXscore ${RUN_TAG} backXslash ${RUN_TAG}`,
      email: `plain-${RUN_TAG}@example.test`,
      emailVerified: true,
      createdAt: ts(80),
      updatedAt: ts(80),
    },
  ]);

  await db.insert(userRoles).values({ userId: ADMIN_ID, role: "admin" });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  // user_roles rows cascade on user deletion.
  await db.delete(users).where(inArray(users.id, ALL_USER_IDS));
});

describe("GET /api/admin/users search (real DB)", () => {
  it("matches name case-insensitively and trims surrounding whitespace", async () => {
    signInAs(ADMIN_ID);

    const res = await fetchUsers({ q: `  ALPHA ${RUN_TAG.toUpperCase()}  ` });
    expect(res.status).toBe(200);

    const body = (await res.json()) as AdminUsersResponse;
    expect(body.items.map((u) => u.id)).toEqual([ALPHA_ID]);
    expect(body.nextCursor).toBeNull();
  });

  it("matches email case-insensitively even when name does not match", async () => {
    signInAs(ADMIN_ID);

    const res = await fetchUsers({ q: `emailhit-${RUN_TAG.toUpperCase()}@EXAMPLE.TEST` });
    expect(res.status).toBe(200);

    const body = (await res.json()) as AdminUsersResponse;
    expect(body.items.map((u) => u.id)).toEqual([EMAIL_ONLY_ID]);
    expect(body.nextCursor).toBeNull();
  });

  it("escapes %, _, and \\ so LIKE metacharacters match literally", async () => {
    signInAs(ADMIN_ID);

    const percentRes = await fetchUsers({ q: `50% Off ${RUN_TAG}` });
    expect(percentRes.status).toBe(200);
    const percentBody = (await percentRes.json()) as AdminUsersResponse;
    expect(percentBody.items.map((u) => u.id)).toEqual([PERCENT_ID]);

    const underscoreRes = await fetchUsers({ q: `under_score ${RUN_TAG}` });
    expect(underscoreRes.status).toBe(200);
    const underscoreBody = (await underscoreRes.json()) as AdminUsersResponse;
    expect(underscoreBody.items.map((u) => u.id)).toEqual([UNDERSCORE_ID]);

    const backslashRes = await fetchUsers({ q: `back\\slash ${RUN_TAG}` });
    expect(backslashRes.status).toBe(200);
    const backslashBody = (await backslashRes.json()) as AdminUsersResponse;
    expect(backslashBody.items.map((u) => u.id)).toEqual([BACKSLASH_ID]);
  });

  it("treats whitespace-only q as an unfiltered query", async () => {
    signInAs(ADMIN_ID);

    const [unfilteredRes, whitespaceRes] = await Promise.all([
      fetchUsers({ limit: "5" }),
      fetchUsers({ limit: "5", q: "   \t  " }),
    ]);

    expect(unfilteredRes.status).toBe(200);
    expect(whitespaceRes.status).toBe(200);

    const unfiltered = (await unfilteredRes.json()) as AdminUsersResponse;
    const whitespace = (await whitespaceRes.json()) as AdminUsersResponse;

    expect(whitespace.items.map((u) => u.id)).toEqual(unfiltered.items.map((u) => u.id));
    expect(whitespace.nextCursor).toBe(unfiltered.nextCursor);
  });

  it("returns an empty page when no users match q", async () => {
    signInAs(ADMIN_ID);

    const res = await fetchUsers({ q: `no-such-user-${RUN_TAG}` });
    expect(res.status).toBe(200);

    const body = (await res.json()) as AdminUsersResponse;
    expect(body).toEqual({ items: [], nextCursor: null });
  });

  it("composes q with keyset cursor pagination in descending createdAt order without duplicates", async () => {
    signInAs(ADMIN_ID);

    const collectedIds: string[] = [];
    let cursor: string | null = null;
    let pageCount = 0;

    do {
      const params: Record<string, string> = { limit: "3", q: RUN_TAG };
      if (cursor) params.cursor = cursor;

      const res = await fetchUsers(params);
      expect(res.status).toBe(200);

      const page = (await res.json()) as AdminUsersResponse;
      expect(page.items.length).toBeLessThanOrEqual(3);
      collectedIds.push(...page.items.map((u) => u.id));
      cursor = page.nextCursor;
      pageCount++;
    } while (cursor !== null && pageCount < 10);

    expect(cursor).toBeNull();
    expect(pageCount).toBe(3); // 3 + 3 + 2 = 8 seeded tagged users
    expect(collectedIds).toEqual(SEARCH_TAG_USER_IDS_DESC);
  });

  it("rejects queries longer than 254 characters and enforces admin authz", async () => {
    signInAs(ADMIN_ID);
    const tooLongRes = await fetchUsers({ q: "a".repeat(255) });
    expect(tooLongRes.status).toBe(400);

    signInAs(MEMBER_ID);
    const nonAdminRes = await fetchUsers({ q: RUN_TAG });
    expect(nonAdminRes.status).toBe(403);

    signInAs(null);
    const unauthRes = await fetchUsers({ q: RUN_TAG });
    expect(unauthRes.status).toBe(401);
  });
});
