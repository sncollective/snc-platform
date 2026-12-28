import { afterEach, describe, expect, it, vi } from "vitest";

const SUBSCRIBERS = {
  table: "mailing_list_subscribers",
  id: { name: "id" },
  status: { name: "status" },
  unsubscribedAt: { name: "unsubscribed_at" },
  lastConfirmationSentAt: { name: "last_confirmation_sent_at" },
  createdAt: { name: "created_at" },
};
const STUDIO_INQUIRIES = {
  table: "studio_inquiries",
  id: { name: "id" },
  status: { name: "status" },
  updatedAt: { name: "updated_at" },
};
const INVITE_TOKENS = {
  table: "invite_tokens",
  id: { name: "id" },
  expiresAt: { name: "expires_at" },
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
  const deletedIds = new Map<unknown, string[][]>([
    [SUBSCRIBERS, [["pending-1", "pending-2"], ["unsubscribed-1"]]],
    [STUDIO_INQUIRIES, [["archived-1", "archived-2"]]],
    [INVITE_TOKENS, [["invite-1"]]],
    [SESSIONS, [["session-1"]]],
    [VERIFICATIONS, [[]]],
  ]);
  const deleteCallCounts = new Map<unknown, number>();
  const conditions: Array<{ table: unknown; condition: unknown }> = [];
  const mockDelete = vi.fn((table: unknown) => ({
    where: (condition: unknown) => {
      conditions.push({ table, condition });
      const callIndex = deleteCallCounts.get(table) ?? 0;
      deleteCallCounts.set(table, callIndex + 1);
      return {
        returning: async () => (deletedIds.get(table)?.[callIndex] ?? []).map((id) => ({ id })),
      };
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
  vi.doMock("../../src/db/schema/invite.schema.js", () => ({ inviteTokens: INVITE_TOKENS }));
  vi.doMock("../../src/db/schema/mailing-list.schema.js", () => ({ mailingListSubscribers: SUBSCRIBERS }));
  vi.doMock("../../src/db/schema/studio.schema.js", () => ({ studioInquiries: STUDIO_INQUIRIES }));
  vi.doMock("../../src/db/schema/user.schema.js", () => ({ sessions: SESSIONS, verifications: VERIFICATIONS }));

  const service = await import("../../src/services/privacy-maintenance.js");
  return { ...service, conditions, mockDelete, mockAnd, mockEq, mockLt, mockLte, mockSql };
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("cleanupExpiredRecords", () => {
  it("applies every retention predicate concurrently and returns all six deletion counts", async () => {
    const {
      ARCHIVED_STUDIO_INQUIRY_RETENTION_MS,
      EXPIRED_INVITE_RETENTION_MS,
      PENDING_MAILING_LIST_RETENTION_MS,
      UNSUBSCRIBED_MAILING_LIST_RETENTION_MS,
      cleanupExpiredRecords,
      conditions,
      mockDelete,
      mockEq,
      mockLt,
      mockLte,
      mockSql,
    } = await setupModule();

    const result = await cleanupExpiredRecords(NOW);

    expect(PENDING_MAILING_LIST_RETENTION_MS).toBe(48 * 60 * 60 * 1_000);
    expect(UNSUBSCRIBED_MAILING_LIST_RETENTION_MS).toBe(90 * 24 * 60 * 60 * 1_000);
    expect(ARCHIVED_STUDIO_INQUIRY_RETENTION_MS).toBe(365 * 24 * 60 * 60 * 1_000);
    expect(EXPIRED_INVITE_RETENTION_MS).toBe(30 * 24 * 60 * 60 * 1_000);
    expect(result).toEqual({
      pendingMailingListSubscribers: 2,
      unsubscribedMailingListSubscribers: 1,
      archivedStudioInquiries: 2,
      expiredInviteTokens: 1,
      sessions: 1,
      verifications: 0,
    });
    expect(mockDelete.mock.calls.map(([table]) => table)).toEqual([
      SUBSCRIBERS,
      SUBSCRIBERS,
      STUDIO_INQUIRIES,
      INVITE_TOKENS,
      SESSIONS,
      VERIFICATIONS,
    ]);
    expect(mockEq).toHaveBeenCalledWith(SUBSCRIBERS.status, "pending");
    expect(mockEq).toHaveBeenCalledWith(SUBSCRIBERS.status, "unsubscribed");
    expect(mockEq).toHaveBeenCalledWith(STUDIO_INQUIRIES.status, "archived");
    expect(mockSql).toHaveBeenCalledWith(
      expect.anything(),
      SUBSCRIBERS.lastConfirmationSentAt,
      SUBSCRIBERS.createdAt,
    );
    expect(mockLt).toHaveBeenCalledWith(
      { operator: "coalesce", values: [SUBSCRIBERS.lastConfirmationSentAt, SUBSCRIBERS.createdAt] },
      "2026-12-24T12:00:00.000Z",
    );
    expect(mockLt).toHaveBeenCalledWith(SUBSCRIBERS.unsubscribedAt, new Date("2026-09-27T12:00:00.000Z"));
    expect(mockLt).toHaveBeenCalledWith(STUDIO_INQUIRIES.updatedAt, new Date("2025-12-26T12:00:00.000Z"));
    expect(mockLt).toHaveBeenCalledWith(INVITE_TOKENS.expiresAt, new Date("2026-11-26T12:00:00.000Z"));
    expect(mockLte).toHaveBeenCalledWith(SESSIONS.expiresAt, NOW);
    expect(mockLte).toHaveBeenCalledWith(VERIFICATIONS.expiresAt, NOW);
    expect(conditions).toHaveLength(6);
  });
});
