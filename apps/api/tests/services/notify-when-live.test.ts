import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CURRENT_JOIN_CONSENT_TEXT_VERSION, CURRENT_NOTIFY_CONSENT_TEXT_VERSION } from "@snc/shared";

const mockSubscriptionValues = vi.fn();
const mockSubscriptionConflict = vi.fn();
const mockConsentValues = vi.fn();
const mockInsert = vi.fn();
const mockSelectLimit = vi.fn();
const mockSelectWhere = vi.fn();
const mockSelectFrom = vi.fn();
const mockSelect = vi.fn();
const mockDb = { insert: mockInsert, select: mockSelect };

const mockSubscriptionTable = { tableName: "channel_notify_subscriptions" };
const mockConsentLogTable = { tableName: "consent_log" };

const setupService = async () => {
  vi.doMock("../../src/db/connection.js", () => ({ db: mockDb }));
  vi.doMock("../../src/db/schema/notification.schema.js", () => ({
    channelNotifySubscriptions: mockSubscriptionTable,
  }));
  vi.doMock("../../src/db/schema/consent.schema.js", () => ({
    consentLog: mockConsentLogTable,
  }));
  vi.doMock("../../src/db/schema/streaming.schema.js", () => ({
    channels: { id: {} },
  }));

  return await import("../../src/services/notify-when-live.js");
};

beforeEach(() => {
  vi.resetAllMocks();

  mockInsert.mockImplementation((table) => {
    if (table === mockSubscriptionTable) return { values: mockSubscriptionValues };
    if (table === mockConsentLogTable) return { values: mockConsentValues };
    throw new Error("Unexpected insert table");
  });
  mockSubscriptionValues.mockReturnValue({ onConflictDoNothing: mockSubscriptionConflict });
  mockSubscriptionConflict.mockResolvedValue(undefined);
  mockConsentValues.mockResolvedValue(undefined);
  mockSelect.mockReturnValue({ from: mockSelectFrom });
  mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
  mockSelectWhere.mockReturnValue({ limit: mockSelectLimit });
  mockSelectLimit.mockResolvedValue([{ id: "channel-123" }]);
});

afterEach(() => {
  vi.resetModules();
});

describe("subscribeToChannel", () => {
  it("subscribes and appends consent with the exact consent text version", async () => {
    const { subscribeToChannel } = await setupService();

    const result = await subscribeToChannel(
      "user-123",
      "channel-123",
      "policy-2026-06-15",
      CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
    );

    expect(result.ok).toBe(true);
    expect(mockSubscriptionValues).toHaveBeenCalledWith({
      userId: "user-123",
      channelId: "channel-123",
    });
    expect(mockSubscriptionConflict).toHaveBeenCalledOnce();
    expect(mockConsentValues).toHaveBeenCalledWith({
      id: expect.any(String),
      userId: "user-123",
      consentType: "email-contact",
      policyVersion: "policy-2026-06-15",
      consentTextVersion: CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
      source: "notify:channel-123",
    });
  });

  it("returns 400 without subscribing or appending consent for an unknown text version", async () => {
    const { subscribeToChannel } = await setupService();

    const result = await subscribeToChannel(
      "user-123",
      "channel-123",
      "policy-2026-06-15",
      "unregistered-consent-copy",
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("VALIDATION_ERROR");
      expect(result.error.statusCode).toBe(400);
    }
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("returns 400 without touching the database for the join surface's registered consent text version", async () => {
    const { subscribeToChannel } = await setupService();

    const result = await subscribeToChannel(
      "user-123",
      "channel-123",
      "policy-2026-06-15",
      CURRENT_JOIN_CONSENT_TEXT_VERSION,
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("VALIDATION_ERROR");
    expect(result.error.statusCode).toBe(400);
    expect(mockSelect).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("returns 404 without appending consent when the channel does not exist", async () => {
    mockSelectLimit.mockResolvedValueOnce([]);
    const { subscribeToChannel } = await setupService();

    const result = await subscribeToChannel(
      "user-123",
      "missing-channel",
      "policy-2026-06-15",
      CURRENT_NOTIFY_CONSENT_TEXT_VERSION,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.statusCode).toBe(404);
    expect(mockInsert).not.toHaveBeenCalled();
  });
});
