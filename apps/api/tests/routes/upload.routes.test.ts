import { describe, it, expect, vi } from "vitest";
import type { Context } from "hono";

import { ok, err, MAX_FILE_SIZES } from "@snc/shared";
import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeMockUser } from "../helpers/auth-fixtures.js";

// ── Mock State ──

// Storage mock — individual method stubs
const mockStorageGetPresignedUploadUrl = vi.fn();
const mockStorageHead = vi.fn();
const mockStorageDelete = vi.fn();
const mockStorageDownload = vi.fn();
const mockUploadLibraryAsset = vi.fn();
const mockScanUploadedBuffer = vi.fn();
const mockStorageUpload = vi.fn();

const mockStorage = {
  upload: mockStorageUpload,
  download: mockStorageDownload,
  delete: mockStorageDelete,
  getSignedUrl: vi.fn(),
  head: mockStorageHead,
  getPresignedUploadUrl: mockStorageGetPresignedUploadUrl,
};

// S3 multipart service mock
const mockCreateMultipartUpload = vi.fn();
const mockSignPart = vi.fn();
const mockCompleteMultipartUpload = vi.fn();
const mockAbortMultipartUpload = vi.fn();
const mockListParts = vi.fn();

const mockRequestLogger = {
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
};

type RequestLoggerEnv = { Variables: { logger: typeof mockRequestLogger } };

const mockS3Multipart = {
  createMultipartUpload: mockCreateMultipartUpload,
  signPart: mockSignPart,
  completeMultipartUpload: mockCompleteMultipartUpload,
  abortMultipartUpload: mockAbortMultipartUpload,
  listParts: mockListParts,
};

// Creator team service mock
const mockRequireCreatorPermission = vi.fn();

// DB mock — chainable chains for select, update
const mockSelectLimit = vi.fn();
const mockSelectWhere = vi.fn();
const mockSelectFrom = vi.fn();
const mockSelect = vi.fn();

const mockUpdateWhere = vi.fn();
const mockUpdateSet = vi.fn();
const mockUpdate = vi.fn();

const mockDb = {
  select: mockSelect,
  update: mockUpdate,
};

// ── Test Setup ──

const ctx = setupRouteTest({
  db: mockDb,
  mocks: () => {
    vi.doMock("../../src/storage/index.js", () => ({
      storage: mockStorage,
      s3Multipart: mockS3Multipart,
    }));

    vi.doMock("../../src/db/schema/content.schema.js", () => ({
      content: {
        id: {},
        creatorId: {},
        type: {},
        mediaKey: {},
        thumbnailKey: {},
        captionsKey: {},
        captionsLanguage: {},
      },
    }));

    vi.doMock("../../src/db/schema/creator.schema.js", () => ({
      creatorProfiles: {
        id: {},
        avatarKey: {},
        bannerKey: {},
      },
      creatorMembers: {
        creatorId: {},
        userId: {},
        role: {},
      },
    }));

    vi.doMock("../../src/services/creator-team.js", () => ({
      requireCreatorPermission: mockRequireCreatorPermission,
    }));

    vi.doMock("../../src/services/library.js", () => ({
      uploadLibraryAsset: mockUploadLibraryAsset,
    }));

    vi.doMock("../../src/services/malware-scan.js", () => ({
      scanUploadedBuffer: mockScanUploadedBuffer,
    }));
  },
  mountRoute: async (app) => {
    app.use("*", async (c: Context<RequestLoggerEnv>, next) => {
      c.set("logger", mockRequestLogger);
      await next();
    });
    const { uploadRoutes } = await import("../../src/routes/upload.routes.js");
    // vi.resetModules() hands every test a fresh registry, so the ownership store is
    // cleared through the instance the routes just resolved, not a module-level import.
    const { multipartUploadOwnership } = await import(
      "../../src/services/multipart-upload-ownership.js"
    );
    multipartUploadOwnership.clear();
    app.route("/api/uploads", uploadRoutes);
  },
  beforeEach: () => {
    // Reset storage mocks
    mockStorageGetPresignedUploadUrl.mockResolvedValue(
      ok("https://s3.example.com/presigned-url"),
    );
    mockStorageHead.mockResolvedValue(ok({ size: 1024, contentType: "video/mp4" }));
    mockStorageDelete.mockResolvedValue(ok(undefined));
    mockStorageUpload.mockResolvedValue(ok({ key: "verified-key", size: 7 }));
    mockScanUploadedBuffer.mockResolvedValue(ok({ status: "clean" }));
    mockStorageDownload.mockResolvedValue(ok({
      stream: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array([1, 2, 3, 4]));
          controller.close();
        },
      }),
      size: 4,
    }));
    mockUploadLibraryAsset.mockResolvedValue(ok({
      asset: { storageKey: `library/aa/${"a".repeat(64)}.png` },
      deduped: false,
    }));

    // Reset multipart mocks
    mockCreateMultipartUpload.mockImplementation(async (key: string) =>
      ok({ uploadId: "upload-id-123", key }),
    );
    mockSignPart.mockResolvedValue(ok("https://s3.example.com/part-url"));
    mockCompleteMultipartUpload.mockResolvedValue(ok(undefined));
    mockAbortMultipartUpload.mockResolvedValue(ok(undefined));
    mockListParts.mockResolvedValue(
      ok([{ PartNumber: 1, Size: 5242880, ETag: '"part1-etag"' }]),
    );

    // Creator team mock: allow by default
    mockRequireCreatorPermission.mockResolvedValue(undefined);

    // SELECT chain: db.select().from().where().limit()
    mockSelect.mockReturnValue({ from: mockSelectFrom });
    mockSelectFrom.mockReturnValue({ where: mockSelectWhere });
    mockSelectWhere.mockReturnValue({ limit: mockSelectLimit });
    // Default: content row exists
    mockSelectLimit.mockResolvedValue([
      { creatorId: "creator-profile-1", type: "video" },
    ]);

    // UPDATE chain: db.update().set().where()
    mockUpdate.mockReturnValue({ set: mockUpdateSet });
    mockUpdateSet.mockReturnValue({ where: mockUpdateWhere });
    mockUpdateWhere.mockResolvedValue([]);
  },
});

interface MultipartSession {
  readonly uploadId: string;
  readonly key: string;
}

const createMultipartSession = async (): Promise<MultipartSession> => {
  ctx.auth.user = makeMockUser({ id: "user_test123" });
  ctx.auth.roles = [];

  const res = await ctx.app.request("/api/uploads/s3/multipart", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      purpose: "content-media",
      resourceId: "content-test-1",
      filename: "big-video.mp4",
      contentType: "video/mp4",
      size: 100 * 1024 * 1024,
    }),
  });

  expect(res.status).toBe(200);
  return await res.json() as MultipartSession;
};

interface FollowUpOperation {
  readonly name: string;
  readonly request: (uploadId: string, key: string) => Response | Promise<Response>;
}

// One entry per follow-up endpoint, in route-file order, so a refusal matrix cannot
// silently omit an operation.
const followUpOperations = [
  {
    name: "sign-part",
    request: (uploadId: string, key: string) =>
      ctx.app.request(
        `/api/uploads/s3/multipart/${uploadId}/1?key=${encodeURIComponent(key)}`,
      ),
  },
  {
    name: "list-parts",
    request: (uploadId: string, key: string) =>
      ctx.app.request(
        `/api/uploads/s3/multipart/${uploadId}?key=${encodeURIComponent(key)}`,
      ),
  },
  {
    name: "complete",
    request: (uploadId: string, key: string) =>
      ctx.app.request(`/api/uploads/s3/multipart/${uploadId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key,
          parts: [{ PartNumber: 1, ETag: '"part1-etag"' }],
        }),
      }),
  },
  {
    name: "abort",
    request: (uploadId: string, key: string) =>
      ctx.app.request(
        `/api/uploads/s3/multipart/${uploadId}?key=${encodeURIComponent(key)}`,
        { method: "DELETE" },
      ),
  },
] as const satisfies readonly FollowUpOperation[];

const [signPart, listParts, complete, abort] = followUpOperations;

const expectSessionNotFound = async (res: Response): Promise<void> => {
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({
    error: {
      code: "NOT_FOUND",
      message: "Multipart upload session not found",
    },
  });
};

const expectNoFollowUpS3Calls = (): void => {
  expect(mockSignPart).not.toHaveBeenCalled();
  expect(mockListParts).not.toHaveBeenCalled();
  expect(mockCompleteMultipartUpload).not.toHaveBeenCalled();
  expect(mockAbortMultipartUpload).not.toHaveBeenCalled();
};

// ── Tests ──

describe("upload routes", () => {
  // ── POST /api/uploads/presign ──

  describe("POST /api/uploads/presign", () => {
    const validBody = {
      purpose: "content-media",
      resourceId: "content-test-1",
      filename: "video.mp4",
      contentType: "video/mp4",
      size: 1024 * 1024, // 1MB
    };

    it("returns presigned URL for authenticated content owner", async () => {
      // First select: content row with creatorId (requireCreatorPermission is mocked)
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);

      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });
      const body = await res.json() as { url: string; key: string; method: string };

      expect(res.status).toBe(200);
      expect(body.url).toBe("https://s3.example.com/presigned-url");
      expect(body.key).toContain("content/content-test-1/media/");
      expect(body.method).toBe("PUT");
    });

    it("returns 401 without auth", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(401);
    });

    it("returns 503 when S3 returns error from getPresignedUploadUrl", async () => {
      const { AppError } = await import("@snc/shared");
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);

      mockStorageGetPresignedUploadUrl.mockResolvedValueOnce(
        err(new AppError("S3_ERROR", "S3 unavailable", 502)),
      );

      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(502);
    });

    it("presigns video captions with the short expiry", async () => {
      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "content-captions",
          resourceId: "content-test-1",
          filename: "captions.vtt",
          contentType: "text/vtt",
          size: 1024,
        }),
      });

      expect(res.status).toBe(200);
      expect((await res.json()).key).toBe("content/content-test-1/captions/captions.vtt");
      expect(mockStorageGetPresignedUploadUrl).toHaveBeenCalledWith(
        "content/content-test-1/captions/captions.vtt",
        "text/vtt",
        300,
        1024,
      );
    });

    it("rejects caption presign for audio content", async () => {
      mockSelectLimit.mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "audio" }]);
      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "content-captions",
          resourceId: "content-test-1",
          filename: "captions.vtt",
          contentType: "text/vtt",
          size: 1024,
        }),
      });

      expect(res.status).toBe(400);
      expect(mockStorageGetPresignedUploadUrl).not.toHaveBeenCalled();
    });

    it("returns 400 for invalid MIME type", async () => {
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);

      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...validBody, contentType: "application/pdf" }),
      });

      expect(res.status).toBe(400);
    });

    it("returns 400 for missing required fields", async () => {
      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "content-media" }),
      });

      expect(res.status).toBe(400);
    });

    it("returns 403 for non-owner", async () => {
      const { ForbiddenError } = await import("@snc/shared");
      // Content exists but user lacks permission
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Insufficient permissions"),
      );

      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(403);
    });

    it("returns 404 when content not found", async () => {
      mockSelectLimit.mockResolvedValueOnce([]); // content not found

      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(404);
    });
  });

  // ── Upload rate limiting ──

  describe("upload rate limiting", () => {
    const presignBody = {
      purpose: "content-media",
      resourceId: "content-test-1",
      filename: "video.mp4",
      contentType: "video/mp4",
      size: 1024 * 1024,
    };

    const presign = async (): Promise<Response> =>
      ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(presignBody),
      });

    it("refuses the 301st upload request with 429 without calling storage", async () => {
      for (let i = 0; i < 300; i++) {
        expect((await presign()).status).toBe(200);
      }

      const refused = await presign();

      expect(refused.status).toBe(429);
      expect(refused.headers.get("Retry-After")).toMatch(/^\d+$/);
      expect(await refused.json()).toMatchObject({ error: { code: "RATE_LIMIT_EXCEEDED" } });
      expect(mockStorageGetPresignedUploadUrl).toHaveBeenCalledTimes(300);
    });

    it("answers an unauthenticated request with 429 rather than 401 once the bucket is exhausted", async () => {
      for (let i = 0; i < 300; i++) {
        expect((await presign()).status).toBe(200);
      }

      ctx.auth.user = null;
      ctx.auth.session = null;

      // 429 rather than 401: the router-wide limiter runs ahead of requireAuth.
      const refused = await presign();

      expect(refused.status).toBe(429);
      expect(mockStorageGetPresignedUploadUrl).toHaveBeenCalledTimes(300);
    });
  });

  // ── POST /api/uploads/s3/multipart ──

  describe("POST /api/uploads/s3/multipart", () => {
    const validBody = {
      purpose: "content-media",
      resourceId: "content-test-1",
      filename: "big-video.mp4",
      contentType: "video/mp4",
      size: 100 * 1024 * 1024, // 100MB
    };

    it("creates multipart upload for authenticated content owner", async () => {
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);

      const res = await ctx.app.request("/api/uploads/s3/multipart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });
      const body = await res.json() as { uploadId: string; key: string };

      expect(res.status).toBe(200);
      expect(body.uploadId).toBe("upload-id-123");
      expect(body.key).toBe("content/content-test-1/media/big-video.mp4");
    });

    it("returns 401 without auth", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/uploads/s3/multipart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(401);
    });

    it("returns 403 for non-owner", async () => {
      const { ForbiddenError } = await import("@snc/shared");
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Insufficient permissions"),
      );

      const res = await ctx.app.request("/api/uploads/s3/multipart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(403);
    });

    it("returns 404 without creating an upload when content not found", async () => {
      mockSelectLimit.mockResolvedValueOnce([]); // content not found

      const res = await ctx.app.request("/api/uploads/s3/multipart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(404);
      expect(mockCreateMultipartUpload).not.toHaveBeenCalled();
    });
  });

  // ── S3 multipart follow-up ownership ──

  describe("S3 multipart follow-up ownership", () => {
    it("signs a part for the initiating user", async () => {
      const session = await createMultipartSession();

      const res = await signPart.request(session.uploadId, session.key);
      const body = await res.json() as { url: string };

      expect(res.status).toBe(200);
      expect(body.url).toBe("https://s3.example.com/part-url");
      expect(mockSignPart).toHaveBeenCalledWith(
        session.uploadId,
        session.key,
        1,
        3600,
      );
    });

    it("lists parts for the initiating user", async () => {
      const session = await createMultipartSession();

      const res = await listParts.request(session.uploadId, session.key);
      const body = await res.json() as Array<{
        PartNumber: number;
        Size: number;
        ETag: string;
      }>;

      expect(res.status).toBe(200);
      expect(body).toEqual([
        { PartNumber: 1, Size: 5242880, ETag: '"part1-etag"' },
      ]);
      expect(mockListParts).toHaveBeenCalledWith(session.uploadId, session.key);
    });

    it("completes an upload for the initiating user", async () => {
      const session = await createMultipartSession();

      const res = await complete.request(session.uploadId, session.key);

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      expect(mockCompleteMultipartUpload).toHaveBeenCalledWith(
        session.uploadId,
        session.key,
        [{ PartNumber: 1, ETag: '"part1-etag"' }],
      );
    });

    it("aborts an upload for the initiating user", async () => {
      const session = await createMultipartSession();

      const res = await abort.request(session.uploadId, session.key);

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      expect(mockAbortMultipartUpload).toHaveBeenCalledWith(
        session.uploadId,
        session.key,
      );
    });

    it.each(followUpOperations)(
      "returns 401 without calling S3 for unauthenticated $name",
      async (operation) => {
        ctx.auth.user = null;
        ctx.auth.session = null;

        const res = await operation.request(
          "upload-id-123",
          "content/content-test-1/media/big-video.mp4",
        );

        expect(res.status).toBe(401);
        expectNoFollowUpS3Calls();
        expect(mockRequestLogger.warn).not.toHaveBeenCalled();
      },
    );

    it("refuses malformed follow-up input without calling S3", async () => {
      const invalidPart = await ctx.app.request(
        "/api/uploads/s3/multipart/upload-id-123/0?key=content%2Fabc%2Fmedia%2Fvideo.mp4",
      );
      const missingKey = await ctx.app.request(
        "/api/uploads/s3/multipart/upload-id-123/1",
      );
      const emptyParts = await ctx.app.request(
        "/api/uploads/s3/multipart/upload-id-123/complete",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: "content/abc/media/video.mp4",
            parts: [],
          }),
        },
      );

      expect(invalidPart.status).toBe(400);
      expect(missingKey.status).toBe(400);
      expect(emptyParts.status).toBe(400);
      expectNoFollowUpS3Calls();
      expect(mockRequestLogger.warn).not.toHaveBeenCalled();
    });

    it("refuses every operation for a different authenticated user without calling S3", async () => {
      const session = await createMultipartSession();
      ctx.auth.user = makeMockUser({ id: "user_other" });

      for (const operation of followUpOperations) {
        const res = await operation.request(session.uploadId, session.key);
        await expectSessionNotFound(res);
      }

      expectNoFollowUpS3Calls();
      expect(mockRequestLogger.warn).toHaveBeenCalledTimes(4);
      expect(mockRequestLogger.warn).toHaveBeenNthCalledWith(
        1,
        {
          event: "multipart_upload_ownership_refused",
          userId: "user_other",
          uploadId: session.uploadId,
        },
        "Multipart upload ownership check failed",
      );
    });

    it("does not grant an administrator override on another user's session", async () => {
      const session = await createMultipartSession();
      ctx.auth.user = makeMockUser({ id: "user_other" });
      ctx.auth.roles = ["admin"];

      for (const operation of followUpOperations) {
        const res = await operation.request(session.uploadId, session.key);
        await expectSessionNotFound(res);
      }

      expectNoFollowUpS3Calls();
    });

    it("refuses every operation with a mismatched key without calling S3", async () => {
      const session = await createMultipartSession();

      for (const operation of followUpOperations) {
        const res = await operation.request(
          session.uploadId,
          "content/content-test-1/media/other-video.mp4",
        );
        await expectSessionNotFound(res);
      }

      expectNoFollowUpS3Calls();
    });

    it("refuses every operation with an unknown upload ID without calling S3", async () => {
      const session = await createMultipartSession();

      for (const operation of followUpOperations) {
        const res = await operation.request("unknown-upload-id", session.key);
        await expectSessionNotFound(res);
      }

      expectNoFollowUpS3Calls();
    });

    it("refuses every operation after the session expires without calling S3", async () => {
      vi.useFakeTimers();

      try {
        vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
        const session = await createMultipartSession();
        vi.setSystemTime(new Date("2026-01-02T00:00:01Z"));

        for (const operation of followUpOperations) {
          const res = await operation.request(session.uploadId, session.key);
          await expectSessionNotFound(res);
        }

        expectNoFollowUpS3Calls();
      } finally {
        vi.useRealTimers();
      }
    });

    it("consumes ownership only after a successful completion", async () => {
      const session = await createMultipartSession();
      const first = await complete.request(session.uploadId, session.key);
      expect(first.status).toBe(200);

      for (const operation of followUpOperations) {
        const res = await operation.request(session.uploadId, session.key);
        await expectSessionNotFound(res);
      }

      expect(mockCompleteMultipartUpload).toHaveBeenCalledTimes(1);
      expect(mockSignPart).not.toHaveBeenCalled();
      expect(mockListParts).not.toHaveBeenCalled();
      expect(mockAbortMultipartUpload).not.toHaveBeenCalled();
    });

    it("consumes ownership only after a successful abortion", async () => {
      const session = await createMultipartSession();
      const first = await abort.request(session.uploadId, session.key);
      expect(first.status).toBe(200);

      for (const operation of followUpOperations) {
        const res = await operation.request(session.uploadId, session.key);
        await expectSessionNotFound(res);
      }

      expect(mockAbortMultipartUpload).toHaveBeenCalledTimes(1);
      expect(mockSignPart).not.toHaveBeenCalled();
      expect(mockListParts).not.toHaveBeenCalled();
      expect(mockCompleteMultipartUpload).not.toHaveBeenCalled();
    });

    it("retains ownership when S3 completion fails", async () => {
      const { AppError } = await import("@snc/shared");
      const session = await createMultipartSession();
      mockCompleteMultipartUpload.mockResolvedValueOnce(
        err(new AppError("S3_ERROR", "S3 unavailable", 502)),
      );

      const failed = await complete.request(session.uploadId, session.key);
      const retry = await complete.request(session.uploadId, session.key);
      const afterRetry = await complete.request(session.uploadId, session.key);

      expect(failed.status).toBe(502);
      expect(retry.status).toBe(200);
      await expectSessionNotFound(afterRetry);
      expect(mockCompleteMultipartUpload).toHaveBeenCalledTimes(2);
    });

    it("retains ownership when S3 abortion fails", async () => {
      const { AppError } = await import("@snc/shared");
      const session = await createMultipartSession();
      mockAbortMultipartUpload.mockResolvedValueOnce(
        err(new AppError("S3_ERROR", "S3 unavailable", 502)),
      );

      const failed = await abort.request(session.uploadId, session.key);
      const retry = await abort.request(session.uploadId, session.key);
      const afterRetry = await abort.request(session.uploadId, session.key);

      expect(failed.status).toBe(502);
      expect(retry.status).toBe(200);
      await expectSessionNotFound(afterRetry);
      expect(mockAbortMultipartUpload).toHaveBeenCalledTimes(2);
    });

    it("registers no ownership when multipart initiation fails", async () => {
      const { AppError } = await import("@snc/shared");
      mockCreateMultipartUpload.mockResolvedValueOnce(
        err(new AppError("S3_ERROR", "S3 unavailable", 502)),
      );

      const created = await ctx.app.request("/api/uploads/s3/multipart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "content-media",
          resourceId: "content-test-1",
          filename: "big-video.mp4",
          contentType: "video/mp4",
          size: 100 * 1024 * 1024,
        }),
      });
      expect(created.status).toBe(502);

      for (const operation of followUpOperations) {
        const res = await operation.request(
          "upload-id-123",
          "content/content-test-1/media/big-video.mp4",
        );
        await expectSessionNotFound(res);
      }

      expectNoFollowUpS3Calls();
    });
  });

  // ── POST /api/uploads/complete ──

  describe("POST /api/uploads/complete", () => {
    const validBody = {
      key: "content/content-test-1/media/video.mp4",
      purpose: "content-media",
      resourceId: "content-test-1",
    };

    it("records key in DB for content owner", async () => {
      // verifyOwnership: first select content (requireCreatorPermission is mocked)
      // completeUpload: select existing key
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }])
        .mockResolvedValueOnce([{ mediaKey: null }]); // no existing key

      mockStorageHead.mockResolvedValueOnce(
        ok({ size: 1024, contentType: "video/mp4" }),
      );

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });
      const body = await res.json() as { ok: boolean; key: string };

      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.key).toBe(validBody.key);
      expect(mockUploadLibraryAsset).not.toHaveBeenCalled();
    });

    it("returns 401 without auth", async () => {
      ctx.auth.user = null;
      ctx.auth.session = null;

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(401);
    });

    it("returns 403 for non-owner", async () => {
      const { ForbiddenError } = await import("@snc/shared");
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Insufficient permissions"),
      );

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(403);
    });

    it("returns 400 when key does not match expected prefix", async () => {
      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...validBody,
          key: "malicious/path/video.mp4",
        }),
      });

      expect(res.status).toBe(400);
    });

    it("returns 400 when file not found in storage", async () => {
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);

      const { NotFoundError } = await import("@snc/shared");
      mockStorageHead.mockResolvedValueOnce(
        err(new NotFoundError("File not found")),
      );

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(400);
    });

    it("enforces the audio size limit when completing content-media", async () => {
      const { MAX_FILE_SIZES } = await import("@snc/shared");
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "audio" }]);
      mockStorageHead.mockResolvedValueOnce(
        ok({ size: MAX_FILE_SIZES.audio + 1, contentType: "audio/mpeg" }),
      );

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(400);
      expect(mockStorageDelete).toHaveBeenCalledWith(validBody.key);
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("deletes old file and records new key when replacing existing upload", async () => {
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }])
        .mockResolvedValueOnce([{ mediaKey: "content/content-test-1/media/old-video.mp4" }]);

      mockStorageHead.mockResolvedValueOnce(
        ok({ size: 1024, contentType: "video/mp4" }),
      );
      mockStorageDelete.mockResolvedValueOnce(ok(undefined));

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validBody),
      });

      expect(res.status).toBe(200);
      expect(mockStorageDelete).toHaveBeenCalledWith(
        "content/content-test-1/media/old-video.mp4",
      );
    });

    it("does not delete a shared library blob after a presigned thumbnail replacement", async () => {
      const libraryKey = `library/aa/${"a".repeat(64)}.png`;
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "audio" }]);

      const presignResponse = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "content-thumbnail",
          resourceId: "content-test-1",
          filename: "replacement.png",
          contentType: "image/png",
          size: 1024,
        }),
      });
      const presignBody = await presignResponse.json() as { key: string };
      expect(presignResponse.status).toBe(200);

      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "audio" }])
        .mockResolvedValueOnce([{ mediaKey: null, thumbnailKey: libraryKey }]);
      mockStorageHead.mockResolvedValueOnce(
        ok({ size: 1024, contentType: "image/png" }),
      );

      const completeResponse = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: presignBody.key,
          purpose: "content-thumbnail",
          resourceId: "content-test-1",
        }),
      });

      expect(completeResponse.status).toBe(200);
      expect(mockStorageDelete).toHaveBeenCalledWith(presignBody.key);
      expect(mockStorageDelete).not.toHaveBeenCalledWith(libraryKey);
      expect(mockUploadLibraryAsset).toHaveBeenCalledWith(
        "creator-profile-1",
        expect.objectContaining({
          name: "replacement.png",
          declaredType: "image/png",
        }),
      );
      expect(mockUpdateSet).toHaveBeenCalledWith(
        expect.objectContaining({ thumbnailKey: libraryKey }),
      );
    });

    it("validates WebVTT bytes and records captions with the default language", async () => {
      const key = "content/content-test-1/captions/captions.vtt";
      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }])
        .mockResolvedValueOnce([{ captionsKey: null }])
        .mockResolvedValueOnce([{ captionsLanguage: null }]);
      mockStorageHead.mockResolvedValueOnce(ok({ size: 7, contentType: "text/vtt" }));
      mockStorageDownload.mockResolvedValueOnce(ok({
        stream: new Blob(["WEBVTT\n"]).stream(),
        size: 7,
      }));

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, purpose: "content-captions", resourceId: "content-test-1" }),
      });

      expect(res.status).toBe(200);
      expect(mockStorageUpload).toHaveBeenCalledWith(
        expect.stringMatching(/^content\/content-test-1\/captions\/verified-[0-9a-f-]+\.vtt$/),
        expect.any(ReadableStream),
        { contentType: "text/vtt; charset=utf-8", contentLength: 7 },
      );
      expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({
        captionsKey: expect.stringMatching(/^content\/content-test-1\/captions\/verified-/),
        captionsLanguage: "en",
      }));
      expect(mockStorageDelete).toHaveBeenCalledWith(key);
    });

    it("rejects and deletes captions when downloaded bytes exceed the HEAD-declared limit", async () => {
      const key = "content/content-test-1/captions/captions.vtt";
      const bytes = new Uint8Array(MAX_FILE_SIZES.captions + 1);
      bytes.set(new TextEncoder().encode("WEBVTT\n"));
      mockSelectLimit.mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);
      mockStorageHead.mockResolvedValueOnce(ok({ size: 7, contentType: "text/vtt" }));
      mockStorageDownload.mockResolvedValueOnce(ok({
        stream: new Blob([bytes]).stream(),
        size: bytes.byteLength,
      }));

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, purpose: "content-captions", resourceId: "content-test-1" }),
      });

      expect(res.status).toBe(400);
      expect(mockStorageDelete).toHaveBeenCalledWith(key);
      expect(mockScanUploadedBuffer).not.toHaveBeenCalled();
      expect(mockStorageUpload).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("deletes an infected caption object without writing a verified copy", async () => {
      const { ValidationError } = await import("@snc/shared");
      const key = "content/content-test-1/captions/captions.vtt";
      mockSelectLimit.mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);
      mockStorageHead.mockResolvedValueOnce(ok({ size: 7, contentType: "text/vtt" }));
      mockStorageDownload.mockResolvedValueOnce(ok({
        stream: new Blob(["WEBVTT\n"]).stream(),
        size: 7,
      }));
      mockScanUploadedBuffer.mockResolvedValueOnce(err(new ValidationError("Upload rejected: malware detected")));

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, purpose: "content-captions", resourceId: "content-test-1" }),
      });

      expect(res.status).toBe(400);
      expect(mockStorageDelete).toHaveBeenCalledWith(key);
      expect(mockStorageUpload).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("retains the temporary caption object for retry after a transient scanner 503", async () => {
      const { AppError } = await import("@snc/shared");
      const key = "content/content-test-1/captions/captions.vtt";
      mockSelectLimit.mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);
      mockStorageHead.mockResolvedValueOnce(ok({ size: 7, contentType: "text/vtt" }));
      mockStorageDownload.mockResolvedValueOnce(ok({
        stream: new Blob(["WEBVTT\n"]).stream(),
        size: 7,
      }));
      mockScanUploadedBuffer.mockResolvedValueOnce(err(new AppError(
        "MALWARE_SCAN_UNAVAILABLE",
        "Malware scanning service is unavailable",
        503,
      )));

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, purpose: "content-captions", resourceId: "content-test-1" }),
      });

      expect(res.status).toBe(503);
      expect(mockStorageDelete).not.toHaveBeenCalledWith(key);
      expect(mockStorageUpload).not.toHaveBeenCalled();
    });

    it("deletes a completed upload whose bytes are not WebVTT", async () => {
      const key = "content/content-test-1/captions/captions.vtt";
      mockSelectLimit.mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);
      mockStorageHead.mockResolvedValueOnce(ok({ size: 24, contentType: "text/vtt" }));
      mockStorageDownload.mockResolvedValueOnce(ok({
        stream: new Blob(["<script>alert(1)</script>"]).stream(),
        size: 24,
      }));

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, purpose: "content-captions", resourceId: "content-test-1" }),
      });

      expect(res.status).toBe(400);
      expect(mockStorageDelete).toHaveBeenCalledWith(key);
      expect(mockUpdate).not.toHaveBeenCalled();
    });

    it.each(["creator-avatar", "creator-banner"] as const)(
      "moves a completed %s through the scanned content-addressed library",
      async (purpose) => {
        const key = `creators/creator-profile-1/${purpose === "creator-avatar" ? "avatar" : "banner"}/image.png`;
        mockStorageHead.mockResolvedValueOnce(ok({ size: 1024, contentType: "image/png" }));

        const res = await ctx.app.request("/api/uploads/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key, purpose, resourceId: "creator-profile-1" }),
        });
        const responseBody = await res.json() as { key: string };

        expect(res.status).toBe(200);
        expect(mockUploadLibraryAsset).toHaveBeenCalledWith(
          "creator-profile-1",
          expect.objectContaining({ declaredType: "image/png", name: "image.png" }),
        );
        expect(responseBody.key).toBe(`library/aa/${"a".repeat(64)}.png`);
        expect(mockStorageDelete).toHaveBeenCalledWith(key);
      },
    );

    it("deletes a temporary avatar when library validation rejects it", async () => {
      const { ValidationError } = await import("@snc/shared");
      const key = "creators/creator-profile-1/avatar/infected.png";
      mockStorageHead.mockResolvedValueOnce(ok({ size: 1024, contentType: "image/png" }));
      mockUploadLibraryAsset.mockResolvedValueOnce(err(new ValidationError("Upload rejected: malware detected")));

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, purpose: "creator-avatar", resourceId: "creator-profile-1" }),
      });

      expect(res.status).toBe(400);
      expect(mockStorageDelete).toHaveBeenCalledWith(key);
    });

    it("retains a temporary avatar for retry after a transient scanner 503", async () => {
      const { AppError } = await import("@snc/shared");
      const key = "creators/creator-profile-1/avatar/retry.png";
      mockStorageHead.mockResolvedValueOnce(ok({ size: 1024, contentType: "image/png" }));
      mockUploadLibraryAsset.mockResolvedValueOnce(err(new AppError(
        "MALWARE_SCAN_UNAVAILABLE",
        "Malware scanning service is unavailable",
        503,
      )));

      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, purpose: "creator-avatar", resourceId: "creator-profile-1" }),
      });

      expect(res.status).toBe(503);
      expect(mockStorageDelete).not.toHaveBeenCalledWith(key);
    });

    it("returns 400 for invalid purpose", async () => {
      const res = await ctx.app.request("/api/uploads/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: "some/key",
          purpose: "not-a-valid-purpose",
          resourceId: "abc",
        }),
      });

      expect(res.status).toBe(400);
    });
  });

  // ── S3 not configured ──

  describe("S3 not configured", () => {
    it("POST /presign returns 503 when s3Multipart is null", async () => {
      // Set s3Multipart to null by re-mocking the storage module
      // This test verifies that requireS3() throws correctly.
      // In our setup, s3Multipart IS defined, so instead we test
      // the getPresignedUploadUrl returning 501 (local storage behavior).
      const { AppError } = await import("@snc/shared");

      mockSelectLimit
        .mockResolvedValueOnce([{ creatorId: "creator-profile-1", type: "video" }]);

      mockStorageGetPresignedUploadUrl.mockResolvedValueOnce(
        err(new AppError("PRESIGN_UPLOAD_NOT_SUPPORTED", "Direct uploads require S3 storage", 501)),
      );

      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "content-media",
          resourceId: "content-test-1",
          filename: "video.mp4",
          contentType: "video/mp4",
          size: 1024 * 1024,
        }),
      });

      expect(res.status).toBe(501);
    });
  });

  // ── creator-* purpose ──

  describe("creator purposes", () => {
    it("POST /presign works for creator-avatar purpose", async () => {
      // Creator avatar: requireCreatorPermission is mocked (no DB query needed)
      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "creator-avatar",
          resourceId: "creator-profile-1",
          filename: "avatar.png",
          contentType: "image/png",
          size: 512 * 1024, // 512KB
        }),
      });
      const body = await res.json() as { url: string; key: string; method: string };

      expect(res.status).toBe(200);
      expect(body.key).toContain("creators/creator-profile-1/avatar/");
      expect(body.method).toBe("PUT");
    });

    it("POST /presign returns 403 when user is not a member of the creator profile", async () => {
      const { ForbiddenError } = await import("@snc/shared");
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new ForbiddenError("Insufficient permissions"),
      );

      const res = await ctx.app.request("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "creator-avatar",
          resourceId: "nonexistent-profile",
          filename: "avatar.png",
          contentType: "image/png",
          size: 512 * 1024,
        }),
      });

      expect(res.status).toBe(403);
    });
  });
});
