import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CreateStudioInquiry, StudioInquiryRecord } from "@snc/shared";

import { makeTestConfig } from "../helpers/test-constants.js";

const mockInsertValues = vi.fn();
const mockInsertReturning = vi.fn();
const mockSelectWhere = vi.fn();
const mockUpdateWhere = vi.fn();
const mockSendEmail = vi.fn();
const mockIsEmailConfigured = vi.fn();
const mockConfig = makeTestConfig({
  EMAIL_FROM: "S/NC <noreply@s-nc.org>",
  STUDIO_INQUIRY_EMAIL: "studio@example.org",
});
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

const record: StudioInquiryRecord = {
  id: "4b33c184-5965-4e3e-b06c-f7db0ebca848",
  name: "Jane Smith",
  bandOrProjectName: null,
  email: "jane@example.com",
  phone: null,
  preferredContactMethod: "email",
  musicLinks: null,
  background: null,
  services: ["recording"],
  projectType: null,
  projectDetails: null,
  availability: null,
  budgetRange: null,
  demoInterest: null,
  referralSource: null,
  newsletterOptIn: false,
  newsletterConsentTextVersion: null,
  newsletterPolicyVersion: null,
  status: "new",
  internalNotes: "",
  notifiedAt: null,
  updatedBy: null,
  createdAt: "2026-12-17T00:00:00.000Z",
  updatedAt: "2026-12-17T00:00:00.000Z",
};
const row = {
  ...record,
  notifiedAt: null,
  createdAt: new Date(record.createdAt),
  updatedAt: new Date(record.updatedAt),
};

const input: CreateStudioInquiry = {
  name: "Jane Smith",
  email: "jane@example.com",
  preferredContactMethod: "email",
  services: ["recording"],
  newsletterOptIn: false,
};

const setupService = async () => {
  vi.doMock("../../src/config.js", () => ({ config: mockConfig }));
  vi.doMock("../../src/db/connection.js", () => ({
    db: {
      insert: vi.fn(() => ({ values: mockInsertValues })),
      select: vi.fn(() => ({ from: vi.fn(() => ({ where: mockSelectWhere })) })),
      update: vi.fn(() => ({ set: vi.fn(() => ({ where: mockUpdateWhere })) })),
    },
  }));
  vi.doMock("../../src/email/send.js", () => ({
    sendEmail: mockSendEmail,
    isEmailConfigured: mockIsEmailConfigured,
  }));
  vi.doMock("../../src/lib/route-utils.js", () => ({ getFrontendBaseUrl: () => "https://snc.test" }));
  return import("../../src/services/studio-inquiries.js");
};

beforeEach(() => {
  vi.resetAllMocks();
  mockConfig.STUDIO_FREE_DEMO_ENABLED = true;
  mockInsertValues.mockReturnValue({ returning: mockInsertReturning });
  mockInsertReturning.mockResolvedValue([row]);
  mockSelectWhere.mockResolvedValue([{ count: 1 }]);
  mockUpdateWhere.mockResolvedValue(undefined);
  mockIsEmailConfigured.mockReturnValue(false);
  mockSendEmail.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.resetModules();
});

describe("submitStudioInquiry", () => {
  it("silently drops honeypot submissions before persistence or email", async () => {
    const { submitStudioInquiry } = await setupService();
    const result = await submitStudioInquiry({ ...input, contactRef: "bot" }, logger);
    expect(result).toEqual({ ok: true, value: { persisted: false } });
    expect(mockInsertValues).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith({ event: "studio_inquiry_honeypot_dropped" });
  });

  it("persists the lead when SMTP is unconfigured", async () => {
    const { submitStudioInquiry } = await setupService();
    const result = await submitStudioInquiry(input, logger);
    expect(result.ok).toBe(true);
    expect(mockInsertValues).toHaveBeenCalledOnce();
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith({ event: "studio_inquiry_email_skipped", inquiryId: record.id });
  });

  it("normalizes blanks, deduplicates services, and strips demo interest when disabled", async () => {
    mockConfig.STUDIO_FREE_DEMO_ENABLED = false;
    const { submitStudioInquiry } = await setupService();
    await submitStudioInquiry({
      ...input,
      bandOrProjectName: "  ",
      services: ["recording", "recording"],
      demoInterest: "yes",
    }, logger);
    expect(mockInsertValues).toHaveBeenCalledWith(expect.objectContaining({
      bandOrProjectName: null,
      services: ["recording"],
      demoInterest: null,
      newsletterConsentTextVersion: null,
      newsletterPolicyVersion: null,
    }));
  });

  it("sends notification and confirmation concurrently and stamps notification success", async () => {
    mockIsEmailConfigured.mockReturnValue(true);
    const { submitStudioInquiry } = await setupService();
    const result = await submitStudioInquiry(input, logger);
    expect(result.ok).toBe(true);
    expect(mockSendEmail).toHaveBeenCalledTimes(2);
    expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({
      to: "studio@example.org",
      replyTo: "jane@example.com",
    }));
    expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "jane@example.com" }));
    // Both deliveries are transactional: neither opts in to the List-Unsubscribe headers.
    for (const [sent] of mockSendEmail.mock.calls) {
      expect(sent).not.toHaveProperty("unsubscribeUrl");
    }
    expect(mockUpdateWhere).toHaveBeenCalledOnce();
  });

  it("still returns a persisted lead and logs no PII when delivery fails", async () => {
    mockIsEmailConfigured.mockReturnValue(true);
    mockSendEmail.mockRejectedValue(new Error("550 rejected jane@example.com"));
    const { submitStudioInquiry } = await setupService();
    const result = await submitStudioInquiry(input, logger);
    expect(result.ok).toBe(true);
    expect(logger.error).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledWith({
      event: "studio_inquiry_email_failed",
      inquiryId: record.id,
      emailKind: "studio_notification",
    });
    expect(JSON.stringify([...logger.error.mock.calls, ...logger.warn.mock.calls])).not.toContain("jane@example.com");
  });

  it("suppresses confirmation over the recipient cap but still notifies the studio", async () => {
    mockIsEmailConfigured.mockReturnValue(true);
    mockSelectWhere.mockResolvedValue([{ count: 3 }]);
    const { submitStudioInquiry, STUDIO_CONFIRMATION_CAP_24H } = await setupService();
    const result = await submitStudioInquiry(input, logger);
    expect(result.ok).toBe(true);
    expect(STUDIO_CONFIRMATION_CAP_24H).toBe(2);
    expect(mockSendEmail).toHaveBeenCalledOnce();
    expect(mockSendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "studio@example.org" }));
    expect(logger.warn).toHaveBeenCalledWith({
      event: "studio_inquiry_confirmation_suppressed",
      inquiryId: record.id,
      reason: "recipient_daily_cap",
    });
  });
});
