import type { Job } from "pg-boss";
import { afterEach, describe, expect, it, vi } from "vitest";

const COUNTS = {
  pendingMailingListSubscribers: 2,
  unsubscribedMailingListSubscribers: 3,
  archivedStudioInquiries: 4,
  expiredInviteTokens: 5,
  sessions: 6,
  verifications: 7,
} as const;

const setupModule = async () => {
  const mockCleanupExpiredRecords = vi.fn().mockResolvedValue(COUNTS);
  const mockInfo = vi.fn();
  const mockChild = vi.fn(() => ({ info: mockInfo }));

  vi.doMock("../../../src/logging/logger.js", () => ({
    rootLogger: { child: mockChild },
  }));
  vi.doMock("../../../src/services/privacy-maintenance.js", () => ({
    cleanupExpiredRecords: mockCleanupExpiredRecords,
  }));

  const { handlePrivacyMaintenance } = await import("../../../src/jobs/handlers/privacy-maintenance.js");
  return { handlePrivacyMaintenance, mockCleanupExpiredRecords, mockChild, mockInfo };
};

afterEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
});

describe("handlePrivacyMaintenance", () => {
  it("logs all six structured counts with job context and no record data", async () => {
    const { handlePrivacyMaintenance, mockCleanupExpiredRecords, mockChild, mockInfo } = await setupModule();

    await handlePrivacyMaintenance([{ id: "privacy-job-1" } as Job]);

    expect(mockCleanupExpiredRecords).toHaveBeenCalledOnce();
    expect(mockChild).toHaveBeenCalledWith({
      jobId: "privacy-job-1",
      queue: "privacy/cleanup-expired-records",
    });
    expect(mockInfo).toHaveBeenCalledWith(
      { event: "expired_records_cleaned", ...COUNTS },
      "Expired records cleaned up",
    );
  });
});
