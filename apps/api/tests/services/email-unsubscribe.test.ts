import { afterEach, describe, expect, it, vi } from "vitest";

import { NOTIFICATION_EVENT_TYPES, PRIVACY_POLICY_VERSION } from "@snc/shared";

import { signUnsubscribeToken } from "../../src/lib/unsubscribe-token.js";
import { TEST_CONFIG } from "../helpers/test-constants.js";

// ── Mock DB ──

const USER_ID = "user-1";
const KEY_SOURCE = { BETTER_AUTH_SECRET: TEST_CONFIG.BETTER_AUTH_SECRET };

interface Inserted {
  readonly table: unknown;
  readonly values: unknown;
}

/** A `db` whose transaction hands the callback a tx that records every statement. */
const setupDb = (userExists: boolean) => {
  const inserted: Inserted[] = [];
  const mockFor = vi.fn().mockResolvedValue(userExists ? [{ id: USER_ID }] : []);
  const mockWhere = vi.fn(() => ({ for: mockFor }));
  const mockFrom = vi.fn(() => ({ where: mockWhere }));
  const mockSelect = vi.fn(() => ({ from: mockFrom }));
  const mockOnConflict = vi.fn().mockResolvedValue(undefined);
  const mockInsert = vi.fn((table: unknown) => ({
    values: (values: unknown) => {
      inserted.push({ table, values });
      return { onConflictDoUpdate: mockOnConflict };
    },
  }));
  const tx = { select: mockSelect, insert: mockInsert };
  const mockTransaction = vi.fn(async (work: (t: typeof tx) => Promise<void>) => work(tx));
  return { mockTransaction, inserted, mockFor, mockOnConflict };
};

const setupModule = async (userExists: boolean) => {
  const db = setupDb(userExists);
  vi.doMock("../../src/config.js", () => ({ config: TEST_CONFIG }));
  vi.doMock("../../src/db/connection.js", () => ({ db: { transaction: db.mockTransaction } }));
  vi.doMock("../../src/db/schema/notification.schema.js", () => ({
    notificationPreferences: { table: "notification_preferences" },
  }));
  vi.doMock("../../src/db/schema/consent.schema.js", () => ({
    consentLog: { table: "consent_log" },
  }));
  vi.doMock("../../src/db/schema/user.schema.js", () => ({ users: { table: "users" } }));

  const { unsubscribeFromAllEmails } = await import("../../src/services/email-unsubscribe.js");
  return { ...db, unsubscribeFromAllEmails };
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

// ── Tests ──

describe("unsubscribeFromAllEmails", () => {
  it("refuses an unverifiable token before opening a transaction", async () => {
    const { unsubscribeFromAllEmails, mockTransaction } = await setupModule(true);

    const result = await unsubscribeFromAllEmails("not-a-token", "web_unsubscribe");

    expect(result).toMatchObject({ ok: false, error: { reason: "malformed" } });
    expect(mockTransaction).not.toHaveBeenCalled();
  });

  it.each(["one_click_unsubscribe", "web_unsubscribe"] as const)(
    "opts the user out of every email event type and appends one %s audit row in one transaction",
    async (source) => {
      const { unsubscribeFromAllEmails, mockTransaction, inserted, mockFor, mockOnConflict } =
        await setupModule(true);

      const result = await unsubscribeFromAllEmails(
        signUnsubscribeToken(USER_ID, KEY_SOURCE),
        source,
      );

      expect(result).toEqual({ ok: true, value: { userId: USER_ID, applied: true } });
      expect(mockTransaction).toHaveBeenCalledTimes(1);
      // The user row is locked while the transaction writes, so a concurrent account
      // deletion cannot slip between the existence check and the foreign keys.
      expect(mockFor).toHaveBeenCalledWith("key share");

      expect(inserted).toHaveLength(2);
      const [preferences, consent] = inserted as [Inserted & { table: { table: string } }, Inserted & { table: { table: string } }];

      expect(preferences.table.table).toBe("notification_preferences");
      expect(preferences.values).toEqual(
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

      expect(consent.table.table).toBe("consent_log");
      expect(consent.values).toEqual({
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        userId: USER_ID,
        consentType: "email_unsubscribe",
        policyVersion: PRIVACY_POLICY_VERSION,
        consentTextVersion: null,
        source,
      });
    },
  );

  it("writes nothing for a user that no longer exists, and still reports success", async () => {
    const { unsubscribeFromAllEmails, mockTransaction, inserted } = await setupModule(false);

    const result = await unsubscribeFromAllEmails(
      signUnsubscribeToken(USER_ID, KEY_SOURCE),
      "one_click_unsubscribe",
    );

    expect(result).toEqual({ ok: true, value: { userId: USER_ID, applied: false } });
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    expect(inserted).toEqual([]);
  });

  it("lets a failing transaction propagate, so nothing is reported as unsubscribed", async () => {
    const { unsubscribeFromAllEmails, mockTransaction } = await setupModule(true);
    mockTransaction.mockRejectedValueOnce(new Error("Database unavailable"));

    await expect(
      unsubscribeFromAllEmails(signUnsubscribeToken(USER_ID, KEY_SOURCE), "web_unsubscribe"),
    ).rejects.toThrow("Database unavailable");
  });
});
