import type { Job } from "pg-boss";

import { afterEach, describe, expect, it, vi } from "vitest";

import type { CleanupIncompleteUploadsJobData } from "../../src/jobs/handlers/cleanup-incomplete-uploads.js";
import { makeTestConfig } from "../helpers/test-constants.js";

const mockFetch = vi.fn();
const mockSend = vi.fn();
const mockWarn = vi.fn();

const setupModule = async (adminToken?: string) => {
  vi.stubGlobal("fetch", mockFetch);
  vi.doMock("../../src/config.js", () => ({
    config: makeTestConfig({ GARAGE_ADMIN_TOKEN: adminToken }),
  }));
  vi.doMock("../../src/logging/logger.js", () => ({
    rootLogger: {
      child: vi.fn().mockReturnValue({
        info: vi.fn(),
        warn: mockWarn,
        debug: vi.fn(),
      }),
    },
  }));
  vi.doMock("@aws-sdk/client-s3", () => ({
    ListMultipartUploadsCommand: class {
      constructor(readonly input: unknown) {}
    },
    AbortMultipartUploadCommand: class {
      constructor(readonly input: unknown) {}
    },
  }));
  vi.doMock("../../src/storage/index.js", () => ({
    s3Client: { send: mockSend },
    s3Bucket: "snc-test",
  }));

  return import("../../src/jobs/handlers/cleanup-incomplete-uploads.js");
};

const jobs = [{ data: { olderThanSecs: 60 } }] as [
  Job<CleanupIncompleteUploadsJobData>,
];

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("handleCleanupIncompleteUploads", () => {
  it.each([401, 403])(
    "tags Garage Admin API %s responses as authentication failures",
    async (status) => {
      mockFetch.mockResolvedValue({ ok: false, status, statusText: "Denied" });
      mockSend.mockResolvedValue({ Uploads: [] });
      const { handleCleanupIncompleteUploads } = await setupModule("test-admin-token");

      await handleCleanupIncompleteUploads(jobs);

      expect(mockWarn).toHaveBeenCalledWith(
        { event: "garage_admin_auth_failure", status },
        "Garage Admin API authentication failed, falling back to S3 API",
      );
      expect(mockSend).toHaveBeenCalledTimes(1);
    },
  );

  it("uses the S3 fallback without sending a placeholder admin credential", async () => {
    mockSend.mockResolvedValue({ Uploads: [] });
    const { handleCleanupIncompleteUploads } = await setupModule();

    await handleCleanupIncompleteUploads(jobs);

    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockWarn).toHaveBeenCalledWith(
      "GARAGE_ADMIN_TOKEN is not configured, using the S3 cleanup fallback",
    );
  });
});
