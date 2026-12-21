/**
 * Integration test: the double-opt-in mailing-list endpoints and the e2e token helper, against
 * the real dev PostgreSQL.
 *
 * Covers the schema constraints, every subscribe path (new, cooldown, active no-op,
 * resubmission after unsubscribe, a concurrent first-time submit), every confirm path
 * (activate, idempotent, reactivate, a link that predates an unsubscribe, deleted, expired),
 * the refusal surfaces, and the test-control helper's reserved-address guard.
 *
 * Requires: real dev DB (PostgreSQL) accessible via DATABASE_URL in .env.
 * Run with: bun run --filter @snc/api test:integration
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asc, eq, sql } from "drizzle-orm";

import {
  CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
  MAILING_LIST_CONSENT_EVENT_TYPES,
  MAILING_LIST_CONSENT_SOURCES,
  PRIVACY_POLICY_VERSION,
} from "@snc/shared";

const TEST_CONTROL_SECRET = "test-control-secret-minimum-32-chars";

/**
 * The real configuration with the e2e test-control profile and a secret switched on, so the
 * full app mounts the test-control router beside the public one. Everything else, the database
 * URL included, is exactly what the dev environment provides.
 */
vi.mock("../../src/config.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/config.js")>();
  return {
    ...actual,
    config: { ...actual.config, TEST_CONTROL_PROFILE: "e2e", TEST_CONTROL_SECRET },
  };
});

const mockSendEmail = vi.hoisted(() => vi.fn());
const mockIsEmailConfigured = vi.hoisted(() => vi.fn());
vi.mock("../../src/email/send.js", () => ({
  sendEmail: mockSendEmail,
  isEmailConfigured: mockIsEmailConfigured,
}));

// Loaded after the mocks above are registered.
const { app } = await import("../../src/app.js");
const { config } = await import("../../src/config.js");
const { getScopedRateLimitMax } = await import("../../src/middleware/rate-limit.js");
const { db, sql: pgSql } = await import("../../src/db/connection.js");
const { mailingListConsentEvents, mailingListSubscribers } = await import("../../src/db/schema/mailing-list.schema.js");
const {
  MAILING_LIST_CONFIRM_TOKEN_TTL_MS,
  signMailingListConfirmToken,
} = await import("../../src/lib/mailing-list-confirm-token.js");
const { verifyMailingListConfirmToken } = await import("../../src/lib/mailing-list-confirm-token.js");
const { verifyUnsubscribeToken } = await import("../../src/lib/unsubscribe-token.js");

// ── Stable test IDs ──

const RUN = randomUUID();
const PREFIX = `ml-it-${RUN.slice(0, 8)}`;
const emailOf = (local: string): string => `${PREFIX}-${local}@example.test`;

/** Every address a test in this file can create, so cleanup cannot miss one. */
const createdEmails = new Set<string>();
const address = (local: string): string => {
  const email = emailOf(local);
  createdEmails.add(email);
  return email;
};

const body = (email: string, name = "Jane Listener") => ({
  name,
  email,
  consent: true as const,
  policyVersion: PRIVACY_POLICY_VERSION,
  consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
});

// ── Request helpers ──

// A fresh client address per request: the limiter is module state that outlives a test.
let requestIp = 0;
const headers = (extra: Record<string, string> = {}): Record<string, string> => {
  requestIp += 1;
  return { "Content-Type": "application/json", "X-Forwarded-For": `203.0.113.${requestIp % 250 + 1}`, ...extra };
};

const subscribe = (email: string, name?: string, extraHeaders: Record<string, string> = {}) =>
  app.request("/api/mailing-list/subscribe", { method: "POST", headers: headers(extraHeaders), body: JSON.stringify(body(email, name)) });

const confirm = (token: string) =>
  app.request("/api/mailing-list/confirm", { method: "POST", headers: headers(), body: JSON.stringify({ token }) });

/** `null` sends no secret header at all; the default sends the configured one. */
const testControl = (email: string, secret: string | null = TEST_CONTROL_SECRET) => {
  const h = new Headers({ "Content-Type": "application/json" });
  if (secret !== null) h.set("x-test-control-secret", secret);
  return app.request("/api/test-control/mailing-list-tokens", { method: "POST", headers: h, body: JSON.stringify({ email }) });
};

const CONFIRM_URL = /\/mailing-list\/confirm\?token=([A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43})/;

/** The confirmation token inside the n-th email the transport was handed. */
const tokenOfEmail = (index: number): string => {
  const call = mockSendEmail.mock.calls[index];
  if (!call) throw new Error(`email ${index} was not sent`);
  return (call[0] as { text: string }).text.match(CONFIRM_URL)![1]!;
};

// ── State readers ──

type SubscriberRow = typeof mailingListSubscribers.$inferSelect;

const subscriberByEmail = async (email: string): Promise<SubscriberRow | undefined> =>
  (await db.select().from(mailingListSubscribers).where(sql`lower(${mailingListSubscribers.email}) = lower(${email})`))?.[0];

const eventsOf = async (subscriberId: string) =>
  db
    .select({
      eventType: mailingListConsentEvents.eventType,
      policyVersion: mailingListConsentEvents.policyVersion,
      consentTextVersion: mailingListConsentEvents.consentTextVersion,
      source: mailingListConsentEvents.source,
    })
    .from(mailingListConsentEvents)
    .where(eq(mailingListConsentEvents.subscriberId, subscriberId))
    .orderBy(asc(mailingListConsentEvents.createdAt), asc(mailingListConsentEvents.id));

const subscriberValues = (overrides: Partial<SubscriberRow> = {}): SubscriberRow => ({
  id: randomUUID(),
  email: address(randomUUID()),
  name: "Seeded",
  status: "pending",
  confirmedAt: null,
  unsubscribedAt: null,
  lastConfirmationSentAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

/** Backdate the last confirmation email so the resend cooldown has elapsed. */
const elapseCooldown = async (subscriberId: string): Promise<void> => {
  await db
    .update(mailingListSubscribers)
    .set({ lastConfirmationSentAt: new Date(Date.now() - 6 * 60 * 1_000) })
    .where(eq(mailingListSubscribers.id, subscriberId));
};

/** Every address this file creates: the `PREFIX` ones and the reserved e2e ones, which embed the run. */
const cleanup = async (): Promise<void> => {
  await db.delete(mailingListSubscribers).where(
    sql`email LIKE ${`${PREFIX}-%`} OR email LIKE ${`e2e-mailing-list-${RUN.slice(0, 8)}-%`}`,
  );
};

beforeAll(cleanup);

beforeEach(async () => {
  await cleanup();
  mockSendEmail.mockReset();
  mockSendEmail.mockResolvedValue(undefined);
  mockIsEmailConfigured.mockReset();
  mockIsEmailConfigured.mockReturnValue(true);
});

afterAll(cleanup);

// ── Tests ──

describe("mailing-list schema constraints (real DB)", () => {
  it("rejects an unknown status: the status CHECK and the state-timestamp CHECK both refuse it", async () => {
    // The state-timestamp CHECK admits only the three known statuses, so an unknown status
    // violates both constraints and PostgreSQL names whichever it evaluates first.
    await expect(
      db.insert(mailingListSubscribers).values(subscriberValues({ status: "subscribed" as SubscriberRow["status"] })),
    ).rejects.toMatchObject({
      cause: {
        code: "23514",
        constraint_name: expect.stringMatching(/^mailing_list_subscribers_(status|state_timestamps)_check$/),
      },
    });
  });

  it.each([
    ["an active row without a confirmation", { status: "active" as const, confirmedAt: null }],
    ["an active row that also carries a withdrawal", { status: "active" as const, confirmedAt: new Date(), unsubscribedAt: new Date() }],
    ["a pending row that claims a confirmation", { status: "pending" as const, confirmedAt: new Date() }],
    ["an unsubscribed row without the withdrawal instant", { status: "unsubscribed" as const, unsubscribedAt: null }],
  ])("enforces the state-timestamp CHECK against %s", async (_name, patch) => {
    await expect(db.insert(mailingListSubscribers).values(subscriberValues(patch))).rejects.toMatchObject({
      cause: { code: "23514", constraint_name: "mailing_list_subscribers_state_timestamps_check" },
    });
  });

  it("accepts each state with exactly its evidence", async () => {
    const rows = [
      subscriberValues({ status: "pending" as const }),
      subscriberValues({ status: "active" as const, confirmedAt: new Date() }),
      subscriberValues({ status: "unsubscribed" as const, unsubscribedAt: new Date(), confirmedAt: new Date() }),
    ];
    await expect(db.insert(mailingListSubscribers).values(rows)).resolves.toBeDefined();
  });

  it("holds one row per address across casings, through the lower(email) unique index", async () => {
    const email = address("Case");
    await db.insert(mailingListSubscribers).values(subscriberValues({ email }));

    await expect(
      db.insert(mailingListSubscribers).values(subscriberValues({ email: email.toUpperCase() })),
    ).rejects.toMatchObject({ cause: { code: "23505", constraint_name: "mailing_list_subscribers_lower_email_uidx" } });
  });

  it("creates the functional unique index the insert-or-lock subscribe relies on", async () => {
    const rows = await pgSql<Array<{ indexdef: string }>>`
      SELECT indexdef FROM pg_indexes WHERE indexname = 'mailing_list_subscribers_lower_email_uidx'
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.indexdef).toContain("(lower(email))");
    expect(rows[0]?.indexdef).toContain("UNIQUE");
  });

  it.each([
    ["event_type", { eventType: "deleted" as never }, "mailing_list_consent_events_event_type_check"],
    ["source", { source: "import" as never }, "mailing_list_consent_events_source_check"],
  ])("enforces the %s CHECK on consent events", async (_column, patch, constraint) => {
    const [subscriber] = await db.insert(mailingListSubscribers).values(subscriberValues()).returning();
    await expect(
      db.insert(mailingListConsentEvents).values({
        id: randomUUID(),
        subscriberId: subscriber!.id,
        eventType: "requested",
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
        source: "web_subscribe",
        ...patch,
      }),
    ).rejects.toMatchObject({ cause: { code: "23514", constraint_name: constraint } });
  });

  it("admits every registered event type and source, so the shared registry and the DDL agree", async () => {
    const [subscriber] = await db.insert(mailingListSubscribers).values(subscriberValues()).returning();
    const base = { subscriberId: subscriber!.id, policyVersion: PRIVACY_POLICY_VERSION, createdAt: new Date() };
    await db.insert(mailingListConsentEvents).values([
      ...MAILING_LIST_CONSENT_EVENT_TYPES.map((eventType, i) => ({
        ...base,
        id: `${PREFIX}-t-${i}`,
        eventType,
        consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
        source: "web_subscribe" as const,
      })),
      ...MAILING_LIST_CONSENT_SOURCES.map((source, i) => ({
        ...base,
        id: `${PREFIX}-s-${i}`,
        eventType: "requested" as const,
        consentTextVersion: null,
        source,
      })),
    ]);
  });

  it("removes a subscriber's consent history with the subscriber", async () => {
    const [subscriber] = await db.insert(mailingListSubscribers).values(subscriberValues()).returning();
    await db.insert(mailingListConsentEvents).values({
      id: randomUUID(),
      subscriberId: subscriber!.id,
      eventType: "requested",
      policyVersion: PRIVACY_POLICY_VERSION,
      consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
      source: "web_subscribe",
    });

    await db.delete(mailingListSubscribers).where(eq(mailingListSubscribers.id, subscriber!.id));

    expect(await eventsOf(subscriber!.id)).toEqual([]);
  });
});

describe("POST /api/mailing-list/subscribe (real DB)", () => {
  it("records a new address as pending, logs the consent it was given, and mails one confirmation link", async () => {
    const email = address("new");

    const res = await subscribe(email, "  Jane Listener  ");

    expect(res.status).toBe(201);
    expect(await res.json()).toStrictEqual({ submitted: true });

    const row = await subscriberByEmail(email);
    expect(row).toMatchObject({ name: "Jane Listener", email, status: "pending", confirmedAt: null, unsubscribedAt: null });
    expect(row!.lastConfirmationSentAt).toBeInstanceOf(Date);
    expect(await eventsOf(row!.id)).toEqual([
      {
        eventType: "requested",
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
        source: "web_subscribe",
      },
    ]);

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const mail = mockSendEmail.mock.calls[0]![0] as { to: string; text: string; html: string };
    expect(mail.to).toBe(email);
    expect(mail).not.toHaveProperty("unsubscribeUrl");
    expect(JSON.stringify(mail)).not.toContain("Jane");
    const token = tokenOfEmail(0);
    const verified = verifyMailingListConfirmToken(token, config);
    expect(verified).toMatchObject({ ok: true, value: { subscriberId: row!.id, issuedAt: row!.lastConfirmationSentAt!.getTime() } });
  });

  it("answers the same 201 to a pending resubmission inside the cooldown, updates the name, and sends no second email", async () => {
    const email = address("cooldown");
    await subscribe(email, "First Name");
    const before = await subscriberByEmail(email);

    const res = await subscribe(email, "The Real Owner");

    expect(res.status).toBe(201);
    expect(await res.json()).toStrictEqual({ submitted: true });
    expect(await subscriberByEmail(email)).toMatchObject({ id: before!.id, status: "pending", name: "The Real Owner", lastConfirmationSentAt: before!.lastConfirmationSentAt });
    expect(await eventsOf(before!.id)).toHaveLength(1);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
  });

  it("mails again and appends another requested event once the cooldown has elapsed", async () => {
    const email = address("elapsed");
    await subscribe(email);
    const row = (await subscriberByEmail(email))!;
    await elapseCooldown(row.id);

    const res = await subscribe(email);

    expect(res.status).toBe(201);
    const after = await subscriberByEmail(email);
    expect(after!.lastConfirmationSentAt!.getTime()).toBeGreaterThan(Date.now() - 5_000);
    expect((await eventsOf(row.id)).map((event) => event.eventType)).toEqual(["requested", "requested"]);
    expect(mockSendEmail).toHaveBeenCalledTimes(2);
    expect(verifyMailingListConfirmToken(tokenOfEmail(1), config)).toMatchObject({ ok: true, value: { subscriberId: row.id } });
  });

  it("leaves an active subscriber completely untouched, in any casing, and sends nothing", async () => {
    const email = address("Active");
    await subscribe(email);
    expect((await confirm(tokenOfEmail(0))).status).toBe(200);
    const active = (await subscriberByEmail(email))!;
    mockSendEmail.mockClear();

    const res = await subscribe(email.toLowerCase(), "Someone Else Entirely");

    expect(res.status).toBe(201);
    expect(await res.json()).toStrictEqual({ submitted: true });
    const after = await subscriberByEmail(email);
    expect(after).toMatchObject({ id: active.id, status: "active", name: "Jane Listener", updatedAt: active.updatedAt });
    expect(await eventsOf(active.id)).toHaveLength(2);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("resolves a resubmission in another casing to the same row", async () => {
    const email = address("Mixed");
    await subscribe(email);
    const row = (await subscriberByEmail(email))!;
    await elapseCooldown(row.id);

    const res = await subscribe(email.toUpperCase(), "Renamed");

    expect(res.status).toBe(201);
    const rows = await db.select().from(mailingListSubscribers).where(sql`lower(email) = lower(${email})`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: row.id, name: "Renamed" });
  });

  it("mails an unsubscribed address again without reviving it: the row stays unsubscribed until confirmed", async () => {
    const email = address("unsub");
    await subscribe(email);
    const row = (await subscriberByEmail(email))!;
    await db.update(mailingListSubscribers).set({ status: "unsubscribed", unsubscribedAt: new Date() }).where(eq(mailingListSubscribers.id, row.id));
    await elapseCooldown(row.id);
    mockSendEmail.mockClear();

    const res = await subscribe(email);

    expect(res.status).toBe(201);
    expect(await subscriberByEmail(email)).toMatchObject({ id: row.id, status: "unsubscribed" });
    expect((await eventsOf(row.id)).map((event) => event.eventType)).toEqual(["requested", "requested"]);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
  });

  it("gives exactly one row, one event and one email to eight simultaneous first-time submissions", async () => {
    const email = address("race");

    const responses = await Promise.all(Array.from({ length: 8 }, (_, i) => subscribe(email, `Submitter ${i}`)));

    for (const res of responses) {
      expect(res.status).toBe(201);
      expect(await res.json()).toStrictEqual({ submitted: true });
    }
    const rows = await db.select().from(mailingListSubscribers).where(sql`lower(email) = lower(${email})`);
    expect(rows).toHaveLength(1);
    expect(await eventsOf(rows[0]!.id)).toHaveLength(1);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
  });

  it("gives exactly one email to four simultaneous resubmissions of an address past its cooldown", async () => {
    const email = address("race-cooldown");
    await subscribe(email);
    const row = (await subscriberByEmail(email))!;
    await elapseCooldown(row.id);
    mockSendEmail.mockClear();

    const responses = await Promise.all(Array.from({ length: 4 }, () => subscribe(email)));

    for (const res of responses) expect(res.status).toBe(201);
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect((await eventsOf(row.id)).map((event) => event.eventType)).toEqual(["requested", "requested"]);
  });

  it("answers the same body to a new, a pending and an active address: nothing in the response enumerates", async () => {
    const fresh = address("uniform-new");
    const pending = address("uniform-pending");
    const active = address("uniform-active");
    await subscribe(pending);
    await subscribe(active);
    expect((await confirm(tokenOfEmail(1))).status).toBe(200);

    const bodies = await Promise.all([subscribe(fresh), subscribe(pending), subscribe(active)].map(async (r) => (await r).text()));

    expect(new Set(bodies).size).toBe(1);
    expect(bodies[0]).toBe('{"submitted":true}');
  });

  it.each([
    ["consent false", (email: string) => ({ ...body(email), consent: false })],
    ["a stale policy version", (email: string) => ({ ...body(email), policyVersion: "2026-12-20" })],
    ["a malformed email", (email: string) => ({ ...body(email), email: `${email.slice(0, 8)}-not-an-email` })],
    ["a blank name", (email: string) => ({ ...body(email), name: "   " })],
  ])("refuses %s with 400 before writing anything", async (_name, makeBody) => {
    const email = address("refused");

    const res = await app.request("/api/mailing-list/subscribe", { method: "POST", headers: headers(), body: JSON.stringify(makeBody(email)) });

    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    expect(await subscriberByEmail(email)).toBeUndefined();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it(`allows ${getScopedRateLimitMax(config, 5)} signups a minute per client address, then answers 429`, async () => {
    const max = getScopedRateLimitMax(config, 5);
    const ip = "198.51.100.99";
    for (let attempt = 1; attempt <= max; attempt++) {
      expect((await subscribe(address(`rl-${attempt}`), undefined, { "X-Forwarded-For": ip })).status).toBe(201);
    }
    const refused = await subscribe(address("rl-final"), undefined, { "X-Forwarded-For": ip });

    expect(refused.status).toBe(429);
    expect(refused.headers.get("Retry-After")).toMatch(/^\d+$/);
    expect(mockSendEmail).toHaveBeenCalledTimes(max);
  });

  it("skips the email, and keeps the signup, when no SMTP host is configured", async () => {
    mockIsEmailConfigured.mockReturnValue(false);
    const email = address("no-smtp");

    const res = await subscribe(email);

    expect(res.status).toBe(201);
    expect(await subscriberByEmail(email)).toMatchObject({ status: "pending" });
    expect(mockSendEmail).not.toHaveBeenCalled();
  });
});

describe("POST /api/mailing-list/confirm (real DB)", () => {
  it("activates a pending subscriber, records what was agreed, and answers no-store", async () => {
    const email = address("confirm");
    await subscribe(email);
    const row = (await subscriberByEmail(email))!;

    const res = await confirm(tokenOfEmail(0));

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ confirmed: true });
    const after = await subscriberByEmail(email);
    expect(after).toMatchObject({ id: row.id, status: "active", unsubscribedAt: null });
    expect(after!.confirmedAt).toBeInstanceOf(Date);
    expect((await eventsOf(row.id)).map((event) => [event.eventType, event.source])).toEqual([
      ["requested", "web_subscribe"],
      ["confirmed", "email_confirm"],
    ]);
    const confirmed = (await eventsOf(row.id))[1]!;
    expect(confirmed).toMatchObject({ policyVersion: PRIVACY_POLICY_VERSION, consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION });
  });

  it("is idempotent: a repeated confirm answers 200 again and appends nothing", async () => {
    const email = address("idempotent");
    await subscribe(email);
    const token = tokenOfEmail(0);
    const row = (await subscriberByEmail(email))!;
    const first = await confirm(token);

    const second = await confirm(token);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await second.json()).toStrictEqual({ confirmed: true });
    expect((await eventsOf(row.id)).map((event) => event.eventType)).toEqual(["requested", "confirmed"]);
  });

  it("reactivates an unsubscribed address with a link issued after the unsubscribe, and keeps the earlier history", async () => {
    const email = address("reactivate");
    await subscribe(email);
    await confirm(tokenOfEmail(0));
    const row = (await subscriberByEmail(email))!;
    await db.update(mailingListSubscribers).set({ status: "unsubscribed", unsubscribedAt: new Date() }).where(eq(mailingListSubscribers.id, row.id));
    await elapseCooldown(row.id);

    // A new signup request after the unsubscribe issues a link that postdates it.
    expect((await subscribe(email)).status).toBe(201);
    const fresh = tokenOfEmail(1);

    const res = await confirm(fresh);

    expect(res.status).toBe(200);
    const after = await subscriberByEmail(email);
    expect(after).toMatchObject({ id: row.id, status: "active", unsubscribedAt: null });
    // The earlier request and confirmation are preserved, then the new pair follows.
    expect((await eventsOf(row.id)).map((event) => event.eventType)).toEqual(["requested", "confirmed", "requested", "confirmed"]);
  });

  it("refuses a link issued before the subscriber unsubscribed, and leaves them unsubscribed", async () => {
    const email = address("stale");
    await subscribe(email);
    const row = (await subscriberByEmail(email))!;
    const staleToken = signMailingListConfirmToken(
      { subscriberId: row.id, policyVersion: PRIVACY_POLICY_VERSION, consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION },
      config,
      Date.now() - 60_000,
    );
    await db.update(mailingListSubscribers).set({ status: "unsubscribed", unsubscribedAt: new Date() }).where(eq(mailingListSubscribers.id, row.id));

    const res = await confirm(staleToken);

    expect(res.status).toBe(400);
    expect(await res.json()).toStrictEqual({ error: { code: "VALIDATION_ERROR", message: "Invalid or expired confirmation link" } });
    expect(await subscriberByEmail(email)).toMatchObject({ status: "unsubscribed" });
    expect((await eventsOf(row.id)).map((event) => event.eventType)).toEqual(["requested"]);
  });

  it.each([
    ["a link issued 48 hours ago", () => signMailingListConfirmToken({ subscriberId: randomUUID(), policyVersion: PRIVACY_POLICY_VERSION, consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION }, config, Date.now() - MAILING_LIST_CONFIRM_TOKEN_TTL_MS)],
    ["a link for a subscriber who was deleted", async () => {
      const email = address("deleted");
      await subscribe(email);
      const row = (await subscriberByEmail(email))!;
      const token = tokenOfEmail(0);
      await db.delete(mailingListSubscribers).where(eq(mailingListSubscribers.id, row.id));
      return token;
    }],
    ["a tampered link", () => `${randomUUID()}.${"A".repeat(43)}`],
  ])("refuses %s with the same uniform 400", async (_name, makeToken) => {
    const token = await makeToken();

    const res = await confirm(token);

    expect(res.status).toBe(400);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toStrictEqual({ error: { code: "VALIDATION_ERROR", message: "Invalid or expired confirmation link" } });
  });

  it("is not reachable by GET: fetching the confirmation link changes nothing", async () => {
    const email = address("get");
    await subscribe(email);
    const token = tokenOfEmail(0);

    const res = await app.request(`/api/mailing-list/confirm?token=${encodeURIComponent(token)}`, { headers: headers() });

    expect(res.status).toBe(404);
    expect(await subscriberByEmail(email)).toMatchObject({ status: "pending" });
  });
});

describe("POST /api/test-control/mailing-list-tokens (real DB)", () => {
  const reserved = (): string => {
    const email = `e2e-mailing-list-${RUN.slice(0, 8)}-${randomUUID().slice(0, 8)}@example.com`;
    createdEmails.add(email);
    return email;
  };

  it("mints a confirmation link and an unsubscribe link that both work end to end for a reserved address", async () => {
    const email = reserved();
    await subscribe(email);

    const res = await testControl(email);

    expect(res.status).toBe(200);
    const tokens = (await res.json()) as { subscriberId: string; confirmToken: string; unsubscribeToken: string };
    const row = (await subscriberByEmail(email))!;
    expect(tokens.subscriberId).toBe(row.id);
    expect(verifyMailingListConfirmToken(tokens.confirmToken, config)).toMatchObject({ ok: true, value: { subscriberId: row.id } });
    expect(verifyUnsubscribeToken(tokens.unsubscribeToken, config)).toMatchObject({ ok: true, value: { kind: "mailing_list", subscriberId: row.id } });

    // The links are real: the confirmation activates, the unsubscribe link opts back out.
    expect((await confirm(tokens.confirmToken)).status).toBe(200);
    expect(await subscriberByEmail(email)).toMatchObject({ status: "active" });
    expect(
      (
        await app.request(`/api/email/unsubscribe?token=${encodeURIComponent(tokens.unsubscribeToken)}`, {
          method: "POST",
          headers: headers({ "Content-Type": "application/x-www-form-urlencoded" }),
          body: "List-Unsubscribe=One-Click",
        })
      ).status,
    ).toBe(200);
    expect(await subscriberByEmail(email)).toMatchObject({ status: "unsubscribed" });
  });

  it("refuses an address outside the reserved namespace, so no link can be minted for a real subscriber", async () => {
    const email = address("real-person");
    await subscribe(email);

    const res = await testControl(email);

    expect(res.status).toBe(400);
    const refusal = await res.json();
    expect(refusal.error.code).toBe("VALIDATION_ERROR");
    expect(JSON.stringify(refusal)).not.toContain(email);
  });

  it("answers 404 for a reserved address that never signed up", async () => {
    const res = await testControl(reserved());

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });

  it("refuses a missing or wrong shared secret with 403", async () => {
    const email = reserved();
    await subscribe(email);

    expect((await testControl(email, null)).status).toBe(403);
    expect((await testControl(email, "wrong-test-control-secret-minimum-32-chars")).status).toBe(403);
  });
});
