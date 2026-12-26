import { afterEach, describe, expect, it, vi } from "vitest";

const SUBSCRIBERS = {
  table: "mailing_list_subscribers",
  id: { name: "id" },
  status: { name: "status" },
  lastConfirmationSentAt: { name: "last_confirmation_sent_at" },
  createdAt: { name: "created_at" },
};
const SESSIONS = {
  table: "sessions",
  id: { name: "id" },
  expiresAt: { name: "expires_at" },
};
const VERIFICATIONS = {
  table: "verifications",
  id: { name: "id" },
  expiresAt: { name: "expires_at" },
};

const NOW = new Date("2026-12-26T12:00:00.000Z");

const setupModule = async () => {
  const deletedIds = new Map<unknown, string[]>([
    [SUBSCRIBERS, ["pending-1", "pending-2"]],
    [SESSIONS, ["session-1"]],
    [VERIFICATIONS, []],
  ]);
  const conditions: Array<{ table: unknown; condition: unknown }> = [];
  const mockDelete = vi.fn((table: unknown) => ({
    where: (condition: unknown) => {
      conditions.push({ table, condition });
      return { returning: async () => (deletedIds.get(table) ?? []).map((id) => ({ id })) };
    },
  }));
  const mockAnd = vi.fn((...parts: unknown[]) => ({ operator: "and", parts }));
  const mockEq = vi.fn((column: unknown, value: unknown) => ({ operator: "eq", column, value }));
  const mockLt = vi.fn((column: unknown, value: unknown) => ({ operator: "lt", column, value }));
  const mockLte = vi.fn((column: unknown, value: unknown) => ({ operator: "lte", column, value }));
  const mockSql = vi.fn((_strings: TemplateStringsArray, ...values: unknown[]) => ({
    operator: "coalesce",
    values,
  }));

  vi.doMock("drizzle-orm", () => ({ and: mockAnd, eq: mockEq, lt: mockLt, lte: mockLte, sql: mockSql }));
  vi.doMock("../../src/db/connection.js", () => ({ db: { delete: mockDelete } }));
  vi.doMock("../../src/db/schema/mailing-list.schema.js", () => ({ mailingListSubscribers: SUBSCRIBERS }));
  vi.doMock("../../src/db/schema/user.schema.js", () => ({ sessions: SESSIONS, verifications: VERIFICATIONS }));

  const service = await import("../../src/services/privacy-maintenance.js");
  return { ...service, conditions, mockDelete, mockAnd, mockEq, mockLt, mockLte, mockSql };
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("cleanupExpiredRecords", () => {
  it("purges only pending signups older than 48 hours and auth rows at their expiry", async () => {
    const { cleanupExpiredRecords, conditions, mockDelete, mockEq, mockLt, mockLte, mockSql } = await setupModule();

    const result = await cleanupExpiredRecords(NOW);

    expect(result).toEqual({ pendingMailingListSubscribers: 2, sessions: 1, verifications: 0 });
    expect(mockDelete.mock.calls.map(([table]) => table)).toEqual([SUBSCRIBERS, SESSIONS, VERIFICATIONS]);
    expect(mockEq).toHaveBeenCalledWith(SUBSCRIBERS.status, "pending");
    expect(mockSql).toHaveBeenCalledWith(
      expect.anything(),
      SUBSCRIBERS.lastConfirmationSentAt,
      SUBSCRIBERS.createdAt,
    );
    expect(mockLt).toHaveBeenCalledWith(
      { operator: "coalesce", values: [SUBSCRIBERS.lastConfirmationSentAt, SUBSCRIBERS.createdAt] },
      "2026-12-24T12:00:00.000Z",
    );
    expect(mockLte).toHaveBeenCalledWith(SESSIONS.expiresAt, NOW);
    expect(mockLte).toHaveBeenCalledWith(VERIFICATIONS.expiresAt, NOW);
    expect(conditions).toHaveLength(3);
  });
});
