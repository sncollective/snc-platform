/**
 * Integration test: the admin mailing-list endpoints against the real dev PostgreSQL.
 *
 * Covers the role-refusal matrix with real sessions (unauthenticated 401, member 403,
 * stakeholder 403, admin 200), list counts and keyset pagination, the active-only CSV export
 * with its headers, formula neutralization and a working unsubscribe link per row, admin
 * unsubscribe, and erasure with its cascade.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";

import { PRIVACY_POLICY_VERSION } from "@snc/shared";

import { auth } from "../../src/auth/auth.js";
import { db } from "../../src/db/connection.js";
import {
  mailingListConsentEvents,
  mailingListSubscribers,
} from "../../src/db/schema/mailing-list.schema.js";
import { userRoles, users } from "../../src/db/schema/user.schema.js";
import { verifyUnsubscribeToken } from "../../src/lib/unsubscribe-token.js";
import { config } from "../../src/config.js";

// ── Stable test IDs ──

const RUN = randomUUID();
const PREFIX = `ml-admin-it-${RUN.slice(0, 8)}`;
const ADMIN_ID = randomUUID();
const STAKEHOLDER_ID = randomUUID();
const MEMBER_ID = randomUUID();
const USER_IDS = [ADMIN_ID, STAKEHOLDER_ID, MEMBER_ID];
const emailOf = (local: string): string => `${PREFIX}-${local}@example.test`;
const BASE = "/api/admin/mailing-list";

// ── App under test ──

const { app } = await import("../../src/app.js");

// ── Sessions ──

const signInAs = (userId: string | null): void => {
  const now = new Date();
  const session = vi.spyOn(auth.api, "getSession");
  if (userId === null) {
    session.mockResolvedValue(null as unknown as Awaited<ReturnType<typeof auth.api.getSession>>);
    return;
  }
  session.mockResolvedValue({
    user: {
      id: userId,
      name: `Mailing-list admin ${userId}`,
      email: `ml-admin-user-${userId}@example.test`,
      emailVerified: true,
      image: null,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: randomUUID(), userId, token: randomUUID(),
      expiresAt: new Date(now.getTime() + 60_000), createdAt: now, updatedAt: now,
    },
  } as unknown as Awaited<ReturnType<typeof auth.api.getSession>>);
};

// ── Fixtures ──

type SubscriberRow = typeof mailingListSubscribers.$inferSelect;

const subscriberValues = (overrides: Partial<SubscriberRow> = {}): SubscriberRow => ({
  id: randomUUID(),
  email: emailOf(randomUUID()),
  name: "Jane Listener",
  status: "pending",
  confirmedAt: null,
  unsubscribedAt: null,
  lastConfirmationSentAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const active = (overrides: Partial<SubscriberRow> = {}): SubscriberRow =>
  subscriberValues({ status: "active", confirmedAt: new Date(), ...overrides });

const unsubscribed = (overrides: Partial<SubscriberRow> = {}): SubscriberRow =>
  subscriberValues({ status: "unsubscribed", confirmedAt: new Date(), unsubscribedAt: new Date(), ...overrides });

const withEvent = async (subscriberId: string, eventType: "requested" | "confirmed" = "requested") =>
  db.insert(mailingListConsentEvents).values({
    id: randomUUID(),
    subscriberId,
    eventType,
    policyVersion: PRIVACY_POLICY_VERSION,
    consentTextVersion: eventType === "confirmed" ? "mailing-list-v1" : null,
    source: eventType === "confirmed" ? "email_confirm" : "web_subscribe",
  });

const eventsOf = async (subscriberId: string) =>
  db
    .select({ eventType: mailingListConsentEvents.eventType, source: mailingListConsentEvents.source })
    .from(mailingListConsentEvents)
    .where(eq(mailingListConsentEvents.subscriberId, subscriberId));

/**
 * Every subscriber this file creates. The run prefix is unique, and is matched wherever it
 * sits in the address: the CSV fixture leads its address with `+`, which an anchored pattern
 * leaves behind as an `active` row on every run.
 */
const OUR_SUBSCRIBERS = sql`email LIKE ${`%${PREFIX}-%`}`;

const cleanup = async (): Promise<void> => {
  await db.delete(mailingListSubscribers).where(OUR_SUBSCRIBERS);
  await db.delete(users).where(inArray(users.id, USER_IDS));
};

beforeAll(async () => {
  await cleanup();
  const now = new Date();
  await db.insert(users).values(USER_IDS.map((id) => ({
    id,
    name: `Mailing-list admin ${id}`,
    email: `ml-admin-user-${id}@example.test`,
    createdAt: now,
    updatedAt: now,
  })));
  await db.insert(userRoles).values([
    { userId: ADMIN_ID, role: "admin" },
    { userId: STAKEHOLDER_ID, role: "stakeholder" },
  ]);
});

beforeEach(async () => {
  await db.delete(mailingListSubscribers).where(OUR_SUBSCRIBERS);
  signInAs(null);
});

afterAll(async () => {
  await cleanup();
  vi.restoreAllMocks();
});

// ── Request helpers ──

const list = (query = "") => app.request(`${BASE}${query}`);
const exportCsv = () => app.request(`${BASE}/export`);
const unsubscribe = (id: string) => app.request(`${BASE}/${id}/unsubscribe`, { method: "POST" });
const remove = (id: string) => app.request(`${BASE}/${id}`, { method: "DELETE" });

/** The admin routes, each as a request that must be refused without the admin role. */
const ADMIN_REQUESTS: ReadonlyArray<[string, () => Promise<Response>]> = [
  ["GET list", async () => list()],
  ["GET export", async () => exportCsv()],
  ["POST unsubscribe", async () => unsubscribe(randomUUID())],
  ["DELETE", async () => remove(randomUUID())],
];

/** Split one CSV record into fields per RFC 4180. */
const csvFields = (record: string): string[] => {
  const fields: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < record.length; i++) {
    const char = record[i]!;
    if (quoted) {
      if (char === '"') {
        if (record[i + 1] === '"') { current += '"'; i++; } else quoted = false;
      } else current += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { fields.push(current); current = ""; }
    else current += char;
  }
  fields.push(current);
  return fields;
};

// ── Tests ──

describe("role refusal (real sessions)", () => {
  it("answers 401 on every admin route without a session", async () => {
    for (const [name, request] of ADMIN_REQUESTS) {
      const res = await request();

      expect(res.status, name).toBe(401);
      expect(await res.json(), name).toMatchObject({ error: { code: "UNAUTHORIZED" } });
    }
  });

  it.each([
    ["a member with no role", MEMBER_ID],
    ["a stakeholder", STAKEHOLDER_ID],
  ])("answers 403 on every admin route for %s", async (_name, userId) => {
    signInAs(userId);
    for (const [name, request] of ADMIN_REQUESTS) {
      const res = await request();

      expect(res.status, name).toBe(403);
      expect(await res.json(), name).toMatchObject({ error: { code: "FORBIDDEN" } });
    }
  });

  it("answers 200 on every admin route for an administrator", async () => {
    signInAs(ADMIN_ID);
    const [seeded] = await db.insert(mailingListSubscribers).values(active()).returning();

    const statuses: Array<[string, number]> = [];
    statuses.push(["GET list", (await list()).status]);
    statuses.push(["GET export", (await exportCsv()).status]);
    statuses.push(["POST unsubscribe", (await unsubscribe(seeded!.id)).status]);
    statuses.push(["DELETE", (await remove(seeded!.id)).status]);

    expect(statuses.filter(([, status]) => status !== 200)).toEqual([]);
  });
});

describe("GET /api/admin/mailing-list (real DB)", () => {
  /** Status counts straight from the table, to compare against the API's own. */
  const countsFromDb = async (): Promise<Record<string, number>> => {
    const rows = await db
      .select({ status: mailingListSubscribers.status, count: sql<number>`count(*)::int` })
      .from(mailingListSubscribers)
      .groupBy(mailingListSubscribers.status);
    const counts = { active: 0, pending: 0, unsubscribed: 0, total: 0 };
    for (const row of rows) {
      counts[row.status] = row.count;
      counts.total += row.count;
    }
    return counts;
  };

  it("returns only the filtered status, with counts over the whole list whatever the filter", async () => {
    signInAs(ADMIN_ID);
    const a = active();
    const b = active({ name: "Second Active" });
    const p = subscriberValues();
    const u = unsubscribed();
    await db.insert(mailingListSubscribers).values([a, b, p, u]);

    const res = await list("?status=active");

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const page = (await res.json()) as {
      items: Array<{ id: string; status: string; createdAt: string; email: string }>;
      nextCursor: string | null;
      counts: Record<string, number>;
    };
    // Only this test's rows are asserted: a shared dev database may hold other subscribers.
    const ours = page.items.filter((item) => item.email.includes(PREFIX));
    expect(ours.map((item) => item.id).sort()).toEqual([a.id, b.id].sort());
    expect(page.items.every((item) => item.status === "active")).toBe(true);
    expect(ours.find((item) => item.id === a.id)).toMatchObject({
      email: a.email,
      name: "Jane Listener",
      confirmedAt: expect.any(String),
      unsubscribedAt: null,
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    // The counts cover the whole table, not the filter: the pending and unsubscribed rows count.
    expect(page.counts).toEqual(await countsFromDb());
    expect(page.counts.total).toBeGreaterThanOrEqual(4);
  });

  it("walks every subscriber newest-first across keyset pages, whatever the status", async () => {
    signInAs(ADMIN_ID);
    // Future-pinned timestamps so the seeded rows sort ahead of anything else in a shared DB.
    const rows = ["2099-01-01", "2099-01-02", "2099-01-03"].map((day, i) =>
      (i % 2 === 0 ? active : subscriberValues)({ createdAt: new Date(`${day}T00:00:00.000Z`) }),
    );
    await db.insert(mailingListSubscribers).values(rows);

    // Follow the cursor until it runs out, two at a time, collecting only this test's rows.
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const page = (await (await list(`?status=all&limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`)).json()) as {
        items: Array<{ createdAt: string; email: string }>;
        nextCursor: string | null;
      };
      seen.push(...page.items.filter((item) => item.email.includes(PREFIX)).map((item) => item.createdAt));
      cursor = page.nextCursor;
      pages++;
      expect(pages).toBeLessThan(500);
    } while (cursor !== null);

    expect(seen).toEqual(["2099-01-03T00:00:00.000Z", "2099-01-02T00:00:00.000Z", "2099-01-01T00:00:00.000Z"]);
  });

  it("answers 400 for an unknown status or a malformed cursor", async () => {
    signInAs(ADMIN_ID);

    expect((await list("?status=deleted")).status).toBe(400);
    const bad = await list(`?cursor=${encodeURIComponent("not-a-cursor")}`);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });
});

describe("GET /api/admin/mailing-list/export (real DB)", () => {
  it("serves only active subscribers, most recently confirmed first, as a no-store CSV attachment", async () => {
    signInAs(ADMIN_ID);
    const older = active({ email: emailOf("older"), confirmedAt: new Date("2099-01-01T00:00:00.000Z") });
    const newer = active({ email: emailOf("newer"), confirmedAt: new Date("2099-01-02T00:00:00.000Z") });
    await db.insert(mailingListSubscribers).values([older, newer, subscriberValues({ email: emailOf("pending") }), unsubscribed({ email: emailOf("unsub") })]);

    const res = await exportCsv();

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="snc-mailing-list.csv"');
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    const csv = await res.text();
    expect(csv.endsWith("\r\n")).toBe(true);
    const records = csv.slice(0, -2).split("\r\n");
    expect(records[0]).toBe("name,email,confirmedAt,unsubscribeUrl");
    // Only the test's own rows are inspected: a shared dev database may hold other subscribers.
    const ours = records.filter((record) => record.includes(PREFIX));
    expect(ours.map((record) => csvFields(record)[1])).toEqual([newer.email, older.email]);
    expect(csv).not.toContain(emailOf("pending"));
    expect(csv).not.toContain(emailOf("unsub"));
  });

  it("gives every row a freshly signed unsubscribe link that verifies for that row's subscriber", async () => {
    signInAs(ADMIN_ID);
    const a = active({ email: emailOf("link-a") });
    const b = active({ email: emailOf("link-b") });
    await db.insert(mailingListSubscribers).values([a, b]);

    const csv = await (await exportCsv()).text();

    for (const row of [a, b]) {
      const record = csv.split("\r\n").find((line) => line.includes(row.email));
      expect(record, row.email).toBeDefined();
      const url = new URL(csvFields(record!)[3]!);
      expect(url.pathname).toBe("/unsubscribe");
      const token = url.searchParams.get("token")!;
      const verified = verifyUnsubscribeToken(token, config);
      expect(verified).toMatchObject({ ok: true, value: { kind: "mailing_list", subscriberId: row.id } });
    }
    // The token names a subscriber id only: no address travels in the link.
    expect(csv).not.toMatch(/token=[A-Za-z0-9_-]*%40/);
  });

  it("neutralizes spreadsheet formulas in every text column and quotes per RFC 4180", async () => {
    signInAs(ADMIN_ID);
    const hostile = active({
      name: '=HYPERLINK("http://evil.example","click")',
      email: `+${PREFIX}-plus@example.test`,
      confirmedAt: new Date("2099-02-01T00:00:00.000Z"),
    });
    const quoted = active({ name: 'O"Brien, Jane\nsecond line', confirmedAt: new Date("2099-02-02T00:00:00.000Z") });
    await db.insert(mailingListSubscribers).values([hostile, quoted]);

    const csv = await (await exportCsv()).text();
    const lines = csv.split("\r\n");

    const hostileRecord = lines.find((line) => line.includes(`'+${PREFIX}-plus@example.test`))!;
    const [hostileName, hostileEmail, hostileConfirmedAt] = csvFields(hostileRecord);
    expect(hostileName).toBe(`'=HYPERLINK("http://evil.example","click")`);
    expect(hostileEmail).toBe(`'+${PREFIX}-plus@example.test`);
    // A timestamp starts with a digit, so it is left alone.
    expect(hostileConfirmedAt).toBe("2099-02-01T00:00:00.000Z");

    const quotedRecord = lines.find((line) => line.includes("second line"))!;
    expect(csvFields(quotedRecord)[0]).toBe('O"Brien, Jane\nsecond line');
    expect(quotedRecord.startsWith('"O""Brien, Jane\nsecond line",')).toBe(true);
  });
});

describe("POST /api/admin/mailing-list/:id/unsubscribe (real DB)", () => {
  it.each(["pending", "active"] as const)("moves a %s subscriber to unsubscribed and appends admin_unsubscribed", async (status) => {
    signInAs(ADMIN_ID);
    const [row] = await db.insert(mailingListSubscribers).values(
      (status === "active" ? active : subscriberValues)(),
    ).returning();
    await withEvent(row!.id);

    const res = await unsubscribe(row!.id);

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ unsubscribed: true });
    const after = await db.select().from(mailingListSubscribers).where(eq(mailingListSubscribers.id, row!.id));
    expect(after[0]).toMatchObject({ status: "unsubscribed" });
    expect(after[0]!.unsubscribedAt).toBeInstanceOf(Date);
    expect(await eventsOf(row!.id)).toEqual([
      { eventType: "requested", source: "web_subscribe" },
      { eventType: "admin_unsubscribed", source: "admin" },
    ]);
  });

  it("is idempotent: an already-unsubscribed subscriber is left as is and nothing is appended", async () => {
    signInAs(ADMIN_ID);
    const [row] = await db.insert(mailingListSubscribers).values(unsubscribed()).returning();

    const res = await unsubscribe(row!.id);

    expect(res.status).toBe(200);
    expect(await eventsOf(row!.id)).toEqual([]);
  });

  it("answers 404 for an unknown subscriber and 400 for an id that is not a UUID", async () => {
    signInAs(ADMIN_ID);

    const missing = await unsubscribe(randomUUID());
    expect(missing.status).toBe(404);
    expect(await missing.json()).toStrictEqual({ error: { code: "NOT_FOUND", message: "Mailing-list subscriber not found" } });
    expect((await unsubscribe("not-a-uuid")).status).toBe(400);
  });
});

describe("DELETE /api/admin/mailing-list/:id (real DB)", () => {
  it("erases the subscriber and every consent event that records them", async () => {
    signInAs(ADMIN_ID);
    const [row] = await db.insert(mailingListSubscribers).values(active()).returning();
    await withEvent(row!.id);
    await withEvent(row!.id, "confirmed");
    expect(await eventsOf(row!.id)).toHaveLength(2);

    const res = await remove(row!.id);

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual({ deleted: true });
    expect(await db.select().from(mailingListSubscribers).where(eq(mailingListSubscribers.id, row!.id))).toEqual([]);
    expect(await eventsOf(row!.id)).toEqual([]);
  });

  it("answers 404 for an unknown subscriber", async () => {
    signInAs(ADMIN_ID);

    const res = await remove(randomUUID());

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});
