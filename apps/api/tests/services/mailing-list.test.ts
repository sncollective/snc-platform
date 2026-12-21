import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "@snc/shared";

import {
  MAILING_LIST_CONFIRM_TOKEN_TTL_MS,
  signMailingListConfirmToken,
  verifyMailingListConfirmToken,
} from "../../src/lib/mailing-list-confirm-token.js";
import { verifyUnsubscribeToken } from "../../src/lib/unsubscribe-token.js";
import { TEST_BETTER_AUTH_SECRET, TEST_CONFIG } from "../helpers/test-constants.js";

// ── Fixtures ──

const SUBSCRIBER_ID = "019f3c2a5b7e4f8aa1c2d3e4f5a6b7c8";
const OTHER_ID = "019f3c2a5b7e4f8aa1c2d3e4f5a6b7d0";
const EMAIL = "person@example.com";
const MINUTE = 60_000;
const COOLDOWN = 5 * MINUTE;
const NOW = Date.UTC(2026, 11, 21, 12, 0, 0, 0);
const CONSENT = {
  policyVersion: PRIVACY_POLICY_VERSION,
  consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
} as const;
const BODY = { name: "Jane Listener", email: EMAIL, consent: true as const, ...CONSENT };

/** The subscriber table as the mocked schema hands it out: one reference, with column names. */
const SUBSCRIBERS = Object.assign(
  { table: "mailing_list_subscribers" },
  {
    id: { name: "id" },
    email: { name: "email" },
    name: { name: "name" },
    status: { name: "status" },
    lastConfirmationSentAt: { name: "last_confirmation_sent_at" },
    createdAt: { name: "created_at" },
    updatedAt: { name: "updated_at" },
    confirmedAt: { name: "confirmed_at" },
    unsubscribedAt: { name: "unsubscribed_at" },
  },
);
const EVENTS = { table: "mailing_list_consent_events" };
const KEY_SOURCE = { BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET };

interface Inserted {
  readonly table: unknown;
  readonly values: unknown;
}

type SubscriberStatus = "pending" | "active" | "unsubscribed";

interface SubscriberRow {
  readonly id: string;
  readonly status: SubscriberStatus;
  readonly email: string;
  readonly unsubscribedAt: Date | null;
  readonly lastConfirmationSentAt: Date | null;
}

interface Scenario {
  /** Rows the raw `insert ... on conflict do nothing returning id` yields: one for a fresh address. */
  readonly insertedIds?: readonly string[];
  /** The row a `select ... for update` on subscribers yields. */
  readonly subscriber?: SubscriberRow | null;
  readonly exportRows?: ReadonlyArray<{ id: string; email: string; name: string; confirmedAt: Date | null }>;
  readonly deletedIds?: readonly string[];
}

/** A `db` and `tx` that record every statement and answer each read from the scenario. */
const setupDb = (scenario: Scenario) => {
  const inserted: Inserted[] = [];
  const updates: Array<{ table: unknown; values: unknown }> = [];
  const locks: Array<{ table: unknown; lock: string }> = [];
  const executed: unknown[] = [];

  const subscriberRows = () => (scenario.subscriber ? [scenario.subscriber] : []);

  const whereChain = (table: unknown) => ({
    for: async (lock: string) => {
      locks.push({ table, lock });
      return table === SUBSCRIBERS ? subscriberRows() : [];
    },
    orderBy: () => Object.assign(Promise.resolve([...(scenario.exportRows ?? [])]), { limit: async () => [] }),
    limit: async () => subscriberRows(),
  });
  const select = vi.fn(() => ({
    from: (table: unknown) => ({
      where: () => whereChain(table),
      groupBy: async () => [],
    }),
  }));
  const insert = (table: unknown) => ({
    values: (values: unknown) => {
      inserted.push({ table, values });
      return Promise.resolve(undefined);
    },
  });
  const update = (table: unknown) => ({
    set: (values: unknown) => {
      updates.push({ table, values });
      return { where: async () => undefined };
    },
  });
  const remove = (table: unknown) => ({
    where: () => ({ returning: async () => (scenario.deletedIds ?? []).map((id) => ({ table, id })) }),
  });
  const execute = vi.fn(async (statement: unknown) => {
    executed.push(statement);
    return (scenario.insertedIds ?? []).map((id) => ({ id }));
  });
  const tx = { select, insert, update, delete: remove, execute };
  const mockTransaction = vi.fn(async (work: (t: typeof tx) => Promise<unknown>) => work(tx));
  return { db: { ...tx, transaction: mockTransaction }, mockTransaction, inserted, updates, locks, executed };
};

const mockSendEmail = vi.hoisted(() => vi.fn());
const mockIsEmailConfigured = vi.hoisted(() => vi.fn());
vi.mock("../../src/email/send.js", () => ({
  sendEmail: mockSendEmail,
  isEmailConfigured: mockIsEmailConfigured,
}));

type Service = typeof import("../../src/services/mailing-list.js");
type Harness = ReturnType<typeof setupDb>;

/**
 * Import the service fresh, with every side-effecting leaf mocked, and return it beside the
 * recording harness. Nothing from the service is imported at the top of the file: a top-level
 * import would load the real database client for the first test, before the first module reset.
 */
const setupModule = async (scenario: Scenario = {}): Promise<Service & Harness> => {
  const harness = setupDb(scenario);
  vi.resetModules();
  vi.doMock("../../src/config.js", () => ({
    config: TEST_CONFIG,
    parseOrigins: (raw: string) => raw.split(",").map((o) => o.trim()).filter(Boolean),
  }));
  vi.doMock("../../src/db/connection.js", () => ({ db: harness.db, sql: vi.fn() }));
  vi.doMock("../../src/db/schema/mailing-list.schema.js", () => ({
    mailingListSubscribers: SUBSCRIBERS,
    mailingListConsentEvents: EVENTS,
  }));
  const service = await import("../../src/services/mailing-list.js");
  return { ...harness, ...service };
};

/** A logger that records what was written, so the tests can assert nothing sensitive is. */
const recordingLogger = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

const eventsOf = (inserted: readonly Inserted[]): unknown[] =>
  inserted.filter((row) => row.table === EVENTS).map((row) => row.values);

const confirmTokenIssuedAt = (issuedAt: number): string =>
  signMailingListConfirmToken({ subscriberId: SUBSCRIBER_ID, ...CONSENT }, KEY_SOURCE, issuedAt);

const subscriber = (overrides: Partial<SubscriberRow>): SubscriberRow => ({
  id: SUBSCRIBER_ID,
  status: "pending",
  email: EMAIL,
  unsubscribedAt: null,
  lastConfirmationSentAt: new Date(NOW),
  ...overrides,
});

const CONFIRM_URL_PATTERN = /https?:\/\/[^\s]+\/mailing-list\/confirm\?token=([A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43})/;

beforeEach(() => {
  mockIsEmailConfigured.mockReturnValue(true);
  mockSendEmail.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

// ── Tests ──

describe("renderMailingListCsv", () => {
  const row = (overrides: Partial<{ name: string; email: string; confirmedAt: string; unsubscribeUrl: string }> = {}) => ({
    name: "Jane Listener",
    email: "jane@example.com",
    confirmedAt: "2026-12-21T00:00:00.000Z",
    unsubscribeUrl: "https://s-nc.org/unsubscribe?token=abc.def",
    ...overrides,
  });

  /** The first field of one CSV record, unquoted per RFC 4180. */
  const firstField = (record: string): string => {
    if (!record.startsWith('"')) return record.slice(0, record.indexOf(","));
    return record.slice(1, record.indexOf('",')).replace(/""/g, '"');
  };

  it("writes a header row and one CRLF-terminated line per subscriber", async () => {
    const { renderMailingListCsv } = await setupModule();

    const csv = renderMailingListCsv([row(), row({ name: "Ann" })]);

    expect(csv).toBe(
      [
        "name,email,confirmedAt,unsubscribeUrl",
        "Jane Listener,jane@example.com,2026-12-21T00:00:00.000Z,https://s-nc.org/unsubscribe?token=abc.def",
        "Ann,jane@example.com,2026-12-21T00:00:00.000Z,https://s-nc.org/unsubscribe?token=abc.def",
        "",
      ].join("\r\n"),
    );
  });

  it("is the bare header when there are no subscribers", async () => {
    const { renderMailingListCsv } = await setupModule();

    expect(renderMailingListCsv([])).toBe("name,email,confirmedAt,unsubscribeUrl\r\n");
  });

  it.each([
    ["a formula", "=cmd|' /C calc'!A0"],
    ["a signed sum", "+1"],
    ["a negative number", "-1"],
    ["an at-function", "@SUM(A1:A9)"],
    ["a tab-prefixed formula", "\t=cmd"],
    ["a CR-prefixed formula", "\r=cmd"],
    ["a formula behind whitespace", '   =HYPERLINK("http://evil.example")'],
  ])("prefixes %s with an apostrophe so a spreadsheet reads it as text", async (_name, value) => {
    const { renderMailingListCsv } = await setupModule();

    const csv = renderMailingListCsv([row({ name: value })]);

    expect(firstField(csv.split("\r\n")[1]!)).toBe(`'${value}`);
  });

  it("neutralizes every text column alike: name, email and timestamp, never the URL", async () => {
    const { renderMailingListCsv } = await setupModule();

    const csv = renderMailingListCsv([
      row({ name: "=NAME", email: "+15555550123@example.com", confirmedAt: "-1", unsubscribeUrl: "https://s-nc.org/x" }),
    ]);

    expect(csv.split("\r\n")[1]).toBe("'=NAME,'+15555550123@example.com,'-1,https://s-nc.org/x");
  });

  it("leaves an ordinary value, a URL, an ISO date and a plus-addressed local part alone", async () => {
    const { renderMailingListCsv } = await setupModule();

    const csv = renderMailingListCsv([row({ email: "Jane+tag@example.com", name: "O'Brien, Jane" })]);

    expect(csv.split("\r\n")[1]).toBe(
      `"O'Brien, Jane",Jane+tag@example.com,2026-12-21T00:00:00.000Z,https://s-nc.org/unsubscribe?token=abc.def`,
    );
  });

  it("quotes per RFC 4180 and doubles embedded quotes", async () => {
    const { renderMailingListCsv } = await setupModule();

    const csv = renderMailingListCsv([row({ name: 'She said "hi"\nthen left' })]);

    expect(csv.split("\r\n")[1]?.startsWith('"She said ""hi""\nthen left",')).toBe(true);
  });
});

describe("subscribeToMailingList", () => {
  it("inserts a new address pending, records the consent it was given, and mails a confirmation", async () => {
    const ctx = await setupModule({ insertedIds: [SUBSCRIBER_ID] });

    const result = await ctx.subscribeToMailingList(BODY, recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: true, value: { submitted: true, confirmationSent: true } });
    if (!result.ok) throw new Error("expected a signup");
    // The service mints the row id; the event and the outcome must both name that one row.
    const { subscriberId } = result.value;
    expect(subscriberId).toMatch(/^[0-9a-f-]{36}$/);
    expect(ctx.mockTransaction).toHaveBeenCalledTimes(1);
    expect(ctx.executed).toHaveLength(1);
    expect(eventsOf(ctx.inserted)).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        subscriberId,
        eventType: "requested",
        ...CONSENT,
        source: "web_subscribe",
        createdAt: new Date(NOW),
      },
    ]);
    expect(ctx.updates).toEqual([]);

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const mail = mockSendEmail.mock.calls[0]![0] as { to: string; subject: string; html: string; text: string };
    expect(mail.to).toBe(EMAIL);
    // Transactional: no marketing unsubscribe headers.
    expect(mail).not.toHaveProperty("unsubscribeUrl");
    // The anonymous name is never repeated back to an unverified address.
    expect(JSON.stringify(mail)).not.toContain(BODY.name);
    const token = mail.text.match(CONFIRM_URL_PATTERN)![1]!;
    expect(verifyMailingListConfirmToken(token, KEY_SOURCE, NOW)).toMatchObject({
      ok: true,
      value: { subscriberId, issuedAt: NOW, expiresAt: NOW + MAILING_LIST_CONFIRM_TOKEN_TTL_MS },
    });
  });

  it("skips the email with a warning when SMTP is not configured, and still reports the signup", async () => {
    mockIsEmailConfigured.mockReturnValue(false);
    const logger = recordingLogger();
    const ctx = await setupModule({ insertedIds: [SUBSCRIBER_ID] });

    const result = await ctx.subscribeToMailingList(BODY, logger, NOW);

    expect(result).toMatchObject({ ok: true, value: { submitted: true, confirmationSent: false } });
    if (!result.ok) throw new Error("expected a signup");
    expect(eventsOf(ctx.inserted)).toHaveLength(1);
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      { event: "mailing_list_confirm_email_skipped", subscriberId: result.value.subscriberId, reason: "email_not_configured" },
      expect.any(String),
    );
  });

  it("does not await the email: the outcome resolves while the transport is still pending", async () => {
    let release!: () => void;
    mockSendEmail.mockImplementation(() => new Promise<void>((resolve) => { release = resolve; }));
    const ctx = await setupModule({ insertedIds: [SUBSCRIBER_ID] });

    const result = await ctx.subscribeToMailingList(BODY, recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: true, value: { confirmationSent: true } });
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    release();
  });

  it("logs only the error code when the transport fails, and never rejects", async () => {
    mockSendEmail.mockRejectedValue(Object.assign(new Error(`550 recipient rejected: ${EMAIL}`), { code: "EMAIL_SEND_FAILED" }));
    const logger = recordingLogger();
    const ctx = await setupModule({ insertedIds: [SUBSCRIBER_ID] });

    await expect(ctx.subscribeToMailingList(BODY, logger, NOW)).resolves.toMatchObject({ ok: true });
    await new Promise((resolve) => setImmediate(resolve));

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(vi.mocked(logger.error).mock.calls[0]![0]).toMatchObject({
      event: "mailing_list_confirm_email_failed",
      subscriberId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      errorCode: "EMAIL_SEND_FAILED",
    });
    expect(JSON.stringify(vi.mocked(logger.error).mock.calls)).not.toContain(EMAIL);
  });

  it("leaves an active subscriber completely untouched: no write, no event, no email", async () => {
    const ctx = await setupModule({ subscriber: subscriber({ status: "active", lastConfirmationSentAt: new Date(0) }) });

    const result = await ctx.subscribeToMailingList({ ...BODY, name: "Someone Else" }, recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: true, value: { subscriberId: SUBSCRIBER_ID, confirmationSent: false } });
    expect(ctx.locks).toEqual([{ table: SUBSCRIBERS, lock: "update" }]);
    expect(ctx.inserted).toEqual([]);
    expect(ctx.updates).toEqual([]);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("takes the submitted name on a pending resubmission, so the address owner's name replaces a third party's", async () => {
    const ctx = await setupModule({ subscriber: subscriber({ lastConfirmationSentAt: new Date(NOW - MINUTE) }) });

    const result = await ctx.subscribeToMailingList({ ...BODY, name: "The Real Owner" }, recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: true, value: { confirmationSent: false } });
    expect(ctx.updates).toEqual([{ table: SUBSCRIBERS, values: { name: "The Real Owner", updatedAt: new Date(NOW) } }]);
    expect(eventsOf(ctx.inserted)).toEqual([]);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("refreshes the name and the sent timestamp together, and mails again, once the cooldown has elapsed", async () => {
    const ctx = await setupModule({ subscriber: subscriber({ lastConfirmationSentAt: new Date(NOW - COOLDOWN) }) });

    const result = await ctx.subscribeToMailingList({ ...BODY, name: "The Real Owner" }, recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: true, value: { confirmationSent: true } });
    expect(ctx.updates).toEqual([
      { table: SUBSCRIBERS, values: { name: "The Real Owner", lastConfirmationSentAt: new Date(NOW), updatedAt: new Date(NOW) } },
    ]);
    expect(eventsOf(ctx.inserted)).toHaveLength(1);
    expect((mockSendEmail.mock.calls[0]![0] as { to: string }).to).toBe(EMAIL);
  });

  it("enforces the resend cooldown to the millisecond on a pending address", async () => {
    const ctx = await setupModule({ subscriber: subscriber({ lastConfirmationSentAt: new Date(NOW - COOLDOWN + 1) }) });

    await ctx.subscribeToMailingList(BODY, recordingLogger(), NOW);

    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(eventsOf(ctx.inserted)).toEqual([]);
  });

  it("mails an unsubscribed address again after the cooldown without changing its status or name", async () => {
    const ctx = await setupModule({
      subscriber: subscriber({ status: "unsubscribed", unsubscribedAt: new Date(NOW - 2 * MINUTE), lastConfirmationSentAt: new Date(NOW - COOLDOWN) }),
    });

    const result = await ctx.subscribeToMailingList({ ...BODY, name: "Ignored While Unsubscribed" }, recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: true, value: { subscriberId: SUBSCRIBER_ID, confirmationSent: true } });
    expect(ctx.updates).toEqual([{ table: SUBSCRIBERS, values: { lastConfirmationSentAt: new Date(NOW), updatedAt: new Date(NOW) } }]);
    expect(eventsOf(ctx.inserted)).toHaveLength(1);
  });

  it("writes nothing for an unsubscribed address still inside the cooldown", async () => {
    const ctx = await setupModule({
      subscriber: subscriber({ status: "unsubscribed", unsubscribedAt: new Date(NOW - 2 * MINUTE), lastConfirmationSentAt: new Date(NOW - MINUTE) }),
    });

    const result = await ctx.subscribeToMailingList(BODY, recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: true, value: { confirmationSent: false } });
    expect(ctx.inserted).toEqual([]);
    expect(ctx.updates).toEqual([]);
  });

  it("treats a never-mailed row as past the cooldown", async () => {
    const ctx = await setupModule({ subscriber: subscriber({ lastConfirmationSentAt: null }) });

    const result = await ctx.subscribeToMailingList(BODY, recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: true, value: { confirmationSent: true } });
    expect(mockSendEmail).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when the row vanished between the insert attempt and the lock", async () => {
    const ctx = await setupModule({ insertedIds: [], subscriber: null });

    const result = await ctx.subscribeToMailingList(BODY, recordingLogger(), NOW);

    expect(result).toEqual({ ok: true, value: { submitted: true, subscriberId: null, confirmationSent: false } });
    expect(ctx.inserted).toEqual([]);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("lets a failing transaction propagate, so nothing is reported as submitted", async () => {
    const ctx = await setupModule({ insertedIds: [SUBSCRIBER_ID] });
    ctx.mockTransaction.mockRejectedValueOnce(new Error("Database unavailable"));

    await expect(ctx.subscribeToMailingList(BODY, recordingLogger(), NOW)).rejects.toThrow("Database unavailable");
    expect(mockSendEmail).not.toHaveBeenCalled();
  });
});

describe("confirmMailingListSubscription", () => {
  it("refuses an unverifiable token before opening a transaction", async () => {
    const ctx = await setupModule({ subscriber: subscriber({}) });

    const result = await ctx.confirmMailingListSubscription("not-a-token", recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: false, error: { reason: "malformed" } });
    expect(ctx.mockTransaction).not.toHaveBeenCalled();
  });

  it("activates a pending subscriber and appends the confirmed event with the token's consent versions", async () => {
    const ctx = await setupModule({ subscriber: subscriber({}) });

    const result = await ctx.confirmMailingListSubscription(confirmTokenIssuedAt(NOW - MINUTE), recordingLogger(), NOW);

    expect(result).toEqual({ ok: true, value: { confirmed: true, transition: "activated" } });
    expect(ctx.locks).toEqual([{ table: SUBSCRIBERS, lock: "update" }]);
    expect(ctx.updates).toEqual([
      { table: SUBSCRIBERS, values: { status: "active", confirmedAt: new Date(NOW), unsubscribedAt: null, updatedAt: new Date(NOW) } },
    ]);
    expect(eventsOf(ctx.inserted)).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        subscriberId: SUBSCRIBER_ID,
        eventType: "confirmed",
        ...CONSENT,
        source: "email_confirm",
        createdAt: new Date(NOW),
      },
    ]);
  });

  it("reactivates an unsubscribed subscriber with a link issued strictly after the unsubscribe", async () => {
    const unsubscribedAt = new Date(NOW - MINUTE);
    const ctx = await setupModule({ subscriber: subscriber({ status: "unsubscribed", unsubscribedAt }) });

    const result = await ctx.confirmMailingListSubscription(confirmTokenIssuedAt(unsubscribedAt.getTime() + 1), recordingLogger(), NOW);

    expect(result).toEqual({ ok: true, value: { confirmed: true, transition: "reactivated" } });
    expect(ctx.updates[0]!.values).toMatchObject({ status: "active", unsubscribedAt: null });
    expect(eventsOf(ctx.inserted)).toHaveLength(1);
  });

  it.each([
    ["issued before the unsubscribe", (at: Date) => at.getTime() - 1],
    ["issued in the same millisecond as the unsubscribe", (at: Date) => at.getTime()],
  ])("refuses a link %s as superseded, and writes nothing", async (_name, issuedAt) => {
    const unsubscribedAt = new Date(NOW - MINUTE);
    const logger = recordingLogger();
    const ctx = await setupModule({ subscriber: subscriber({ status: "unsubscribed", unsubscribedAt }) });

    const result = await ctx.confirmMailingListSubscription(confirmTokenIssuedAt(issuedAt(unsubscribedAt)), logger, NOW);

    expect(result).toMatchObject({ ok: false, error: { reason: "superseded", statusCode: 400, subscriberId: SUBSCRIBER_ID } });
    expect(ctx.updates).toEqual([]);
    expect(ctx.inserted).toEqual([]);
    // The refusal is the caller's to log, once; the error carries the id for it.
    expect(logger.info).not.toHaveBeenCalled();
  });

  it("is idempotent for an already-active subscriber: nothing written, no event", async () => {
    const ctx = await setupModule({ subscriber: subscriber({ status: "active" }) });

    const result = await ctx.confirmMailingListSubscription(confirmTokenIssuedAt(NOW), recordingLogger(), NOW);

    expect(result).toEqual({ ok: true, value: { confirmed: true, transition: "already_active" } });
    expect(ctx.updates).toEqual([]);
    expect(ctx.inserted).toEqual([]);
  });

  it("refuses the link with not_found when the subscriber was deleted, and writes nothing", async () => {
    const ctx = await setupModule({ subscriber: null });

    const result = await ctx.confirmMailingListSubscription(confirmTokenIssuedAt(NOW), recordingLogger(), NOW);

    expect(result).toMatchObject({ ok: false, error: { reason: "not_found", subscriberId: SUBSCRIBER_ID } });
    expect(ctx.inserted).toEqual([]);
  });

  it("refuses an expired link before opening a transaction", async () => {
    const ctx = await setupModule({ subscriber: subscriber({}) });

    const result = await ctx.confirmMailingListSubscription(
      confirmTokenIssuedAt(NOW - MAILING_LIST_CONFIRM_TOKEN_TTL_MS),
      recordingLogger(),
      NOW,
    );

    expect(result).toMatchObject({ ok: false, error: { reason: "expired" } });
    expect(ctx.mockTransaction).not.toHaveBeenCalled();
  });
});

describe("exportActiveMailingListCsv", () => {
  it("renders only the rows it was given, each with a freshly signed unsubscribe link for its own subscriber", async () => {
    const ctx = await setupModule({
      exportRows: [
        { id: SUBSCRIBER_ID, email: EMAIL, name: "=Jane", confirmedAt: new Date(NOW) },
        { id: OTHER_ID, email: "ann@example.com", name: "Ann", confirmedAt: new Date(NOW - MINUTE) },
      ],
    });

    const result = await ctx.exportActiveMailingListCsv();

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected an export");
    expect(result.value.rowCount).toBe(2);
    const lines = result.value.csv.split("\r\n");
    expect(lines[0]).toBe("name,email,confirmedAt,unsubscribeUrl");
    expect(lines[1]).toMatch(/^'=Jane,person@example\.com,2026-12-21T12:00:00\.000Z,http:\/\/localhost:3080\/unsubscribe\?token=/);
    expect(verifyUnsubscribeToken(lines[1]!.split("token=")[1]!, KEY_SOURCE)).toMatchObject({
      ok: true,
      value: { kind: "mailing_list", subscriberId: SUBSCRIBER_ID },
    });
    expect(verifyUnsubscribeToken(lines[2]!.split("token=")[1]!, KEY_SOURCE)).toMatchObject({
      ok: true,
      value: { kind: "mailing_list", subscriberId: OTHER_ID },
    });
  });
});

describe("adminUnsubscribeMailingListSubscriber", () => {
  it.each(["pending", "active"] as const)("moves a %s subscriber to unsubscribed and appends admin_unsubscribed", async (status) => {
    const ctx = await setupModule({ subscriber: subscriber({ status }) });

    const result = await ctx.adminUnsubscribeMailingListSubscriber(SUBSCRIBER_ID);

    expect(result).toEqual({ ok: true, value: { unsubscribed: true, changed: true } });
    expect(ctx.updates[0]).toMatchObject({ table: SUBSCRIBERS, values: { status: "unsubscribed" } });
    expect(ctx.updates[0]!.values).toHaveProperty("unsubscribedAt", expect.any(Date));
    expect(eventsOf(ctx.inserted)).toEqual([
      {
        id: expect.any(String),
        subscriberId: SUBSCRIBER_ID,
        eventType: "admin_unsubscribed",
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: null,
        source: "admin",
        createdAt: expect.any(Date),
      },
    ]);
  });

  it("leaves an already-unsubscribed subscriber as is", async () => {
    const ctx = await setupModule({ subscriber: subscriber({ status: "unsubscribed", unsubscribedAt: new Date(0) }) });

    const result = await ctx.adminUnsubscribeMailingListSubscriber(SUBSCRIBER_ID);

    expect(result).toEqual({ ok: true, value: { unsubscribed: true, changed: false } });
    expect(ctx.updates).toEqual([]);
    expect(ctx.inserted).toEqual([]);
  });

  it("answers 404 for an unknown subscriber without writing", async () => {
    const ctx = await setupModule({ subscriber: null });

    const result = await ctx.adminUnsubscribeMailingListSubscriber(OTHER_ID);

    expect(result).toMatchObject({ ok: false, error: { code: "NOT_FOUND", statusCode: 404 } });
    expect(ctx.inserted).toEqual([]);
    expect(ctx.updates).toEqual([]);
  });
});

describe("adminDeleteMailingListSubscriber", () => {
  it("deletes by id and reports it", async () => {
    const ctx = await setupModule({ deletedIds: [SUBSCRIBER_ID] });

    expect(await ctx.adminDeleteMailingListSubscriber(SUBSCRIBER_ID)).toEqual({ ok: true, value: { deleted: true } });
  });

  it("answers 404 when no row was deleted", async () => {
    const ctx = await setupModule({ deletedIds: [] });

    expect(await ctx.adminDeleteMailingListSubscriber(OTHER_ID)).toMatchObject({ ok: false, error: { statusCode: 404 } });
  });
});

describe("issueMailingListE2eTokens", () => {
  it("serves only the reserved mailing-list e2e namespace", async () => {
    const { MAILING_LIST_E2E_EMAIL_PATTERN } = await setupModule();

    for (const email of ["e2e-mailing-list-a1b2@example.com", "e2e-mailing-list-run-42-x@example.com"]) {
      expect(MAILING_LIST_E2E_EMAIL_PATTERN.test(email)).toBe(true);
    }
    for (const email of [
      "person@example.com",
      "e2e-join-someone@example.com",
      "e2e-mailing-list-a1b2@example.org",
      "E2E-mailing-list-a1b2@example.com",
      "e2e-mailing-list-@example.com",
      "e2e-mailing-list-A1@example.com",
    ]) {
      expect(MAILING_LIST_E2E_EMAIL_PATTERN.test(email)).toBe(false);
    }
  });

  it("refuses an address outside the namespace before consulting the database", async () => {
    const ctx = await setupModule({ subscriber: subscriber({}) });

    const result = await ctx.issueMailingListE2eTokens("real.person@example.com");

    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION_ERROR", statusCode: 400 } });
    expect(ctx.db.select).not.toHaveBeenCalled();
  });

  it("answers 404 for a reserved address that never signed up", async () => {
    const ctx = await setupModule({ subscriber: null });

    expect(await ctx.issueMailingListE2eTokens("e2e-mailing-list-nobody@example.com")).toMatchObject({
      ok: false,
      error: { statusCode: 404 },
    });
  });

  it("returns a confirmation token and an unsubscribe token that both verify for the subscriber", async () => {
    const ctx = await setupModule({ subscriber: subscriber({}) });

    const result = await ctx.issueMailingListE2eTokens("e2e-mailing-list-a1b2@example.com");

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected tokens");
    expect(result.value.subscriberId).toBe(SUBSCRIBER_ID);
    expect(verifyMailingListConfirmToken(result.value.confirmToken, KEY_SOURCE)).toMatchObject({
      ok: true,
      value: { subscriberId: SUBSCRIBER_ID, ...CONSENT },
    });
    expect(verifyUnsubscribeToken(result.value.unsubscribeToken, KEY_SOURCE)).toMatchObject({
      ok: true,
      value: { kind: "mailing_list", subscriberId: SUBSCRIBER_ID },
    });
  });
});

describe("resend cooldown", () => {
  it("is five minutes", async () => {
    const ctx = await setupModule();

    expect(ctx.MAILING_LIST_CONFIRMATION_RESEND_COOLDOWN_MS).toBe(5 * 60_000);
  });
});
