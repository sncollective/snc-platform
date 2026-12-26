import { afterEach, describe, expect, it, vi } from "vitest";

import { NOTIFICATION_EVENT_TYPES, PRIVACY_POLICY_VERSION } from "@snc/shared";

import {
  signMailingListUnsubscribeToken,
  signUnsubscribeToken,
} from "../../src/lib/unsubscribe-token.js";
import { TEST_CONFIG } from "../helpers/test-constants.js";

// ── Mock DB ──

const USER_ID = "user-1";
const SUBSCRIBER_ID = "subscriber-1";
const EMAIL = "person@example.com";
const KEY_SOURCE = { BETTER_AUTH_SECRET: TEST_CONFIG.BETTER_AUTH_SECRET };

const USERS = { table: "users" };
const SUBSCRIBERS = { table: "mailing_list_subscribers" };
const PREFERENCES = { table: "notification_preferences" };
const CONSENT_LOG = { table: "consent_log" };
const CONSENT_EVENTS = { table: "mailing_list_consent_events" };
const STUDIO_INQUIRIES = { table: "studio_inquiries" };

interface Inserted {
  readonly table: unknown;
  readonly values: unknown;
}

interface Updated {
  readonly table: unknown;
  readonly values: unknown;
}

interface Scenario {
  /** Accounts whose address matches; each needs `id` and `email`. */
  readonly accounts: ReadonlyArray<{ id: string; email: string }>;
  readonly subscriber: { id: string; email: string; status: "pending" | "active" | "unsubscribed" } | null;
}

/**
 * A `db` whose transaction hands the callback a tx that records every statement. Each
 * `select ... for <lock>` resolves from the scenario by table.
 */
const setupDb = (scenario: Scenario) => {
  const inserted: Inserted[] = [];
  const updates: Updated[] = [];
  const locks: Array<{ table: unknown; lock: string }> = [];
  const mockOnConflict = vi.fn().mockResolvedValue(undefined);

  const rowsFor = (table: unknown, lock: string): unknown[] => {
    if (table === USERS) return lock === "key share" ? [...scenario.accounts] : [];
    if (table === SUBSCRIBERS) return scenario.subscriber ? [scenario.subscriber] : [];
    return [];
  };

  const select = vi.fn(() => ({
    from: (table: unknown) => ({
      where: () => ({
        for: async (lock: string) => {
          locks.push({ table, lock });
          return rowsFor(table, lock);
        },
      }),
    }),
  }));
  const insert = vi.fn((table: unknown) => ({
    values: (values: unknown) => {
      inserted.push({ table, values });
      return { onConflictDoUpdate: mockOnConflict };
    },
  }));
  const update = vi.fn((table: unknown) => ({
    set: (values: unknown) => {
      updates.push({ table, values });
      return { where: vi.fn().mockResolvedValue(undefined) };
    },
  }));
  const tx = { select, insert, update };
  const mockTransaction = vi.fn(async (work: (t: typeof tx) => Promise<unknown>) => work(tx));
  return { mockTransaction, inserted, updates, locks, mockOnConflict };
};

const setupModule = async (scenario: Scenario) => {
  const db = setupDb(scenario);
  vi.doMock("../../src/config.js", () => ({ config: TEST_CONFIG }));
  vi.doMock("../../src/db/connection.js", () => ({ db: { transaction: db.mockTransaction } }));
  vi.doMock("../../src/db/schema/notification.schema.js", () => ({ notificationPreferences: PREFERENCES }));
  vi.doMock("../../src/db/schema/consent.schema.js", () => ({ consentLog: CONSENT_LOG }));
  vi.doMock("../../src/db/schema/user.schema.js", () => ({ users: USERS }));
  vi.doMock("../../src/db/schema/mailing-list.schema.js", () => ({
    mailingListSubscribers: SUBSCRIBERS,
    mailingListConsentEvents: CONSENT_EVENTS,
  }));
  vi.doMock("../../src/db/schema/studio.schema.js", () => ({ studioInquiries: STUDIO_INQUIRIES }));

  const { unsubscribeFromAllEmails } = await import("../../src/services/email-unsubscribe.js");
  return { ...db, unsubscribeFromAllEmails };
};

const tablesOf = (rows: readonly Inserted[]): string[] =>
  rows.map((row) => (row.table as { table: string }).table);

const WITHDRAWAL_ROW = {
  id: expect.stringMatching(/^[0-9a-f-]{36}$/),
  userId: USER_ID,
  consentType: "email_unsubscribe",
  policyVersion: PRIVACY_POLICY_VERSION,
  consentTextVersion: null,
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

// ── Tests ──

describe("unsubscribeFromAllEmails", () => {
  it("refuses an unverifiable token before opening a transaction", async () => {
    const { unsubscribeFromAllEmails, mockTransaction } = await setupModule({ accounts: [], subscriber: null });

    const result = await unsubscribeFromAllEmails("not-a-token", "web_unsubscribe");

    expect(result).toMatchObject({ ok: false, error: { reason: "malformed" } });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  describe("with a v: 1 user token", () => {
    it.each(["one_click_unsubscribe", "web_unsubscribe"] as const)(
      "opts the account out of every email event type and appends one %s audit row in one transaction",
      async (source) => {
        const { unsubscribeFromAllEmails, mockTransaction, inserted, locks, mockOnConflict } = await setupModule({
          accounts: [{ id: USER_ID, email: EMAIL }],
          subscriber: null,
        });

        const result = await unsubscribeFromAllEmails(signUnsubscribeToken(USER_ID, KEY_SOURCE), source);

        expect(result).toEqual({
          ok: true,
          value: { userId: USER_ID, subscriberId: null, applied: true },
        });
        expect(mockTransaction).toHaveBeenCalledTimes(1);
        // The user row is locked in key-share mode both to resolve the address and to write.
        expect(locks).toEqual([
          { table: USERS, lock: "key share" },
          { table: USERS, lock: "key share" },
          { table: SUBSCRIBERS, lock: "update" },
        ]);

        expect(tablesOf(inserted)).toEqual(["notification_preferences", "consent_log"]);
        expect(inserted[0]!.values).toEqual(
          NOTIFICATION_EVENT_TYPES.map((eventType) => ({
            userId: USER_ID,
            eventType,
            channel: "email",
            enabled: false,
          })),
        );
        expect(mockOnConflict).toHaveBeenCalledTimes(1);
        expect(mockOnConflict).toHaveBeenCalledWith(
          expect.objectContaining({ set: { enabled: false, updatedAt: expect.any(Date) } }),
        );
        expect(inserted[1]!.values).toEqual([{ ...WITHDRAWAL_ROW, source }]);
      },
    );

    it("also opts out the mailing-list subscriber who shares the address, in the same transaction", async () => {
      const { unsubscribeFromAllEmails, mockTransaction, inserted, updates } = await setupModule({
        accounts: [{ id: USER_ID, email: EMAIL }],
        subscriber: { id: SUBSCRIBER_ID, email: EMAIL, status: "active" },
      });

      const result = await unsubscribeFromAllEmails(signUnsubscribeToken(USER_ID, KEY_SOURCE), "one_click_unsubscribe");

      expect(result).toEqual({
        ok: true,
        value: { userId: USER_ID, subscriberId: null, applied: true },
      });
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(tablesOf(inserted)).toEqual(["notification_preferences", "consent_log", "mailing_list_consent_events"]);
      expect(updates.filter((row) => row.table === SUBSCRIBERS)).toEqual([
        {
          table: SUBSCRIBERS,
          values: { status: "unsubscribed", unsubscribedAt: expect.any(Date), updatedAt: expect.any(Date) },
        },
      ]);
      expect(inserted[2]!.values).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        subscriberId: SUBSCRIBER_ID,
        eventType: "unsubscribed",
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: null,
        source: "one_click_unsubscribe",
        createdAt: expect.any(Date),
      });
    });

    it("leaves a mailing-list subscriber who is already unsubscribed as is: no second event", async () => {
      const { unsubscribeFromAllEmails, inserted, updates } = await setupModule({
        accounts: [{ id: USER_ID, email: EMAIL }],
        subscriber: { id: SUBSCRIBER_ID, email: EMAIL, status: "unsubscribed" },
      });

      const result = await unsubscribeFromAllEmails(signUnsubscribeToken(USER_ID, KEY_SOURCE), "web_unsubscribe");

      expect(result).toMatchObject({ ok: true, value: { applied: true } });
      expect(tablesOf(inserted)).toEqual(["notification_preferences", "consent_log"]);
      expect(updates.filter((row) => row.table === SUBSCRIBERS)).toEqual([]);
    });

    it("clears Studio newsletter opt-in and its consent evidence for the same address", async () => {
      const { unsubscribeFromAllEmails, updates } = await setupModule({
        accounts: [{ id: USER_ID, email: EMAIL.toUpperCase() }],
        subscriber: null,
      });

      const result = await unsubscribeFromAllEmails(signUnsubscribeToken(USER_ID, KEY_SOURCE), "one_click_unsubscribe");

      expect(result).toMatchObject({ ok: true, value: { applied: true } });
      expect(updates).toContainEqual({
        table: STUDIO_INQUIRIES,
        values: {
          newsletterOptIn: false,
          newsletterConsentTextVersion: null,
          newsletterPolicyVersion: null,
          updatedAt: expect.any(Date),
        },
      });
    });

    it("writes nothing for a user that no longer exists, and still reports success", async () => {
      const { unsubscribeFromAllEmails, mockTransaction, inserted, locks } = await setupModule({
        accounts: [],
        subscriber: { id: SUBSCRIBER_ID, email: EMAIL, status: "active" },
      });

      const result = await unsubscribeFromAllEmails(signUnsubscribeToken(USER_ID, KEY_SOURCE), "one_click_unsubscribe");

      // The address cannot be resolved without the account, so the mailing list is not consulted.
      expect(result).toEqual({ ok: true, value: { userId: USER_ID, subscriberId: null, applied: false } });
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(locks).toEqual([{ table: USERS, lock: "key share" }]);
      expect(inserted).toEqual([]);
    });
  });

  describe("with a v: 2 mailing-list token", () => {
    it("opts out the subscriber and the account that shares the address, in one transaction", async () => {
      const { unsubscribeFromAllEmails, mockTransaction, inserted, updates, locks } = await setupModule({
        accounts: [{ id: USER_ID, email: EMAIL.toUpperCase() }],
        subscriber: { id: SUBSCRIBER_ID, email: EMAIL, status: "active" },
      });

      const result = await unsubscribeFromAllEmails(
        signMailingListUnsubscribeToken(SUBSCRIBER_ID, KEY_SOURCE),
        "one_click_unsubscribe",
      );

      expect(result).toEqual({
        ok: true,
        value: { userId: null, subscriberId: SUBSCRIBER_ID, applied: true },
      });
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      // The subscriber row is locked for the address, then both stores are matched by it.
      expect(locks).toEqual([
        { table: SUBSCRIBERS, lock: "update" },
        { table: USERS, lock: "key share" },
        { table: SUBSCRIBERS, lock: "update" },
      ]);
      expect(tablesOf(inserted)).toEqual(["notification_preferences", "consent_log", "mailing_list_consent_events"]);
      expect((inserted[0]!.values as Array<{ userId: string }>)[0]).toMatchObject({ userId: USER_ID, enabled: false });
      expect((inserted[1]!.values as Array<{ userId: string }>)[0]).toMatchObject({ userId: USER_ID, source: "one_click_unsubscribe" });
      expect(updates[0]).toMatchObject({ table: SUBSCRIBERS, values: { status: "unsubscribed" } });
    });

    it("opts out the subscriber alone when no account has the address", async () => {
      const { unsubscribeFromAllEmails, inserted, updates } = await setupModule({
        accounts: [],
        subscriber: { id: SUBSCRIBER_ID, email: EMAIL, status: "pending" },
      });

      const result = await unsubscribeFromAllEmails(
        signMailingListUnsubscribeToken(SUBSCRIBER_ID, KEY_SOURCE),
        "web_unsubscribe",
      );

      expect(result).toEqual({
        ok: true,
        value: { userId: null, subscriberId: SUBSCRIBER_ID, applied: true },
      });
      expect(tablesOf(inserted)).toEqual(["mailing_list_consent_events"]);
      expect(inserted[0]!.values).toMatchObject({ subscriberId: SUBSCRIBER_ID, source: "web_unsubscribe" });
      expect(updates[0]!.values).toMatchObject({ status: "unsubscribed" });
    });

    it("reports applied without writing when the subscriber is already unsubscribed and no account matches", async () => {
      const { unsubscribeFromAllEmails, inserted, updates } = await setupModule({
        accounts: [],
        subscriber: { id: SUBSCRIBER_ID, email: EMAIL, status: "unsubscribed" },
      });

      const result = await unsubscribeFromAllEmails(
        signMailingListUnsubscribeToken(SUBSCRIBER_ID, KEY_SOURCE),
        "web_unsubscribe",
      );

      expect(result).toEqual({
        ok: true,
        value: { userId: null, subscriberId: SUBSCRIBER_ID, applied: true },
      });
      expect(inserted).toEqual([]);
      expect(updates.filter((row) => row.table === SUBSCRIBERS)).toEqual([]);
    });

    it("writes nothing for a subscriber that no longer exists, and still reports success", async () => {
      const { unsubscribeFromAllEmails, mockTransaction, inserted, locks } = await setupModule({
        accounts: [{ id: USER_ID, email: EMAIL }],
        subscriber: null,
      });

      const result = await unsubscribeFromAllEmails(
        signMailingListUnsubscribeToken(SUBSCRIBER_ID, KEY_SOURCE),
        "one_click_unsubscribe",
      );

      expect(result).toEqual({ ok: true, value: { userId: null, subscriberId: SUBSCRIBER_ID, applied: false } });
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(locks).toEqual([{ table: SUBSCRIBERS, lock: "update" }]);
      expect(inserted).toEqual([]);
    });
  });

  it.each([
    ["a user token", signUnsubscribeToken(USER_ID, KEY_SOURCE)],
    ["a mailing-list token", signMailingListUnsubscribeToken(SUBSCRIBER_ID, KEY_SOURCE)],
  ])("lets a failing transaction propagate with %s, so nothing is reported as unsubscribed", async (_name, token) => {
    const { unsubscribeFromAllEmails, mockTransaction } = await setupModule({
      accounts: [{ id: USER_ID, email: EMAIL }],
      subscriber: { id: SUBSCRIBER_ID, email: EMAIL, status: "active" },
    });
    mockTransaction.mockRejectedValueOnce(new Error("Database unavailable"));

    await expect(unsubscribeFromAllEmails(token, "web_unsubscribe")).rejects.toThrow("Database unavailable");
  });
});
