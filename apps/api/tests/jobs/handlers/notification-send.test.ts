import { describe, it, expect, vi, afterEach } from "vitest";

import type { NotificationEventType } from "@snc/shared";

import { verifyUnsubscribeToken } from "../../../src/lib/unsubscribe-token.js";
import {
  TEST_BETTER_AUTH_SECRET,
  TEST_CONFIG,
} from "../../helpers/test-constants.js";

// ── Fixtures ──

const makeJob = (data: Record<string, unknown> = {}) => ({
  id: "pg-boss-job-1",
  name: "notification/send",
  data: {
    jobId: "notif-job-1",
    userId: "user-1",
    email: "fan@test.com",
    name: "Fan User",
    eventType: "go_live",
    payload: { creatorName: "Test Creator", liveUrl: "https://example.com/live" },
    ...data,
  },
});

// ── Module Setup ──

// The templates run for real: the link each one renders is part of what is under test.
const setupModule = async () => {
  const mockUpdateWhere = vi.fn().mockResolvedValue(undefined);
  const mockUpdateSet = vi.fn(() => ({ where: mockUpdateWhere }));
  const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));
  const mockDb = { update: mockUpdate };

  const mockSendEmail = vi.fn().mockResolvedValue(undefined);
  const mockIsEmailConfigured = vi.fn().mockReturnValue(true);

  const mockLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  };

  vi.doMock("../../../src/config.js", () => ({ config: TEST_CONFIG }));
  vi.doMock("../../../src/db/connection.js", () => ({ db: mockDb }));
  vi.doMock("../../../src/db/schema/notification.schema.js", () => ({
    notificationJobs: { id: {}, attempts: {} },
  }));
  // Only the web origin the links are built on is stubbed; signing runs for real against the
  // test config's secret.
  vi.doMock("../../../src/lib/route-utils.js", () => ({
    getFrontendBaseUrl: () => "https://snc.test",
  }));
  vi.doMock("../../../src/email/send.js", () => ({
    sendEmail: mockSendEmail,
    isEmailConfigured: mockIsEmailConfigured,
  }));
  vi.doMock("../../../src/logging/logger.js", () => ({
    rootLogger: mockLogger,
  }));

  const { handleNotificationSend } = await import(
    "../../../src/jobs/handlers/notification-send.js"
  );

  return {
    handleNotificationSend,
    mockUpdate,
    mockUpdateSet,
    mockUpdateWhere,
    mockSendEmail,
    mockIsEmailConfigured,
    mockLogger,
  };
};

/** What the handler handed to `sendEmail`, which must have been called exactly once. */
const singleSentEmail = (mockSendEmail: ReturnType<typeof vi.fn>): Record<string, string> => {
  expect(mockSendEmail).toHaveBeenCalledTimes(1);
  const [sent] = mockSendEmail.mock.calls[0] ?? [];
  return sent as Record<string, string>;
};

const tokenOf = (url: string): string => {
  const token = new URL(url).searchParams.get("token");
  if (token === null) throw new Error(`No token in ${url}`);
  return token;
};

// ── Tests ──

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("handleNotificationSend", () => {
  it("sends email and marks job as sent on success", async () => {
    const { handleNotificationSend, mockSendEmail, mockUpdateSet, mockLogger } = await setupModule();
    const job = makeJob();

    await handleNotificationSend([job as any]);

    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "fan@test.com" }),
    );
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: "sent" }),
    );
    expect(mockLogger.info).toHaveBeenCalledWith(
      { jobId: "notif-job-1", userId: "user-1", eventType: "go_live" },
      "Notification sent",
    );
  });

  it.each([
    {
      eventType: "go_live" as NotificationEventType,
      payload: { creatorName: "Test Creator", liveUrl: "https://example.com/live" },
    },
    {
      eventType: "new_content" as NotificationEventType,
      payload: {
        creatorName: "Creator",
        contentTitle: "My Video",
        contentUrl: "https://example.com/video",
      },
    },
    {
      eventType: "channel_go_live" as NotificationEventType,
      payload: { channelName: "Test Channel", liveUrl: "https://example.com/live" },
    },
  ])(
    "gives a $eventType email a one-click header and a footer link for the same recipient token",
    async ({ eventType, payload }) => {
      const { handleNotificationSend, mockSendEmail } = await setupModule();

      await handleNotificationSend([makeJob({ eventType, payload }) as any]);

      const sent = singleSentEmail(mockSendEmail);

      // The RFC 8058 header address carries a token signed for this recipient.
      const token = tokenOf(sent.unsubscribeUrl ?? "");
      expect(sent.unsubscribeUrl).toBe(`https://snc.test/api/email/unsubscribe?token=${token}`);
      expect(
        verifyUnsubscribeToken(token, { BETTER_AUTH_SECRET: TEST_BETTER_AUTH_SECRET }),
      ).toEqual({
        ok: true,
        value: { kind: "user", userId: "user-1", expiresAt: expect.any(Number) },
      });

      // The body link opens the confirmation page with that same token, in HTML and in text.
      const footerUrl = `https://snc.test/unsubscribe?token=${token}`;
      expect(sent.html).toContain(`href="${footerUrl}"`);
      expect(sent.html).toContain(">Unsubscribe from all emails</a>");
      expect(sent.text).toContain(`Unsubscribe from all emails: ${footerUrl}`);
    },
  );

  it("fails the job without sending when no token can be signed for the recipient", async () => {
    const { handleNotificationSend, mockSendEmail, mockUpdateSet, mockLogger } = await setupModule();

    // A marketing email without a working unsubscribe link must not go out.
    await expect(handleNotificationSend([makeJob({ userId: "" }) as any])).rejects.toThrow(
      "User id must be between 1 and 128 characters",
    );

    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: "failed" }),
    );
    expect(mockLogger.error).toHaveBeenCalledWith(
      {
        jobId: "notif-job-1",
        userId: "",
        eventType: "go_live",
        error: "User id must be between 1 and 128 characters",
      },
      "Notification send failed",
    );
  });

  it("does not retry a delivered email when recording its sent status fails", async () => {
    const { handleNotificationSend, mockSendEmail, mockUpdateSet, mockUpdateWhere, mockLogger } =
      await setupModule();
    mockUpdateWhere.mockRejectedValueOnce(new Error("Database unavailable"));

    await expect(handleNotificationSend([makeJob() as any])).resolves.toBeUndefined();

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    expect(mockUpdateSet).toHaveBeenCalledTimes(1);
    expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ status: "sent" }));
    expect(mockLogger.error).toHaveBeenCalledWith(
      {
        jobId: "notif-job-1",
        userId: "user-1",
        eventType: "go_live",
        error: "Database unavailable",
      },
      "Notification sent but status update failed",
    );
  });

  it("marks job as failed when email is not configured", async () => {
    const { handleNotificationSend, mockIsEmailConfigured, mockSendEmail, mockUpdateSet } =
      await setupModule();
    mockIsEmailConfigured.mockReturnValueOnce(false);

    await handleNotificationSend([makeJob() as any]);

    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: "failed", lastError: "Email not configured" }),
    );
  });

  it("marks job as failed and rethrows on send error", async () => {
    const { handleNotificationSend, mockSendEmail, mockUpdateSet, mockLogger } = await setupModule();
    mockSendEmail.mockRejectedValueOnce(new Error("SMTP error"));

    await expect(handleNotificationSend([makeJob() as any])).rejects.toThrow("SMTP error");

    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: "failed", lastError: "SMTP error" }),
    );
    expect(mockLogger.error).toHaveBeenCalledWith(
      {
        jobId: "notif-job-1",
        userId: "user-1",
        eventType: "go_live",
        error: "SMTP error",
      },
      "Notification send failed",
    );
  });

  it("handles new_content event type", async () => {
    const { handleNotificationSend, mockSendEmail, mockUpdateSet } = await setupModule();
    const job = makeJob({
      eventType: "new_content",
      payload: {
        creatorName: "Creator",
        contentTitle: "My Video",
        contentUrl: "https://example.com/video",
      },
    });

    await handleNotificationSend([job as any]);

    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "fan@test.com" }),
    );
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({ status: "sent" }),
    );
  });
});
