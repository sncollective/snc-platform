import { afterEach, describe, it, expect, vi } from "vitest";

import { makeMockUser, makeMockSession } from "../helpers/auth-fixtures.js";
import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeTestConfig } from "../helpers/test-constants.js";

// ── Mock State ──

const HOOK_SECRET = "test-tusd-hook-secret-that-is-at-least-32-chars";

/** Mutable config the hook verifier reads per request; reset before each test. */
const hookConfig = makeTestConfig();

/** Error classes sharing the module instance the route under test imports. */
let errors: {
  ForbiddenError: new (message?: string) => Error;
  UnauthorizedError: new (message?: string) => Error;
};

const mockGetSession = vi.fn();
const mockHydrateAuthContext = vi.fn();
const mockCompleteUploadFlow = vi.fn();
const mockVerifyOwnership = vi.fn();
const mockLoggerError = vi.fn();
const mockLoggerInfo = vi.fn();
const mockLoggerWarn = vi.fn();

const mockStorage = {
  upload: vi.fn(),
  download: vi.fn(),
  delete: vi.fn(),
  getSignedUrl: vi.fn(),
  head: vi.fn(),
  getPresignedUploadUrl: vi.fn(),
};

const mockS3Send = vi.fn();
const mockS3Client = { send: mockS3Send };

const MockCopyObjectCommand = vi.fn(function (this: { input: unknown }, input: unknown) {
  this.input = input;
});
const MockDeleteObjectCommand = vi.fn(function (this: { input: unknown }, input: unknown) {
  this.input = input;
});

// ── Test Setup ──

const ctx = setupRouteTest({
  mockAuth: false,
  mockRole: false,
  defaultAuth: { user: null, session: null, roles: [] },
  mocks: (deps) => {
    errors = deps;

    vi.doMock("../../src/config.js", () => ({
      config: hookConfig,
      parseOrigins: (raw: string) =>
        raw
          .split(",")
          .map((o: string) => o.trim())
          .filter(Boolean),
    }));

    vi.doMock("../../src/auth/auth.js", () => ({
      auth: {
        api: { getSession: mockGetSession },
      },
    }));

    vi.doMock("../../src/middleware/auth-helpers.js", () => ({
      hydrateAuthContext: mockHydrateAuthContext,
    }));

    vi.doMock("../../src/services/upload-completion.js", async (importOriginal) => {
      const actual = await importOriginal<typeof import("../../src/services/upload-completion.js")>();
      return {
        completeUploadFlow: mockCompleteUploadFlow,
        validateUpload: actual.validateUpload,
        verifyOwnership: mockVerifyOwnership,
        PURPOSE_KEY_PREFIX: {
          "content-media": "content",
          "content-thumbnail": "content",
          "creator-avatar": "creators",
          "creator-banner": "creators",
          "playout-media": "playout",
        },
        PURPOSE_FIELD: {
          "content-media": "media",
          "content-thumbnail": "thumbnail",
          "creator-avatar": "avatar",
          "creator-banner": "banner",
          "playout-media": "source",
        },
      };
    });

    vi.doMock("../../src/storage/index.js", () => ({
      storage: mockStorage,
      s3Client: mockS3Client,
      s3Bucket: "snc-uploads",
    }));

    vi.doMock("@aws-sdk/client-s3", () => ({
      CopyObjectCommand: MockCopyObjectCommand,
      DeleteObjectCommand: MockDeleteObjectCommand,
    }));

    vi.doMock("../../src/logging/logger.js", () => ({
      rootLogger: {
        debug: vi.fn(),
        error: mockLoggerError,
        info: mockLoggerInfo,
        warn: mockLoggerWarn,
      },
    }));
  },
  mountRoute: async (app) => {
    const { tusdHookRoutes } = await import("../../src/routes/tusd-hooks.routes.js");
    app.route("/api/tusd", tusdHookRoutes);
  },
  beforeEach: () => {
    delete hookConfig.TUSD_HOOK_SECRET;
    mockGetSession.mockReset();
    mockHydrateAuthContext.mockReset();
    mockCompleteUploadFlow.mockReset();
    mockVerifyOwnership.mockReset();
    mockVerifyOwnership.mockResolvedValue({ contentType: "video" });
    mockLoggerError.mockReset();
    mockLoggerInfo.mockReset();
    mockLoggerWarn.mockReset();
    mockS3Send.mockReset();
    mockStorage.head.mockReset();
    mockStorage.delete.mockReset();
    mockStorage.delete.mockResolvedValue({ ok: true, value: undefined });
    mockStorage.head.mockResolvedValue({
      ok: true,
      value: { size: 1024, contentType: "video/mp4" },
    });
    MockCopyObjectCommand.mockClear();
    MockDeleteObjectCommand.mockClear();

    // Default: authenticated session + hydrated context
    const mockUser = makeMockUser();
    const mockSession = makeMockSession();
    mockGetSession.mockResolvedValue({ user: mockUser, session: mockSession });
    mockHydrateAuthContext.mockResolvedValue({
      user: mockUser,
      session: mockSession,
      roles: [],
    });
    mockCompleteUploadFlow.mockResolvedValue({ key: "content/content-test-1/media/video.mp4" });
    mockS3Send.mockResolvedValue({});
  },
});

// ── Fixtures ──

/** Sentinel to explicitly omit a metadata key in makePreCreateBody. */
const OMIT = Symbol("OMIT");

function makePreCreateBody(overrides?: {
  purpose?: string | typeof OMIT;
  resourceId?: string | typeof OMIT;
  cookieHeader?: string;
  filetype?: string | typeof OMIT;
  size?: number;
  sizeIsDeferred?: boolean;
}): object {
  const headers: Record<string, string[]> = {
    Cookie: [overrides?.cookieHeader ?? "session=abc123"],
  };

  const meta: Record<string, string> = {};
  if (overrides?.purpose !== OMIT) meta["purpose"] = (overrides?.purpose as string | undefined) ?? "content-media";
  if (overrides?.resourceId !== OMIT) meta["resourceId"] = (overrides?.resourceId as string | undefined) ?? "content-test-1";
  if (overrides?.filetype !== OMIT) meta["filetype"] = (overrides?.filetype as string | undefined) ?? "video/mp4";

  return {
    Type: "pre-create",
    Event: {
      Upload: {
        ID: "tus-upload-pre-1",
        Size: overrides?.size ?? 1024,
        SizeIsDeferred: overrides?.sizeIsDeferred ?? false,
        Offset: 0,
        MetaData: meta,
        IsPartial: false,
        IsFinal: false,
        PartialUploads: null,
        Storage: { Type: "s3store", Bucket: "snc-uploads", Key: "" },
      },
      HTTPRequest: {
        Method: "POST",
        URI: "/files",
        RemoteAddr: "127.0.0.1:12345",
        Header: headers,
      },
    },
  };
}

function makePostFinishBody(overrides?: Partial<{
  storageType: string;
  s3Key: string;
  bucket: string;
  purpose: string;
  resourceId: string;
  cookieHeader: string;
  filename: string;
}>): object {
  const headers: Record<string, string[]> = {
    Cookie: [overrides?.cookieHeader ?? "session=abc123"],
  };

  const meta: Record<string, string> = {
    purpose: overrides?.purpose ?? "content-media",
    resourceId: overrides?.resourceId ?? "content-test-1",
  };
  if (overrides?.filename !== undefined) meta["filename"] = overrides.filename;
  else meta["filename"] = "video.mp4";

  return {
    Type: "post-finish",
    Event: {
      Upload: {
        ID: "tus-upload-finish-1",
        Size: 10485760,
        SizeIsDeferred: false,
        Offset: 10485760,
        MetaData: meta,
        IsPartial: false,
        IsFinal: false,
        PartialUploads: null,
        Storage: {
          Type: overrides?.storageType ?? "s3store",
          Bucket: overrides?.bucket ?? "snc-uploads",
          Key: overrides?.s3Key ?? "tus/upload-abc123",
        },
      },
      HTTPRequest: {
        Method: "PATCH",
        URI: "/files/tus-upload-finish-1",
        RemoteAddr: "127.0.0.1:12345",
        Header: headers,
      },
    },
  };
}

function makePostTerminateBody(): object {
  return {
    Type: "post-terminate",
    Event: {
      Upload: {
        ID: "tus-upload-term-1",
        Size: 0,
        SizeIsDeferred: false,
        Offset: 0,
        MetaData: {},
        IsPartial: false,
        IsFinal: false,
        PartialUploads: null,
        Storage: { Type: "s3store", Bucket: "snc-uploads", Key: "" },
      },
      HTTPRequest: {
        Method: "DELETE",
        URI: "/files/tus-upload-term-1",
        RemoteAddr: "127.0.0.1:12345",
        Header: { Cookie: ["session=abc123"] },
      },
    },
  };
}

/** POST a hook body, optionally carrying the shared secret tusd appends to the hook URL. */
const postHook = (body: object | string, secret?: string): Response | Promise<Response> =>
  ctx.app.request(
    secret === undefined ? "/api/tusd/hooks" : `/api/tusd/hooks?secret=${encodeURIComponent(secret)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
  );

/** Assert a refused hook call reached neither the session, storage nor the completion flow. */
const expectNoSideEffects = (): void => {
  expect(mockS3Send).not.toHaveBeenCalled();
  expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
};

// ── Tests ──

describe("tusd hook routes", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // ── POST /api/tusd/hooks — endpoint authentication ──

  describe("endpoint authentication", () => {
    it("refuses a call without the shared secret before reading the session or storage", async () => {
      hookConfig.TUSD_HOOK_SECRET = HOOK_SECRET;

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(403);
      expect(mockGetSession).not.toHaveBeenCalled();
      expectNoSideEffects();
    });

    it.each([
      ["a wrong secret of the same length", HOOK_SECRET.replace(/.$/, "X")],
      ["a wrong secret of a different length", "short"],
      ["an empty secret", ""],
    ])("refuses %s", async (_label, provided) => {
      hookConfig.TUSD_HOOK_SECRET = HOOK_SECRET;

      const res = await postHook(makePostFinishBody(), provided);

      expect(res.status).toBe(403);
      expect(mockGetSession).not.toHaveBeenCalled();
      expectNoSideEffects();
    });

    it("refuses before parsing the body", async () => {
      hookConfig.TUSD_HOOK_SECRET = HOOK_SECRET;

      const res = await postHook("{not json");

      expect(res.status).toBe(403);
    });

    it("accepts a call carrying the correct secret", async () => {
      hookConfig.TUSD_HOOK_SECRET = HOOK_SECRET;

      const res = await postHook(makePostFinishBody(), HOOK_SECRET);

      expect(res.status).toBe(200);
      expect(mockCompleteUploadFlow).toHaveBeenCalledOnce();
    });

    it("refuses every call in production when no secret is configured", async () => {
      vi.stubEnv("NODE_ENV", "production");

      const res = await postHook(makePostFinishBody(), HOOK_SECRET);

      expect(res.status).toBe(403);
      expect(mockGetSession).not.toHaveBeenCalled();
      expectNoSideEffects();
    });

    it("accepts calls outside production when no secret is configured", async () => {
      const res = await postHook(makePreCreateBody());

      expect(res.status).toBe(200);
    });

    it("warns at startup when no secret is configured", async () => {
      vi.resetModules();
      mockLoggerWarn.mockReset();

      await import("../../src/middleware/verify-tusd-hook.js");

      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.objectContaining({ event: "tusd_hook_secret_missing" }),
        expect.any(String),
      );
    });

    it("stays quiet at startup when a secret is configured", async () => {
      hookConfig.TUSD_HOOK_SECRET = HOOK_SECRET;
      vi.resetModules();
      mockLoggerWarn.mockReset();

      await import("../../src/middleware/verify-tusd-hook.js");

      expect(mockLoggerWarn).not.toHaveBeenCalled();
    });
  });

  // ── POST /api/tusd/hooks — post-finish authorization ──

  describe("post-finish authorization", () => {
    it("checks ownership of the target resource before touching storage", async () => {
      const user = makeMockUser();
      mockHydrateAuthContext.mockResolvedValueOnce({
        user,
        session: makeMockSession(),
        roles: ["stakeholder"],
      });

      const res = await postHook(makePostFinishBody({
        purpose: "content-media",
        resourceId: "content-test-1",
      }));

      expect(res.status).toBe(200);
      expect(mockVerifyOwnership).toHaveBeenCalledExactlyOnceWith(
        "content-media",
        "content-test-1",
        user.id,
        ["stakeholder"],
      );
      expect(mockS3Send).toHaveBeenCalled();
      expect(mockVerifyOwnership.mock.invocationCallOrder[0]).toBeLessThan(
        mockS3Send.mock.invocationCallOrder[0]!,
      );
    });

    it("deletes the tus object and sidecar when the caller may not write to the resource", async () => {
      mockVerifyOwnership.mockRejectedValueOnce(
        new errors.ForbiddenError("Insufficient permissions"),
      );

      const res = await postHook(makePostFinishBody({ resourceId: "someone-elses-content" }));

      expect(res.status).toBe(200);
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(MockDeleteObjectCommand).toHaveBeenCalledWith({
        Bucket: "snc-uploads",
        Key: "tus/upload-abc123",
      });
      expect(MockDeleteObjectCommand).toHaveBeenCalledWith({
        Bucket: "snc-uploads",
        Key: "tus/upload-abc123.info",
      });
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.objectContaining({
          tusId: "tus-upload-finish-1",
          resourceId: "someone-elses-content",
        }),
        "tusd post-finish: caller may not write to the upload target",
      );
    });

    it("retains the tus object when ownership fails unexpectedly", async () => {
      mockVerifyOwnership.mockRejectedValueOnce(new Error("connection terminated"));

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(500);
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(MockDeleteObjectCommand).not.toHaveBeenCalled();
    });

    it.each([
      ["a canonical object outside the tus prefix", "content/victim-content/media/video.mp4"],
      ["a traversal out of the tus prefix", "tus/../content/victim-content/media/video.mp4"],
      ["a nested path under the tus prefix", "tus/nested/upload-abc123"],
      ["the bare tus prefix", "tus/"],
      ["a dot segment", "tus/.."],
    ])("refuses %s as the storage key", async (_label, s3Key) => {
      const res = await postHook(makePostFinishBody({ s3Key }));

      expect(res.status).toBe(200);
      expect(mockVerifyOwnership).not.toHaveBeenCalled();
      expectNoSideEffects();
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.objectContaining({ tusId: "tus-upload-finish-1" }),
        "tusd post-finish: storage key is not a tusd upload object",
      );
    });

    it("refuses an object in a bucket other than the configured one", async () => {
      const res = await postHook(makePostFinishBody({ bucket: "some-other-bucket" }));

      expect(res.status).toBe(200);
      expectNoSideEffects();
    });

    it("cleans up a validated tus object with a purpose that tus does not serve", async () => {
      const res = await postHook(makePostFinishBody({ purpose: "creator-avatar" }));

      expect(res.status).toBe(200);
      expect(mockVerifyOwnership).not.toHaveBeenCalled();
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(MockDeleteObjectCommand).toHaveBeenCalledTimes(2);
    });

    it("logs cleanup failures and still attempts the sidecar deletion", async () => {
      mockVerifyOwnership.mockRejectedValueOnce(
        new errors.ForbiddenError("Insufficient permissions"),
      );
      mockS3Send
        .mockRejectedValueOnce(new Error("delete denied"))
        .mockResolvedValueOnce({});

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(200);
      expect(mockS3Send).toHaveBeenCalledTimes(2);
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.objectContaining({ error: "delete denied", key: "tus/upload-abc123" }),
        "tusd post-finish: failed to delete tus source or sidecar",
      );
    });
  });
  // ── POST /api/tusd/hooks — pre-create ──

  describe("pre-create hook", () => {
    it("rejects when no auth headers are forwarded", async () => {
      const body = {
        Type: "pre-create",
        Event: {
          Upload: {
            ID: "tus-1",
            Size: 1024,
            SizeIsDeferred: false,
            Offset: 0,
            MetaData: { purpose: "content-media", resourceId: "content-test-1" },
            IsPartial: false,
            IsFinal: false,
            PartialUploads: null,
            Storage: { Type: "s3store", Bucket: "snc-uploads", Key: "" },
          },
          HTTPRequest: {
            Method: "POST",
            URI: "/files",
            RemoteAddr: "127.0.0.1",
            // No Cookie, no Authorization
            Header: {},
          },
        },
      };

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(401);
    });

    it("rejects when getSession returns null", async () => {
      mockGetSession.mockResolvedValueOnce(null);

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody()),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(401);
    });

    it("rejects when purpose metadata is missing", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ purpose: OMIT })),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(400);
    });

    it("rejects when purpose is not a valid enum value", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ purpose: "not-a-valid-purpose" })),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(400);
    });

    it("rejects creator-avatar purpose (not in TUS_PURPOSES)", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ purpose: "creator-avatar" })),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(400);
    });

    it("rejects when resourceId metadata is missing", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ resourceId: OMIT })),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(400);
    });

    it("rejects a caller who cannot write to the target resource", async () => {
      mockVerifyOwnership.mockRejectedValueOnce(
        new errors.ForbiddenError("Insufficient permissions"),
      );

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody()),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(403);
      expect(mockVerifyOwnership).toHaveBeenCalledOnce();
    });

    it("rejects a missing target resource without leaking its existence", async () => {
      const { NotFoundError } = await import("@snc/shared");
      mockVerifyOwnership.mockRejectedValueOnce(new NotFoundError("Content not found"));

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody()),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(404);
    });

    it("rejects a MIME type that the content category does not allow", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ filetype: "audio/mpeg" })),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(400);
    });

    it("rejects a declared content-media size above its category limit", async () => {
      const { MAX_FILE_SIZES } = await import("@snc/shared");

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ size: MAX_FILE_SIZES.video + 1 })),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(400);
    });

    it.each([-1, 0])("rejects invalid declared size %d unless tus deferred the size", async (size) => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ size })),
      });
      const json = await res.json() as { RejectUpload?: boolean; HTTPResponse?: { StatusCode: number } };

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBe(true);
      expect(json.HTTPResponse?.StatusCode).toBe(400);
    });

    it("allows a deferred upload size with valid metadata", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ size: 0, sizeIsDeferred: true })),
      });
      const json = await res.json() as Record<string, unknown>;

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBeUndefined();
    });

    it("allows valid content-media with a valid session", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ purpose: "content-media" })),
      });
      const json = await res.json() as Record<string, unknown>;

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBeUndefined();
      expect(Object.keys(json)).toHaveLength(0);
    });

    it("allows valid playout-media with a valid session", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePreCreateBody({ purpose: "playout-media" })),
      });
      const json = await res.json() as Record<string, unknown>;

      expect(res.status).toBe(200);
      expect(json.RejectUpload).toBeUndefined();
    });
  });

  // ── POST /api/tusd/hooks — post-finish ──

  describe("post-finish hook", () => {
    it("copies tus object to the canonical path, deletes the tus source, and completes with the canonical key", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePostFinishBody({
          s3Key: "tus/upload-abc123",
          purpose: "content-media",
          resourceId: "content-test-1",
          filename: "My Video.mp4",
        })),
      });
      const json = await res.json() as Record<string, unknown>;

      expect(res.status).toBe(200);
      expect(Object.keys(json)).toHaveLength(0);

      expect(MockCopyObjectCommand).toHaveBeenCalledWith({
        Bucket: "snc-uploads",
        CopySource: "snc-uploads/tus/upload-abc123",
        Key: "content/content-test-1/media/my-video.mp4",
      });
      expect(MockDeleteObjectCommand).toHaveBeenCalledWith({
        Bucket: "snc-uploads",
        Key: "tus/upload-abc123",
      });
      expect(MockDeleteObjectCommand).toHaveBeenCalledWith({
        Bucket: "snc-uploads",
        Key: "tus/upload-abc123.info",
      });
      expect(mockS3Send).toHaveBeenCalledTimes(3);

      expect(mockCompleteUploadFlow).toHaveBeenCalledOnce();
      const completeCall = mockCompleteUploadFlow.mock.calls[0]?.[0] as {
        body: { key: string; purpose: string; resourceId: string };
        skipKeyValidation?: boolean;
      };
      expect(completeCall.body).toStrictEqual({
        key: "content/content-test-1/media/my-video.mp4",
        purpose: "content-media",
        resourceId: "content-test-1",
      });
      expect(completeCall.skipKeyValidation).toBeUndefined();
    });

    it("routes playout-media to the playout canonical prefix", async () => {
      mockHydrateAuthContext.mockResolvedValueOnce({
        user: makeMockUser(),
        session: makeMockSession(),
        roles: ["admin"],
      });

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePostFinishBody({
          s3Key: "tus/upload-xyz",
          purpose: "playout-media",
          resourceId: "playout-item-1",
          filename: "spot.mp4",
        })),
      });

      expect(res.status).toBe(200);
      expect(MockCopyObjectCommand).toHaveBeenCalledWith(
        expect.objectContaining({ Key: "playout/playout-item-1/source/spot.mp4" }),
      );
    });

    it("falls back to a bin extension when filename metadata is missing", async () => {
      const body = makePostFinishBody({
        s3Key: "tus/upload-noname",
      }) as { Event: { Upload: { MetaData: Record<string, string> } } };
      delete body.Event.Upload.MetaData["filename"];

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      expect(res.status).toBe(200);
      expect(MockCopyObjectCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          Key: expect.stringMatching(/^content\/content-test-1\/media\/tus-upload-finish-1\.bin$/),
        }),
      );
    });

    it("rejects an invalid stored object without copying it to the canonical path", async () => {
      mockStorage.head.mockResolvedValueOnce({
        ok: true,
        value: { size: 1024, contentType: "audio/mpeg" },
      });

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(200);
      expect(MockCopyObjectCommand).not.toHaveBeenCalled();
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(MockDeleteObjectCommand).toHaveBeenCalledWith({
        Bucket: "snc-uploads",
        Key: "tus/upload-abc123",
      });
      expect(MockDeleteObjectCommand).toHaveBeenCalledWith({
        Bucket: "snc-uploads",
        Key: "tus/upload-abc123.info",
      });
    });

    it("rejects an oversized stored audio object before copying it", async () => {
      const { MAX_FILE_SIZES } = await import("@snc/shared");
      mockVerifyOwnership.mockResolvedValueOnce({ contentType: "audio" });
      mockStorage.head.mockResolvedValueOnce({
        ok: true,
        value: { size: MAX_FILE_SIZES.audio + 1, contentType: "audio/mpeg" },
      });

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(200);
      expect(MockCopyObjectCommand).not.toHaveBeenCalled();
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(MockDeleteObjectCommand).toHaveBeenCalledTimes(2);
    });

    it("removes only the sidecar when the tus source no longer exists", async () => {
      const { NotFoundError } = await import("@snc/shared");
      mockStorage.head.mockResolvedValueOnce({
        ok: false,
        error: new NotFoundError("File not found"),
      });

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(200);
      expect(MockCopyObjectCommand).not.toHaveBeenCalled();
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(MockDeleteObjectCommand).toHaveBeenCalledOnce();
      expect(MockDeleteObjectCommand).toHaveBeenCalledWith({
        Bucket: "snc-uploads",
        Key: "tus/upload-abc123.info",
      });
    });

    it("retains the tus source when storage metadata cannot be read", async () => {
      const { AppError } = await import("@snc/shared");
      mockStorage.head.mockResolvedValueOnce({
        ok: false,
        error: new AppError("S3_ERROR", "Storage unavailable", 503),
      });

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(200);
      expect(MockCopyObjectCommand).not.toHaveBeenCalled();
      expect(MockDeleteObjectCommand).not.toHaveBeenCalled();
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
    });

    it("deletes the tus source when completion rejects the upload", async () => {
      const { ValidationError } = await import("@snc/shared");
      mockCompleteUploadFlow.mockRejectedValueOnce(new ValidationError("File too large"));

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(200);
      expect(mockStorage.delete).toHaveBeenCalledWith("content/content-test-1/media/video.mp4");
      expect(MockDeleteObjectCommand).toHaveBeenCalledTimes(2);
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.objectContaining({ code: "VALIDATION_ERROR" }),
        "tusd post-finish: upload completion rejected",
      );
    });

    it("deletes only the canonical copy and rethrows a transient scanner 503 for hook retry", async () => {
      const { AppError } = await import("@snc/shared");
      mockCompleteUploadFlow.mockRejectedValueOnce(new AppError(
        "MALWARE_SCAN_UNAVAILABLE",
        "Malware scanning service is unavailable",
        503,
      ));

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(503);
      expect(mockStorage.delete).toHaveBeenCalledWith("content/content-test-1/media/video.mp4");
      expect(MockDeleteObjectCommand).not.toHaveBeenCalled();
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.objectContaining({ event: "upload_malware_scan_unavailable" }),
        "tusd post-finish: malware scan unavailable; retained tus source for retry",
      );
    });

    it("retains the tus source when completion fails unexpectedly", async () => {
      mockCompleteUploadFlow.mockRejectedValueOnce(new Error("database unavailable"));

      const res = await postHook(makePostFinishBody());

      expect(res.status).toBe(500);
      expect(MockDeleteObjectCommand).not.toHaveBeenCalled();
    });

    it("logs error and skips completion when the S3 copy fails", async () => {
      mockS3Send.mockRejectedValueOnce(new Error("AccessDenied"));

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePostFinishBody()),
      });

      expect(res.status).toBe(200);
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.objectContaining({
          tusId: "tus-upload-finish-1",
          tusKey: "tus/upload-abc123",
          error: "AccessDenied",
        }),
        "tusd post-finish: failed to copy tus object to canonical path",
      );
    });

    it("logs error and returns 200 when session is invalid", async () => {
      mockGetSession.mockResolvedValueOnce(null);

      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePostFinishBody()),
      });

      expect(res.status).toBe(200);
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.objectContaining({ tusId: "tus-upload-finish-1" }),
        "tusd post-finish: invalid session",
      );
    });

    it("logs error and returns 200 when storage type is not s3store", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePostFinishBody({ storageType: "filestore" })),
      });

      expect(res.status).toBe(200);
      expect(mockCompleteUploadFlow).not.toHaveBeenCalled();
      expect(mockLoggerError).toHaveBeenCalledWith(
        expect.objectContaining({ storageType: "filestore" }),
        "tusd post-finish: unexpected storage type",
      );
    });
  });

  // ── POST /api/tusd/hooks — post-terminate ──

  describe("post-terminate hook", () => {
    it("returns 200 with empty body", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePostTerminateBody()),
      });
      const json = await res.json() as Record<string, unknown>;

      expect(res.status).toBe(200);
      expect(Object.keys(json)).toHaveLength(0);
    });
  });

  // ── POST /api/tusd/hooks — unknown hook type ──

  describe("unknown hook type", () => {
    it("returns {} and logs a warning for unhandled hook types", async () => {
      const res = await ctx.app.request("/api/tusd/hooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          Type: "post-receive",
          Event: {
            Upload: {
              ID: "tus-unknown-1",
              Size: 1024,
              SizeIsDeferred: false,
              Offset: 512,
              MetaData: {},
              IsPartial: false,
              IsFinal: false,
              PartialUploads: null,
              Storage: { Type: "s3store", Bucket: "snc-uploads", Key: "" },
            },
            HTTPRequest: {
              Method: "PATCH",
              URI: "/files/tus-unknown-1",
              RemoteAddr: "127.0.0.1",
              Header: {},
            },
          },
        }),
      });
      const json = await res.json() as Record<string, unknown>;

      expect(res.status).toBe(200);
      expect(Object.keys(json)).toHaveLength(0);
      expect(mockLoggerWarn).toHaveBeenCalledWith(
        expect.objectContaining({ hookType: "post-receive" }),
        "Unhandled tusd hook type",
      );
    });
  });
});
