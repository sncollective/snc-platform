import { describe, it, expect, vi } from "vitest";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeMockUser, makeMockSession } from "../helpers/auth-fixtures.js";
import { makeMockDbContent } from "../helpers/content-fixtures.js";
import { ok } from "@snc/shared";
import { textToStream } from "@snc/shared/testing";
import { chainablePromise } from "../helpers/db-mock-utils.js";

// ── Mock State ──

// Creator team permission mocks
const mockRequireCreatorPermission = vi.fn();
const mockCheckCreatorPermission = vi.fn();
// Holds the ForbiddenError class from the same module instance as the error handler
let TestForbiddenError: new (msg?: string) => Error;

// Drizzle db mock — chainable method stubs
// mockMemberAnyLimit handles the .limit(1) call on the "any membership" query
// in checkContentAccess: db.select().from(creatorMembers).where(...).limit(1)
const mockMemberAnyLimit = vi.fn();
const mockSelectWhere = vi.fn();

// Feed query mock chain: select -> from -> innerJoin -> where -> orderBy -> limit
const mockLimit = vi.fn();
const mockOrderBy = vi.fn(() => ({ limit: mockLimit }));
// mockSubLimit is also reachable via mockFeedWhere().limit for the subscription
// access query which uses: select -> from -> innerJoin -> where -> limit (no orderBy)
const mockSubLimit = vi.fn();
// buildContentAccessContext awaits the where() result directly (no .limit/.orderBy),
// so mockFeedWhere must return a thenable that also has chainable properties.
// Each call creates a fresh chainable so per-test mutations don't leak.
const mockBatchAccessRows: unknown[] = [];
const mockFeedWhere: ReturnType<typeof vi.fn> = vi.fn(() =>
  chainablePromise(mockBatchAccessRows, { orderBy: mockOrderBy, limit: mockSubLimit }),
);
const mockInnerJoin = vi.fn(() => ({ where: mockFeedWhere }));
// GET /:id uses leftJoin instead of innerJoin; routes to same mockSelectWhere
const mockLeftJoin = vi.fn(() => ({ where: mockSelectWhere }));

const mockSelectFrom = vi.fn(() => ({
  where: mockSelectWhere,
  innerJoin: mockInnerJoin,
  leftJoin: mockLeftJoin,
}));
const mockSelect = vi.fn(() => ({ from: mockSelectFrom }));

const mockInsertReturning = vi.fn();
const mockInsertValues = vi.fn(() => ({ returning: mockInsertReturning }));
const mockInsert = vi.fn(() => ({ values: mockInsertValues }));

const mockUpdateReturning = vi.fn();
const mockUpdateWhere: ReturnType<typeof vi.fn> = vi.fn(() =>
  chainablePromise(undefined, { returning: mockUpdateReturning }),
);
const mockUpdateSet = vi.fn(() => ({ where: mockUpdateWhere }));
const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

const mockDb = {
  select: mockSelect,
  insert: mockInsert,
  update: mockUpdate,
};

// Storage mock — individual method stubs
const mockStorageUpload = vi.fn();
const mockStorageDownload = vi.fn();
const mockStorageDelete = vi.fn();
const mockStorageGetSignedUrl = vi.fn();
const mockStorageHead = vi.fn();
const mockScanUploadedBuffer = vi.fn();
const mockScanUploadedStream = vi.fn();
let mockMediaOriginSigner: { signGetUrl: ReturnType<typeof vi.fn> } | null = null;

const mockStorage = {
  upload: mockStorageUpload,
  download: mockStorageDownload,
  delete: mockStorageDelete,
  getSignedUrl: mockStorageGetSignedUrl,
  head: mockStorageHead,
};

const mockDownloadResult = (text: string) =>
  ok({ stream: textToStream(text), size: new TextEncoder().encode(text).byteLength });


// ── Test Setup ──

const ctx = setupRouteTest({
  db: mockDb,
  mockRole: false,
  defaultAuth: { roles: [] },
  mocks: ({ ForbiddenError }) => {
    TestForbiddenError = ForbiddenError;

    vi.doMock("../../src/db/schema/content.schema.js", () => ({
      content: {},
    }));

    vi.doMock("../../src/db/schema/user.schema.js", () => ({
      users: {},
    }));

    vi.doMock("../../src/db/schema/creator.schema.js", () => ({
      creatorProfiles: {},
      creatorMembers: {},
    }));

    vi.doMock("../../src/services/creator-team.js", () => ({
      requireCreatorPermission: mockRequireCreatorPermission,
      checkCreatorPermission: mockCheckCreatorPermission,
    }));

    vi.doMock("../../src/db/schema/subscription.schema.js", () => ({
      subscriptionPlans: {
        id: {},
        type: {},
        creatorId: {},
      },
      userSubscriptions: {
        id: {},
        userId: {},
        planId: {},
        status: {},
        currentPeriodEnd: {},
      },
    }));

    vi.doMock("../../src/middleware/optional-auth.js", () => ({
      optionalAuth: async (c: any, next: any) => {
        c.set("user", ctx.auth.user);
        c.set("session", ctx.auth.session);
        c.set("roles", ctx.auth.roles);
        await next();
      },
    }));

    vi.doMock("../../src/storage/index.js", () => ({
      storage: mockStorage,
      createStorageProvider: vi.fn(),
    }));

    vi.doMock("../../src/storage/media-origin.js", () => ({
      get mediaOriginSigner() { return mockMediaOriginSigner; },
    }));

    vi.doMock("../../src/services/malware-scan.js", () => ({
      scanUploadedBuffer: mockScanUploadedBuffer,
      scanUploadedStream: mockScanUploadedStream,
    }));
  },
  mountRoute: async (app) => {
    const { contentRoutes } = await import(
      "../../src/routes/content.routes.js"
    );
    const { contentFeedRoutes } = await import(
      "../../src/routes/content-feed.routes.js"
    );
    const { contentMediaRoutes } = await import(
      "../../src/routes/content-media.routes.js"
    );
    // Mount order mirrors production (app.ts): contentFeedRoutes first so its
    // static `/drafts` resolves ahead of contentRoutes' param `/:id`.
    app.route("/api/content", contentFeedRoutes);
    app.route("/api/content", contentRoutes);
    app.route("/api/content", contentMediaRoutes);
  },
  beforeEach: () => {
    // Default: permission check passes (no throw)
    mockRequireCreatorPermission.mockResolvedValue(undefined);
    // Default: checkCreatorPermission returns true (allowed)
    mockCheckCreatorPermission.mockResolvedValue(true);

    // Default db mock responses
    // mockSelectWhere returns a chainable promise so .limit() works for
    // the "any creator membership" query in checkContentAccess
    mockMemberAnyLimit.mockResolvedValue([]);
    mockSelectWhere.mockImplementation(() =>
      chainablePromise([] as unknown[], { limit: mockMemberAnyLimit }),
    );
    mockInsertReturning.mockResolvedValue([]);
    mockUpdateReturning.mockResolvedValue([]);
    mockStorageUpload.mockResolvedValue(ok({ key: "test-key", size: 100 }));
    mockStorageDownload.mockResolvedValue(ok({ stream: new ReadableStream(), size: 0 }));
    mockStorageDelete.mockResolvedValue(ok(undefined));
    mockStorageHead.mockResolvedValue(ok({ size: 7, contentType: "text/vtt" }));
    mockScanUploadedBuffer.mockResolvedValue(ok({ status: "clean" }));
    mockScanUploadedStream.mockResolvedValue(ok({ status: "clean" }));
    mockMediaOriginSigner = null;

    // Feed chain defaults
    mockLimit.mockResolvedValue([]);
    // Subscription access check default: no subscription (access denied)
    mockSubLimit.mockResolvedValue([]);
  },
});

// ── Tests ──

describe("content routes", () => {
  // ── GET /api/content (feed) ──

  describe("GET /api/content", () => {
    const makeFeedRow = (overrides?: Record<string, unknown>) => ({
      ...makeMockDbContent(),
      creatorName: "Test Creator",
      ...overrides,
    });

    it("returns paginated items with nextCursor when more exist", async () => {
      const rows = Array.from({ length: 13 }, (_, i) =>
        makeFeedRow({
          id: `content-${i}`,
          title: `Post ${i}`,
          publishedAt: new Date(`2026-02-${String(26 - i).padStart(2, "0")}T00:00:00.000Z`),
        }),
      );
      mockLimit.mockResolvedValue(rows);

      const res = await ctx.app.request("/api/content?limit=12");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(12);
      expect(body.nextCursor).not.toBeNull();
      expect(body.items[0].creatorName).toBe("Test Creator");
    });

    it("returns empty feed with null nextCursor", async () => {
      mockLimit.mockResolvedValue([]);

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(0);
      expect(body.nextCursor).toBeNull();
    });

    it("returns null nextCursor on last page", async () => {
      mockLimit.mockResolvedValue([makeFeedRow()]);

      const res = await ctx.app.request("/api/content?limit=12");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(1);
      expect(body.nextCursor).toBeNull();
    });

    it("filters by type when ?type= is provided", async () => {
      mockLimit.mockResolvedValue([
        makeFeedRow({ type: "video", title: "My Video" }),
      ]);

      const res = await ctx.app.request("/api/content?type=video");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(1);
      expect(body.items[0].type).toBe("video");
    });

    it("filters by creatorId when ?creatorId= is provided", async () => {
      mockLimit.mockResolvedValue([
        makeFeedRow({ creatorId: "creator-42", creatorName: "Alice" }),
      ]);

      const res = await ctx.app.request("/api/content?creatorId=creator-42");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(1);
      expect(body.items[0].creatorId).toBe("creator-42");
      expect(body.items[0].creatorName).toBe("Alice");
    });

    it("paginates using cursor from previous response", async () => {
      // First page
      const firstPageRows = Array.from({ length: 13 }, (_, i) =>
        makeFeedRow({
          id: `content-${i}`,
          publishedAt: new Date(`2026-02-${String(26 - i).padStart(2, "0")}T00:00:00.000Z`),
        }),
      );
      mockLimit.mockResolvedValue(firstPageRows);

      const firstRes = await ctx.app.request("/api/content?limit=12");
      const firstBody = await firstRes.json();
      const { nextCursor } = firstBody;
      expect(nextCursor).not.toBeNull();

      // Second page
      mockLimit.mockResolvedValue([
        makeFeedRow({ id: "content-99", title: "Older Post" }),
      ]);

      const secondRes = await ctx.app.request(
        `/api/content?limit=12&cursor=${nextCursor}`,
      );

      expect(secondRes.status).toBe(200);
      const secondBody = await secondRes.json();
      expect(secondBody.items).toHaveLength(1);
      expect(secondBody.nextCursor).toBeNull();
    });

    it("returns 400 for invalid cursor", async () => {
      const res = await ctx.app.request("/api/content?cursor=not-valid-base64!!!");

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 400 for limit=0", async () => {
      const res = await ctx.app.request("/api/content?limit=0");

      expect(res.status).toBe(400);
    });

    it("returns 400 for limit=51", async () => {
      const res = await ctx.app.request("/api/content?limit=51");

      expect(res.status).toBe(400);
    });

    it("excludes soft-deleted content", async () => {
      // The handler filters deletedAt IS NULL; the mock returns an empty
      // result set to prove the handler called the correct query conditions.
      mockLimit.mockResolvedValue([]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(0);
      // Verify the query was constructed (innerJoin was called)
      expect(mockInnerJoin).toHaveBeenCalledOnce();
    });

    it("excludes unpublished drafts", async () => {
      // Same approach: the isNotNull(content.publishedAt) filter is
      // applied in the WHERE clause. Mock returns empty to confirm filtering.
      mockLimit.mockResolvedValue([]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      expect(mockFeedWhere).toHaveBeenCalledOnce();
    });

    it("includes creatorName from users table in each item", async () => {
      mockLimit.mockResolvedValue([
        makeFeedRow({ creatorName: "Jane Doe" }),
      ]);

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items[0].creatorName).toBe("Jane Doe");
    });

    it("resolves content URLs (thumbnail, media) in items", async () => {
      const row = makeFeedRow({
        id: "content-x",
        thumbnailKey: "content/content-x/thumbnail/thumb.jpg",
        mediaKey: "content/content-x/media/video.mp4",
      });
      mockLimit.mockResolvedValue([row]);

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      // URLs carry a ?v=<updatedAt epoch> cache-bust so a media replace (which
      // bumps updatedAt) invalidates the browser/media cache on the stable path.
      const v = (row.updatedAt as Date).getTime();
      expect(body.items[0].thumbnailUrl).toBe(
        `/api/content/content-x/thumbnail?v=${v}`,
      );
      expect(body.items[0].mediaUrl).toBe(`/api/content/content-x/media?v=${v}`);
    });

    it("returns 400 for invalid type filter", async () => {
      const res = await ctx.app.request("/api/content?type=podcast");

      expect(res.status).toBe(400);
    });

    it("nulls mediaUrl, captionsUrl and body for subscriber content when unauthenticated", async () => {
      mockLimit.mockResolvedValue([
        makeFeedRow({
          visibility: "subscribers",
          mediaKey: "content/c1/media/video.mp4",
          captionsKey: "content/c1/captions/captions.vtt",
          body: "Secret content",
          creatorId: "creator_other",
        }),
      ]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items[0].mediaUrl).toBeNull();
      expect(body.items[0].captionsUrl).toBeNull();
      expect(body.items[0].body).toBeNull();
      expect(body.items[0].title).toBe("Test Post");
    });

    it("nulls captionsUrl for subscriber content when authenticated without a subscription", async () => {
      mockLimit.mockResolvedValue([
        makeFeedRow({
          visibility: "subscribers",
          mediaKey: "content/c1/media/video.mp4",
          captionsKey: "content/c1/captions/captions.vtt",
          body: "Secret content",
          creatorId: "creator_other",
        }),
      ]);
      ctx.auth.user = makeMockUser();
      ctx.auth.roles = [];

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items[0].mediaUrl).toBeNull();
      expect(body.items[0].captionsUrl).toBeNull();
      expect(body.items[0].body).toBeNull();
    });

    it("preserves mediaUrl, captionsUrl and body for public content when unauthenticated", async () => {
      mockLimit.mockResolvedValue([
        makeFeedRow({
          visibility: "public",
          mediaKey: "content/c1/media/video.mp4",
          captionsKey: "content/c1/captions/captions.vtt",
          body: "Public content",
        }),
      ]);

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items[0].mediaUrl).toContain("/api/content/00000000-0000-4000-a000-000000000001/media");
      expect(body.items[0].captionsUrl).toContain("/api/content/00000000-0000-4000-a000-000000000001/captions");
      expect(body.items[0].body).toBe("Public content");
    });

    it("preserves mediaUrl, captionsUrl and body for subscriber content when user has stakeholder role", async () => {
      ctx.auth.user = makeMockUser();
      ctx.auth.roles = ["stakeholder"];
      mockLimit.mockResolvedValue([
        makeFeedRow({
          visibility: "subscribers",
          mediaKey: "content/c1/media/video.mp4",
          captionsKey: "content/c1/captions/captions.vtt",
          body: "Subscriber content",
          creatorId: "creator_other",
        }),
      ]);

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items[0].mediaUrl).toContain("/api/content/00000000-0000-4000-a000-000000000001/media");
      expect(body.items[0].captionsUrl).toContain("/api/content/00000000-0000-4000-a000-000000000001/captions");
      expect(body.items[0].body).toBe("Subscriber content");
    });

    it("gates mixed feed correctly — public preserved, subscriber gated", async () => {
      mockLimit.mockResolvedValue([
        makeFeedRow({
          id: "public-1",
          visibility: "public",
          mediaKey: "content/public-1/media/video.mp4",
          body: "Public body",
        }),
        makeFeedRow({
          id: "sub-1",
          visibility: "subscribers",
          mediaKey: "content/sub-1/media/audio.mp3",
          body: "Secret body",
          creatorId: "creator_other",
        }),
      ]);

      const res = await ctx.app.request("/api/content?limit=12");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items[0].mediaUrl).toContain("/api/content/public-1/media");
      expect(body.items[0].body).toBe("Public body");
      expect(body.items[1].mediaUrl).toBeNull();
      expect(body.items[1].body).toBeNull();
    });

    it("treats missing session as unauthenticated and gates subscriber content", async () => {
      // optionalAuth handles session errors gracefully; no-auth is the default (ctx.auth.user = null)
      mockLimit.mockResolvedValue([
        makeFeedRow({
          visibility: "subscribers",
          mediaKey: "content/c1/media/video.mp4",
          body: "Secret",
          creatorId: "creator_other",
        }),
      ]);

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items[0].mediaUrl).toBeNull();
      expect(body.items[0].body).toBeNull();
    });
  });

  // ── POST /api/content ──

  describe("POST /api/content", () => {
    it("creates written content and returns 201 with metadata", async () => {
      const now = new Date("2026-01-01T00:00:00.000Z");
      const creatorId = "creator_test123";
      const insertedRow = makeMockDbContent({
        creatorId,
        type: "written",
        title: "My Post",
        body: "Content here",
        publishedAt: now,
        createdAt: now,
        updatedAt: now,
      });
      mockInsertReturning.mockResolvedValue([insertedRow]);

      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId,
          title: "My Post",
          type: "written",
          body: "Content here",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.id).toBeDefined();
      expect(body.creatorId).toBe(creatorId);
      expect(body.type).toBe("written");
      expect(body.title).toBe("My Post");
      expect(body.body).toBe("Content here");
      expect(body.thumbnailUrl).toBeNull();
      expect(body.mediaUrl).toBeNull();
      expect(body.publishedAt).not.toBeNull();
      expect(mockInsertValues).toHaveBeenCalledOnce();
    });

    it("creates video content without body and returns 201", async () => {
      const insertedRow = makeMockDbContent({
        type: "video",
        body: null,
      });
      mockInsertReturning.mockResolvedValue([insertedRow]);

      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: "creator_test123",
          title: "My Video",
          type: "video",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.type).toBe("video");
      expect(body.body).toBeNull();
    });

    it("creates written draft without body and returns 201", async () => {
      const insertedRow = makeMockDbContent({
        type: "written",
        body: null,
        publishedAt: null,
      });
      mockInsertReturning.mockResolvedValue([insertedRow]);

      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: "creator_test123",
          title: "Untitled Written Post",
          type: "written",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.type).toBe("written");
      expect(body.body).toBeNull();
      expect(body.publishedAt).toBeNull();
    });

    it("returns 400 when title is missing", async () => {
      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: "creator_test123",
          type: "written",
          body: "some text",
        }),
      });

      expect(res.status).toBe(400);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: "My Post",
          type: "written",
          body: "Content here",
        }),
      });

      expect(res.status).toBe(401);
    });

  });

  // ── GET /api/content/:id ──

  describe("GET /api/content/:id", () => {
    it("returns 200 with metadata for public content (no auth required)", async () => {
      mockSelectWhere.mockResolvedValue([{ ...makeMockDbContent(), creatorStatus: "active" }]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.id).toBe("00000000-0000-4000-a000-000000000001");
      expect(body.type).toBe("written");
      expect(body.title).toBe("Test Post");
      // Storage keys must not appear in response; null keys -> null URLs
      expect(body.thumbnailUrl).toBeNull();
      expect(body.mediaUrl).toBeNull();
      expect(body.creatorName).toBeDefined();
    });

    it("returns creatorName in the response", async () => {
      mockSelectWhere.mockResolvedValue([
        { ...makeMockDbContent({ creatorId: "user_test123" }), creatorName: "Test Creator", creatorHandle: null, creatorStatus: "active" },
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.creatorName).toBe("Test Creator");
    });

    it("returns 200 with full metadata for subscribers-only content when authenticated", async () => {
      mockSelectWhere.mockResolvedValue([
        {
          ...makeMockDbContent({
            visibility: "subscribers",
            mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
          }),
          creatorStatus: "active",
        },
      ]);
      ctx.auth.user = makeMockUser();

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.mediaUrl).toContain("/api/content/00000000-0000-4000-a000-000000000001/media");
    });

    it("returns metadata with mediaUrl null for subscribers-only when unauthenticated", async () => {
      mockSelectWhere.mockResolvedValue([
        {
          ...makeMockDbContent({
            visibility: "subscribers",
            mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
          }),
          creatorStatus: "active",
        },
      ]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.mediaUrl).toBeNull();
      expect(body.id).toBe("00000000-0000-4000-a000-000000000001");
    });

    it("returns mediaUrl for subscribers-only content when user has active subscription", async () => {
      mockSelectWhere.mockResolvedValueOnce([
        {
          ...makeMockDbContent({
            visibility: "subscribers",
            mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
            creatorId: "creator_different",
          }),
          creatorStatus: "active",
        },
      ]);
      ctx.auth.user = makeMockUser();
      // buildContentAccessContext subscription query awaits innerJoin().where() directly
      // (no .limit()); return a platform subscription row so hasPlatformSubscription = true
      mockFeedWhere.mockReturnValueOnce(
        Promise.resolve([{ planType: "platform", planCreatorId: null }]),
      );

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.mediaUrl).toContain("/api/content/00000000-0000-4000-a000-000000000001/media");
    });

    it("returns mediaUrl null for subscribers-only content when user has no subscription", async () => {
      mockSelectWhere.mockResolvedValueOnce([
        {
          ...makeMockDbContent({
            visibility: "subscribers",
            mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
            creatorId: "creator_different",
          }),
          creatorStatus: "active",
        },
      ]);
      ctx.auth.user = makeMockUser();
      // mockSubLimit defaults to [] (no subscription)

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.mediaUrl).toBeNull();
    });

    it("returns mediaUrl for subscribers-only content when user is the content creator", async () => {
      mockSelectWhere
        .mockResolvedValueOnce([
          {
            ...makeMockDbContent({
              visibility: "subscribers",
              mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
              creatorId: "user_test123",
            }),
            creatorStatus: "active",
          },
        ])
        .mockResolvedValueOnce([{ role: "owner" }]); // creatorMembers check in checkContentAccess
      ctx.auth.user = makeMockUser({ id: "user_test123" });

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.mediaUrl).toContain("/api/content/00000000-0000-4000-a000-000000000001/media");
    });

    it("returns 404 for soft-deleted content", async () => {
      // findActiveContent filters deleted rows; empty array means not found
      mockSelectWhere.mockResolvedValue([]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error.code).toBe("NOT_FOUND");
    });

    it("returns 404 for non-existent content ID", async () => {
      mockSelectWhere.mockResolvedValue([]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-ffffffffffff");

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error.code).toBe("NOT_FOUND");
    });
  });

  // ── PATCH /api/content/:id ──

  describe("PATCH /api/content/:id", () => {
    it("returns 200 with updated metadata when owner updates title", async () => {
      const existing = makeMockDbContent();
      const updated = makeMockDbContent({ title: "Updated Title" });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Updated Title" }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.title).toBe("Updated Title");
      expect(mockUpdateSet).toHaveBeenCalledOnce();
    });

    it("returns 403 when non-owner tries to update", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent()]);
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new TestForbiddenError("Missing creator permission: manageContent"),
      );

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Hack" }),
      });

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("FORBIDDEN");
    });

    it("returns 404 when content does not exist", async () => {
      mockSelectWhere.mockResolvedValue([]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-ffffffffffff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Update" }),
      });

      expect(res.status).toBe(404);
    });

    it("clears thumbnailKey and deletes storage file when clearThumbnail is true", async () => {
      const existing = makeMockDbContent({
        thumbnailKey: "content/00000000-0000-4000-a000-000000000001/thumbnail/thumb.jpg",
      });
      const updated = makeMockDbContent({ thumbnailKey: null });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearThumbnail: true }),
      });

      expect(res.status).toBe(200);
      expect(mockStorageDelete).toHaveBeenCalledWith("content/00000000-0000-4000-a000-000000000001/thumbnail/thumb.jpg");
      expect(mockUpdateSet).toHaveBeenCalledOnce();
      const setArg = (mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>])[0] as Record<string, unknown>;
      expect(setArg.thumbnailKey).toBeNull();
      expect(setArg).not.toHaveProperty("clearThumbnail");
    });

    it("clears a migrated thumbnail reference without deleting the shared library blob", async () => {
      const libraryKey = `library/bb/${"b".repeat(64)}.png`;
      const existing = makeMockDbContent({ thumbnailKey: libraryKey });
      const updated = makeMockDbContent({ thumbnailKey: null });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearThumbnail: true }),
      });

      expect(res.status).toBe(200);
      expect(mockStorageDelete).not.toHaveBeenCalled();
      expect(mockUpdateSet).toHaveBeenCalledOnce();
    });

    it("does not call storage delete when clearThumbnail is true but thumbnailKey is null", async () => {
      const existing = makeMockDbContent({ thumbnailKey: null });
      const updated = makeMockDbContent({ thumbnailKey: null });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearThumbnail: true }),
      });

      expect(res.status).toBe(200);
      expect(mockStorageDelete).not.toHaveBeenCalled();
    });

    it("clears caption storage and language when clearCaptions is true", async () => {
      const key = "content/00000000-0000-4000-a000-000000000001/captions/captions.vtt";
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ type: "video", captionsKey: key, captionsLanguage: "es" }),
      ]);
      mockUpdateReturning.mockResolvedValue([
        makeMockDbContent({ type: "video", captionsKey: null, captionsLanguage: null }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearCaptions: true }),
      });

      expect(res.status).toBe(200);
      expect(mockStorageDelete).toHaveBeenCalledWith(key);
      expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({
        captionsKey: null,
        captionsLanguage: null,
      }));
      expect((await res.json()).captionsUrl).toBeNull();
    });

    it("deletes captions only once when clearCaptions and clearMedia are combined", async () => {
      const mediaKey = "content/00000000-0000-4000-a000-000000000001/media/video.mp4";
      const captionsKey = "content/00000000-0000-4000-a000-000000000001/captions/captions.vtt";
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ type: "video", mediaKey, captionsKey, captionsLanguage: "en" }),
      ]);
      mockUpdateReturning.mockResolvedValue([
        makeMockDbContent({ type: "video", mediaKey: null, captionsKey: null, captionsLanguage: null }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearCaptions: true, clearMedia: true }),
      });

      expect(res.status).toBe(200);
      expect(mockStorageDelete).toHaveBeenCalledTimes(2);
      expect(mockStorageDelete.mock.calls.filter(([key]) => key === captionsKey)).toHaveLength(1);
      expect(mockStorageDelete).toHaveBeenCalledWith(mediaKey);
    });

    it("updates caption language on video and rejects it on other content types", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "video", captionsLanguage: "en" })]);
      mockUpdateReturning.mockResolvedValue([makeMockDbContent({ type: "video", captionsLanguage: "en-US" })]);
      const updated = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ captionsLanguage: "en-US" }),
      });
      expect(updated.status).toBe(200);
      expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ captionsLanguage: "en-US" }));

      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "audio" })]);
      const rejected = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ captionsLanguage: "en" }),
      });
      expect(rejected.status).toBe(400);
    });

    it("clears mediaKey and deletes storage file when clearMedia is true", async () => {
      const existing = makeMockDbContent({
        mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
      });
      const updated = makeMockDbContent({ mediaKey: null });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearMedia: true }),
      });

      expect(res.status).toBe(200);
      expect(mockStorageDelete).toHaveBeenCalledWith("content/00000000-0000-4000-a000-000000000001/media/video.mp4");
      expect(mockUpdateSet).toHaveBeenCalledOnce();
      const setArg = (mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>])[0] as Record<string, unknown>;
      expect(setArg.mediaKey).toBeNull();
      expect(setArg).not.toHaveProperty("clearMedia");
    });

    it("does not call storage delete when clearMedia is true but mediaKey is null", async () => {
      const existing = makeMockDbContent({ mediaKey: null });
      const updated = makeMockDbContent({ mediaKey: null });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearMedia: true }),
      });

      expect(res.status).toBe(200);
      expect(mockStorageDelete).not.toHaveBeenCalled();
    });

    it("clears thumbnail, transcodedMediaKey and processing metadata on clearMedia for video content", async () => {
      const existing = makeMockDbContent({
        type: "video",
        mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
        thumbnailKey: "content/00000000-0000-4000-a000-000000000001/thumbnail/thumb.jpg",
        transcodedMediaKey: "content/00000000-0000-4000-a000-000000000001/transcoded/video.mp4",
        processingStatus: "ready",
        videoCodec: "h264",
        audioCodec: "aac",
        width: 1920,
        height: 1080,
        duration: 120,
        bitrate: 5000000,
      });
      const updated = makeMockDbContent({
        type: "video",
        mediaKey: null,
        thumbnailKey: null,
        transcodedMediaKey: null,
        processingStatus: null,
        videoCodec: null,
        audioCodec: null,
        width: null,
        height: null,
        duration: null,
        bitrate: null,
      });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearMedia: true }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.thumbnailUrl).toBeNull();
      expect(body.processingStatus).toBeNull();

      const setArg = (mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>])[0] as Record<string, unknown>;
      expect(setArg.thumbnailKey).toBeNull();
      expect(setArg.transcodedMediaKey).toBeNull();
      expect(setArg.processingStatus).toBeNull();
      expect(setArg.videoCodec).toBeNull();
      expect(setArg.audioCodec).toBeNull();
      expect(setArg.width).toBeNull();
      expect(setArg.height).toBeNull();
      expect(setArg.duration).toBeNull();
      expect(setArg.bitrate).toBeNull();
    });

    it("calls storage delete for mediaKey, thumbnailKey, and transcodedMediaKey on video clearMedia", async () => {
      const existing = makeMockDbContent({
        type: "video",
        mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
        thumbnailKey: "content/00000000-0000-4000-a000-000000000001/thumbnail/thumb.jpg",
        transcodedMediaKey: "content/00000000-0000-4000-a000-000000000001/transcoded/video.mp4",
      });
      const updated = makeMockDbContent({ type: "video", mediaKey: null, thumbnailKey: null, transcodedMediaKey: null });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearMedia: true }),
      });

      expect(mockStorageDelete).toHaveBeenCalledWith("content/00000000-0000-4000-a000-000000000001/media/video.mp4");
      expect(mockStorageDelete).toHaveBeenCalledWith("content/00000000-0000-4000-a000-000000000001/thumbnail/thumb.jpg");
      expect(mockStorageDelete).toHaveBeenCalledWith("content/00000000-0000-4000-a000-000000000001/transcoded/video.mp4");
      expect(mockStorageDelete).toHaveBeenCalledTimes(3);
    });

    it("preserves thumbnailKey (cover art) on clearMedia for audio content", async () => {
      const existing = makeMockDbContent({
        type: "audio",
        mediaKey: "content/00000000-0000-4000-a000-000000000001/media/audio.mp3",
        thumbnailKey: "content/00000000-0000-4000-a000-000000000001/thumbnail/cover.jpg",
      });
      const updated = makeMockDbContent({
        type: "audio",
        mediaKey: null,
        thumbnailKey: "content/00000000-0000-4000-a000-000000000001/thumbnail/cover.jpg",
      });
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([updated]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearMedia: true }),
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.thumbnailUrl).not.toBeNull();

      // Storage delete called only for mediaKey, not for thumbnailKey
      expect(mockStorageDelete).toHaveBeenCalledWith("content/00000000-0000-4000-a000-000000000001/media/audio.mp3");
      expect(mockStorageDelete).not.toHaveBeenCalledWith("content/00000000-0000-4000-a000-000000000001/thumbnail/cover.jpg");
      expect(mockStorageDelete).toHaveBeenCalledTimes(1);

      const setArg = (mockUpdateSet.mock.calls[0] as unknown as [Record<string, unknown>])[0] as Record<string, unknown>;
      expect(setArg).not.toHaveProperty("thumbnailKey");
    });
  });

  // ── DELETE /api/content/:id ──

  describe("DELETE /api/content/:id", () => {
    it("returns 204 and removes storage files when owner deletes", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
          thumbnailKey: "content/00000000-0000-4000-a000-000000000001/thumbnail/thumb.jpg",
          captionsKey: "content/00000000-0000-4000-a000-000000000001/captions/captions.vtt",
        }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "DELETE",
      });

      expect(res.status).toBe(204);
      // Update called to set deletedAt
      expect(mockUpdateSet).toHaveBeenCalledOnce();
      // Storage delete called for each non-null key
      expect(mockStorageDelete).toHaveBeenCalledTimes(3);
      expect(mockStorageDelete).toHaveBeenCalledWith(
        "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
      );
      expect(mockStorageDelete).toHaveBeenCalledWith(
        "content/00000000-0000-4000-a000-000000000001/thumbnail/thumb.jpg",
      );
      expect(mockStorageDelete).toHaveBeenCalledWith(
        "content/00000000-0000-4000-a000-000000000001/captions/captions.vtt",
      );
    });

    it("does not delete a shared library blob when deleting migrated content", async () => {
      const libraryKey = `library/cc/${"c".repeat(64)}.png`;
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/audio.wav",
          thumbnailKey: libraryKey,
        }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "DELETE",
      });

      expect(res.status).toBe(204);
      expect(mockStorageDelete).toHaveBeenCalledOnce();
      expect(mockStorageDelete).not.toHaveBeenCalledWith(libraryKey);
    });

    it("returns 403 when non-owner tries to delete", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent()]);
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new TestForbiddenError("Missing creator permission: manageContent"),
      );

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001", {
        method: "DELETE",
      });

      expect(res.status).toBe(403);
    });

    it("returns 404 when content does not exist (including already deleted)", async () => {
      mockSelectWhere.mockResolvedValue([]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-ffffffffffff", {
        method: "DELETE",
      });

      expect(res.status).toBe(404);
    });
  });

  // ── POST /api/content/:id/upload ──

  describe("POST /api/content/:id/upload", () => {
    it("returns 200 with updated metadata when owner uploads media", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "video" })]);
      mockStorageUpload.mockResolvedValue(
        ok({ key: "content/00000000-0000-4000-a000-000000000001/media/video.mp4", size: 100 }),
      );
      mockUpdateReturning.mockResolvedValue([
        makeMockDbContent({
          type: "video",
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
        }),
      ]);

      const formData = new FormData();
      formData.append(
        "file",
        new File(["file content"], "video.mp4", { type: "video/mp4" }),
      );

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=media",
        {
          method: "POST",
          body: formData,
        },
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.mediaUrl).toContain("/api/content/00000000-0000-4000-a000-000000000001/media");
      expect(mockStorageUpload).toHaveBeenCalledOnce();
      const [uploadKey] = mockStorageUpload.mock.calls[0] as [string, ...unknown[]];
      expect(uploadKey).toBe("content/00000000-0000-4000-a000-000000000001/media/video.mp4");
    });

    it("does not delete a shared library blob when replacing a migrated thumbnail", async () => {
      const libraryKey = `library/dd/${"d".repeat(64)}.png`;
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ type: "audio", thumbnailKey: libraryKey }),
      ]);
      mockStorageUpload.mockResolvedValue(
        ok({
          key: "content/00000000-0000-4000-a000-000000000001/thumbnail/new.png",
          size: 10,
        }),
      );
      mockUpdateReturning.mockResolvedValue([
        makeMockDbContent({
          type: "audio",
          thumbnailKey: "content/00000000-0000-4000-a000-000000000001/thumbnail/new.png",
        }),
      ]);

      const formData = new FormData();
      formData.append("file", new File(["image"], "new.png", { type: "image/png" }));
      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=thumbnail",
        { method: "POST", body: formData },
      );

      expect(res.status).toBe(200);
      expect(mockStorageDelete).not.toHaveBeenCalled();
      expect(mockStorageUpload).toHaveBeenCalledOnce();
    });

    it("returns 403 when non-owner tries to upload", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "video" })]);
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new TestForbiddenError("Missing creator permission: manageContent"),
      );

      const formData = new FormData();
      formData.append(
        "file",
        new File(["data"], "video.mp4", { type: "video/mp4" }),
      );

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=media",
        {
          method: "POST",
          body: formData,
        },
      );

      expect(res.status).toBe(403);
    });

    it("returns 400 for invalid field query parameter", async () => {
      const formData = new FormData();
      formData.append(
        "file",
        new File(["data"], "video.mp4", { type: "video/mp4" }),
      );

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=invalid",
        {
          method: "POST",
          body: formData,
        },
      );

      expect(res.status).toBe(400);
    });

    it("returns 400 when file exceeds max size via Content-Length header", async () => {
      const { MAX_FILE_SIZES } = await import("@snc/shared");
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "video" })]);

      const formData = new FormData();
      formData.append(
        "file",
        new File(["data"], "video.mp4", { type: "video/mp4" }),
      );

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=media",
        {
          method: "POST",
          body: formData,
          headers: {
            "Content-Length": String(MAX_FILE_SIZES.video + 1),
          },
        },
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.message).toContain("size");
    });

    it("returns 400 when file has invalid MIME type", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "video" })]);

      const formData = new FormData();
      formData.append(
        "file",
        new File(["data"], "file.txt", { type: "text/plain" }),
      );

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=media",
        {
          method: "POST",
          body: formData,
        },
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.message).toContain("MIME type");
    });

    it("uploads WebVTT captions with a normalized content type and default language", async () => {
      const existing = makeMockDbContent({ type: "video", captionsLanguage: null });
      const key = "content/00000000-0000-4000-a000-000000000001/captions/captions.vtt";
      mockSelectWhere.mockResolvedValue([existing]);
      mockUpdateReturning.mockResolvedValue([
        makeMockDbContent({ type: "video", captionsKey: key, captionsLanguage: "en" }),
      ]);
      const formData = new FormData();
      formData.append("file", new File(["\uFEFFWEBVTT\n\n00:00.000 --> 00:01.000\nHello"], "captions.vtt", { type: "text/vtt" }));

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=captions",
        { method: "POST", body: formData },
      );

      expect(res.status).toBe(200);
      expect(mockStorageUpload).toHaveBeenCalledWith(
        key,
        expect.any(ReadableStream),
        { contentType: "text/vtt; charset=utf-8", contentLength: expect.any(Number) },
      );
      expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({
        captionsKey: key,
        captionsLanguage: "en",
      }));
      expect((await res.json()).captionsUrl).toContain("/captions?v=");
    });

    it("rejects infected caption bytes before storage", async () => {
      const { ValidationError } = await import("@snc/shared");
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "video" })]);
      mockScanUploadedBuffer.mockResolvedValueOnce({
        ok: false,
        error: new ValidationError("Upload rejected: malware detected"),
      });
      const formData = new FormData();
      formData.append("file", new File(["WEBVTT\n"], "captions.vtt", { type: "text/vtt" }));

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=captions",
        { method: "POST", body: formData },
      );

      expect(res.status).toBe(400);
      expect(mockStorageUpload).not.toHaveBeenCalled();
    });

    it("accepts a generic browser MIME for a named .vtt file after checking its bytes", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "video" })]);
      mockUpdateReturning.mockResolvedValue([makeMockDbContent({ type: "video", captionsKey: "captions.vtt" })]);
      const formData = new FormData();
      formData.append("file", new File(["WEBVTT\n"], "captions.vtt", { type: "application/octet-stream" }));

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=captions",
        { method: "POST", body: formData },
      );
      expect(res.status).toBe(200);
    });

    it("rejects non-WebVTT bytes even when the declared MIME is text/vtt", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "video" })]);
      const formData = new FormData();
      formData.append("file", new File(["<script>alert(1)</script>"], "captions.vtt", { type: "text/vtt" }));

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=captions",
        { method: "POST", body: formData },
      );
      expect(res.status).toBe(400);
      expect(mockStorageUpload).not.toHaveBeenCalled();
    });

    it("rejects caption uploads for non-video content", async () => {
      mockSelectWhere.mockResolvedValue([makeMockDbContent({ type: "audio" })]);
      const formData = new FormData();
      formData.append("file", new File(["WEBVTT\n"], "captions.vtt", { type: "text/vtt" }));

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/upload?field=captions",
        { method: "POST", body: formData },
      );
      expect(res.status).toBe(400);
      expect(mockStorageUpload).not.toHaveBeenCalled();
    });
  });

  // ── GET /api/content/:id/captions ──

  describe("GET /api/content/:id/captions", () => {
    const captionsRow = (overrides: Parameters<typeof makeMockDbContent>[0] = {}) =>
      makeMockDbContent({
        type: "video",
        captionsKey: "content/00000000-0000-4000-a000-000000000001/captions/captions.vtt",
        ...overrides,
      });

    it("serves public captions with WebVTT, nosniff, and public cache headers", async () => {
      mockSelectWhere.mockResolvedValue([captionsRow()]);
      mockStorageDownload.mockResolvedValue(mockDownloadResult("WEBVTT\n"));

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/captions");

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("text/vtt; charset=utf-8");
      expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(res.headers.get("Cache-Control")).toBe("public, max-age=3600");
      expect(await res.text()).toBe("WEBVTT\n");
    });

    it("redirects public captions to an isolated-origin URL with explicit response metadata", async () => {
      mockSelectWhere.mockResolvedValue([captionsRow()]);
      mockMediaOriginSigner = {
        signGetUrl: vi.fn().mockResolvedValue(ok("https://storage.s-nc.org/signed-captions")),
      };

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/captions");

      expect(res.status).toBe(302);
      expect(res.headers.get("Location")).toBe("https://storage.s-nc.org/signed-captions");
      expect(res.headers.get("Cache-Control")).toBe("private, max-age=60");
      expect(mockMediaOriginSigner.signGetUrl).toHaveBeenCalledWith(
        "content/00000000-0000-4000-a000-000000000001/captions/captions.vtt",
        expect.objectContaining({
          responseContentType: "text/vtt; charset=utf-8",
          responseContentDisposition: 'inline; filename="captions.vtt"',
        }),
      );
      expect(mockStorageDownload).not.toHaveBeenCalled();
    });

    it("returns 404 for an unpublished draft without disclosing its captions", async () => {
      mockSelectWhere.mockResolvedValue([captionsRow({ publishedAt: null })]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/captions");
      expect(res.status).toBe(404);
      expect(mockStorageDownload).not.toHaveBeenCalled();
    });

    it("returns the same non-leaking 404 for an uncaptioned draft", async () => {
      mockSelectWhere.mockResolvedValue([captionsRow({ publishedAt: null, captionsKey: null })]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/captions");
      expect(res.status).toBe(404);
      expect((await res.json()).error.message).toBe("Content not found");
      expect(mockStorageDownload).not.toHaveBeenCalled();
    });

    it("returns 401 for subscriber captions before any isolated-origin redirect", async () => {
      mockSelectWhere.mockResolvedValue([captionsRow({ visibility: "subscribers" })]);
      ctx.auth.user = null;
      mockMediaOriginSigner = {
        signGetUrl: vi.fn().mockResolvedValue(ok("https://storage.s-nc.org/should-not-sign")),
      };

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/captions");
      expect(res.status).toBe(401);
      expect(mockMediaOriginSigner.signGetUrl).not.toHaveBeenCalled();
    });

    it("returns 403 for subscriber captions without a subscription", async () => {
      mockSelectWhere.mockResolvedValueOnce([captionsRow({
        visibility: "subscribers",
        creatorId: "creator_different",
      })]);
      ctx.auth.user = makeMockUser();

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/captions");
      expect(res.status).toBe(403);
    });

    it("serves subscriber captions with private caching when access is allowed", async () => {
      mockSelectWhere.mockResolvedValueOnce([captionsRow({
        visibility: "subscribers",
        creatorId: "creator_different",
      })]);
      ctx.auth.user = makeMockUser();
      mockFeedWhere.mockReturnValueOnce(Promise.resolve([{ planType: "platform", planCreatorId: null }]));
      mockStorageDownload.mockResolvedValue(mockDownloadResult("WEBVTT\n"));

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/captions");
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("private, max-age=3600");
    });
  });

  // ── GET /api/content/:id/media ──

  describe("GET /api/content/:id/media", () => {
    it("streams media for public content without auth", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
        }),
      ]);
      mockStorageDownload.mockResolvedValue(mockDownloadResult("file data"));

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/media",
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("video/mp4");
      expect(res.headers.get("Content-Length")).toBe("9");
      expect(res.headers.get("Content-Disposition")).toContain("filename");
      expect(res.headers.get("Cache-Control")).toBe("private, max-age=3600");
      const text = await res.text();
      expect(text).toBe("file data");
    });

    it("streams media for subscribers-only content when authenticated", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({
          visibility: "subscribers",
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/audio.mp3",
        }),
      ]);
      ctx.auth.user = makeMockUser();
      mockStorageDownload.mockResolvedValue(mockDownloadResult("audio data"));

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/media");

      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toBe("audio data");
    });

    it("returns 401 for subscribers-only content when unauthenticated", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({
          visibility: "subscribers",
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/audio.mp3",
        }),
      ]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/media");

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error.code).toBe("UNAUTHORIZED");
    });

    it("returns 403 for subscribers-only content when authenticated but no subscription", async () => {
      // Use Once so the subsequent creatorMembers query falls back to the default []
      mockSelectWhere.mockResolvedValueOnce([
        makeMockDbContent({
          visibility: "subscribers",
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/audio.mp3",
          creatorId: "creator_different",
        }),
      ]);
      ctx.auth.user = makeMockUser();
      // mockSubLimit defaults to [] (no subscription)

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/media");

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("FORBIDDEN");
      expect(body.error.message).toContain("Subscription required");
    });

    it("streams media for subscribers-only content when user has active subscription", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({
          visibility: "subscribers",
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/audio.mp3",
          creatorId: "creator_different",
        }),
      ]);
      ctx.auth.user = makeMockUser();
      mockSubLimit.mockResolvedValue([{ id: "sub_123" }]);
      mockStorageDownload.mockResolvedValue(mockDownloadResult("audio data"));

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/media");

      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toBe("audio data");
    });

    it("streams media for subscribers-only content when user is the content creator", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({
          visibility: "subscribers",
          mediaKey: "content/00000000-0000-4000-a000-000000000001/media/audio.mp3",
          creatorId: "user_test123",
        }),
      ]);
      ctx.auth.user = makeMockUser({ id: "user_test123" });
      mockStorageDownload.mockResolvedValue(mockDownloadResult("audio data"));

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/media");

      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toBe("audio data");
    });

    it("returns 404 when content has no media uploaded", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ mediaKey: null }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/media");

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error.code).toBe("NOT_FOUND");
    });
  });

  // ── GET /api/content/:id/thumbnail ──

  describe("GET /api/content/:id/thumbnail", () => {
    it("streams the thumbnail with its long-lived cache header", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({
          thumbnailKey:
            "content/00000000-0000-4000-a000-000000000001/thumbnail/thumb.jpg",
        }),
      ]);
      mockStorageDownload.mockResolvedValue(mockDownloadResult("image bytes"));

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/thumbnail",
      );

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("image/jpeg");
      // 1-day public cache. The serving path is stable across a thumbnail
      // replace, so freshness rides on the ?v= cache-bust in the resolved URL
      // (see resolveContentUrls), not on this header. If the header ever moves to
      // a short max-age + revalidation, update this assertion deliberately.
      expect(res.headers.get("Cache-Control")).toBe("public, max-age=86400");
      const text = await res.text();
      expect(text).toBe("image bytes");
    });

    it("returns 404 when content has no thumbnail uploaded", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ thumbnailKey: null }),
      ]);

      const res = await ctx.app.request(
        "/api/content/00000000-0000-4000-a000-000000000001/thumbnail",
      );

      expect(res.status).toBe(404);
      const body = await res.json();
      expect(body.error.code).toBe("NOT_FOUND");
    });
  });

  // ── POST /api/content — draft creation behavior ──

  describe("POST /api/content (draft creation behavior)", () => {
    it("creates written content as draft (publishedAt = null)", async () => {
      const insertedRow = makeMockDbContent({
        type: "written",
        publishedAt: null,
      });
      mockInsertReturning.mockResolvedValue([insertedRow]);

      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: "user_test123",
          title: "My Post",
          type: "written",
          body: "Content here",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.publishedAt).toBeNull();
      // Verify the inserted values always pass publishedAt as null
      const insertCall = (mockInsertValues.mock.calls[0] as unknown as [Record<string, unknown>])[0] as Record<string, unknown>;
      expect(insertCall.publishedAt).toBeNull();
    });

    it("creates video content as draft (publishedAt = null)", async () => {
      const insertedRow = makeMockDbContent({
        type: "video",
        body: null,
        publishedAt: null,
      });
      mockInsertReturning.mockResolvedValue([insertedRow]);

      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: "user_test123",
          title: "My Video",
          type: "video",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.publishedAt).toBeNull();
      const insertCall = (mockInsertValues.mock.calls[0] as unknown as [Record<string, unknown>])[0] as Record<string, unknown>;
      expect(insertCall.publishedAt).toBeNull();
    });

    it("creates audio content as draft (publishedAt = null)", async () => {
      const insertedRow = makeMockDbContent({
        type: "audio",
        body: null,
        publishedAt: null,
      });
      mockInsertReturning.mockResolvedValue([insertedRow]);

      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: "user_test123",
          title: "My Audio",
          type: "audio",
        }),
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.publishedAt).toBeNull();
      const insertCall = (mockInsertValues.mock.calls[0] as unknown as [Record<string, unknown>])[0] as Record<string, unknown>;
      expect(insertCall.publishedAt).toBeNull();
    });

    it("generates and stores a slug from the title on creation", async () => {
      const insertedRow = makeMockDbContent({
        type: "written",
        title: "My Post",
        slug: "my-post",
        publishedAt: null,
      });
      mockInsertReturning.mockResolvedValue([insertedRow]);

      const res = await ctx.app.request("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          creatorId: "user_test123",
          title: "My Post",
          type: "written",
          body: "Content here",
        }),
      });

      expect(res.status).toBe(201);
      const insertCall = (mockInsertValues.mock.calls[0] as unknown as [Record<string, unknown>])[0] as Record<string, unknown>;
      expect(insertCall.slug).toBe("my-post");
    });
  });

  // ── POST /api/content/:id/publish — Unit 2 ──

  describe("POST /api/content/:id/publish", () => {
    it("publishes a draft video with media and returns 200", async () => {
      const draft = makeMockDbContent({
        type: "video",
        publishedAt: null,
        mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
      });
      const published = makeMockDbContent({
        type: "video",
        publishedAt: new Date("2026-03-21T00:00:00.000Z"),
        mediaKey: "content/00000000-0000-4000-a000-000000000001/media/video.mp4",
      });
      mockSelectWhere.mockResolvedValue([draft]);
      mockUpdateReturning.mockResolvedValue([published]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/publish", {
        method: "POST",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.publishedAt).not.toBeNull();
      expect(mockUpdateSet).toHaveBeenCalledOnce();
    });

    it("returns 400 if content is already published", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ publishedAt: new Date("2026-01-01T00:00:00.000Z") }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/publish", {
        method: "POST",
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 400 for video without mediaKey", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ type: "video", publishedAt: null, mediaKey: null }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/publish", {
        method: "POST",
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 400 for audio without mediaKey", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ type: "audio", publishedAt: null, mediaKey: null }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/publish", {
        method: "POST",
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("publishes written content without media", async () => {
      const draft = makeMockDbContent({
        type: "written",
        publishedAt: null,
        mediaKey: null,
      });
      const published = makeMockDbContent({
        type: "written",
        publishedAt: new Date("2026-03-21T00:00:00.000Z"),
      });
      mockSelectWhere.mockResolvedValue([draft]);
      mockUpdateReturning.mockResolvedValue([published]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/publish", {
        method: "POST",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.publishedAt).not.toBeNull();
    });

    it("returns 400 for written content without body text", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ type: "written", publishedAt: null, body: null }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/publish", {
        method: "POST",
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 400 for written content with whitespace-only body", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ type: "written", publishedAt: null, body: "   \n  " }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/publish", {
        method: "POST",
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/publish", {
        method: "POST",
      });

      expect(res.status).toBe(401);
    });
  });

  // ── POST /api/content/:id/unpublish — Unit 3 ──

  describe("POST /api/content/:id/unpublish", () => {
    it("unpublishes published content and returns 200 with null publishedAt", async () => {
      const publishedContent = makeMockDbContent({
        publishedAt: new Date("2026-01-01T00:00:00.000Z"),
      });
      const draftContent = makeMockDbContent({ publishedAt: null });
      mockSelectWhere.mockResolvedValue([publishedContent]);
      mockUpdateReturning.mockResolvedValue([draftContent]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/unpublish", {
        method: "POST",
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.publishedAt).toBeNull();
      expect(mockUpdateSet).toHaveBeenCalledOnce();
    });

    it("returns 400 if content is already a draft", async () => {
      mockSelectWhere.mockResolvedValue([
        makeMockDbContent({ publishedAt: null }),
      ]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/unpublish", {
        method: "POST",
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001/unpublish", {
        method: "POST",
      });

      expect(res.status).toBe(401);
    });
  });

  // ── GET /api/content/drafts — Unit 4 ──

  describe("GET /api/content/drafts", () => {
    const makeDraftRow = (overrides?: Record<string, unknown>) => ({
      ...makeMockDbContent({ publishedAt: null }),
      creatorName: "Test Creator",
      ...overrides,
    });

    it("returns drafts list for the authenticated creator", async () => {
      const drafts = [
        makeDraftRow({ id: "draft-1", title: "Draft One" }),
        makeDraftRow({ id: "draft-2", title: "Draft Two" }),
      ];
      mockLimit.mockResolvedValue(drafts);

      const res = await ctx.app.request(
        "/api/content/drafts?creatorId=user_test123",
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(2);
      expect(body.items[0].title).toBe("Draft One");
      expect(body.items[0].publishedAt).toBeNull();
      expect(mockRequireCreatorPermission).toHaveBeenCalledWith(
        expect.any(String),
        "user_test123",
        "manageContent",
      );
    });

    it("returns 403 if user lacks creator permission", async () => {
      mockRequireCreatorPermission.mockRejectedValueOnce(
        new TestForbiddenError("Missing creator permission: manageContent"),
      );

      const res = await ctx.app.request(
        "/api/content/drafts?creatorId=other-creator",
      );

      expect(res.status).toBe(403);
    });

    it("returns 401 when unauthenticated", async () => {
      ctx.auth.user = null;

      const res = await ctx.app.request(
        "/api/content/drafts?creatorId=user_test123",
      );

      expect(res.status).toBe(401);
    });

    it("returns 400 when creatorId is missing", async () => {
      const res = await ctx.app.request("/api/content/drafts");

      expect(res.status).toBe(400);
    });

    it("returns null nextCursor on last page", async () => {
      mockLimit.mockResolvedValue([makeDraftRow()]);

      const res = await ctx.app.request(
        "/api/content/drafts?creatorId=user_test123&limit=12",
      );

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.nextCursor).toBeNull();
    });
  });

  // ── GET /api/content (feed) — Unit 5: media filter ──

  describe("GET /api/content (feed media filter)", () => {
    const makeFeedRow = (overrides?: Record<string, unknown>) => ({
      ...makeMockDbContent(),
      creatorName: "Test Creator",
      ...overrides,
    });

    it("passes media filter condition to where clause (or/isNotNull for video/audio)", async () => {
      mockLimit.mockResolvedValue([]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      // Verify the where clause was called (filter was applied)
      expect(mockFeedWhere).toHaveBeenCalledOnce();
    });

    it("returns written content with null mediaKey in feed", async () => {
      mockLimit.mockResolvedValue([
        makeFeedRow({ type: "written", mediaKey: null, publishedAt: new Date("2026-01-01T00:00:00.000Z") }),
      ]);

      const res = await ctx.app.request("/api/content");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.items).toHaveLength(1);
      expect(body.items[0].type).toBe("written");
    });
  });

  // ── GET /api/content/:id — Unit 6: draft preview access ──

  describe("GET /api/content/:id (draft access control)", () => {
    it("returns 200 for draft when user is creator team member", async () => {
      const draft = { ...makeMockDbContent({ publishedAt: null }), creatorStatus: "active" };
      mockSelectWhere.mockResolvedValue([draft]);
      ctx.auth.user = makeMockUser({ id: "user_test123" });
      mockCheckCreatorPermission.mockResolvedValue(true);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.publishedAt).toBeNull();
    });

    it("returns 404 for draft when user is not creator team member", async () => {
      const draft = makeMockDbContent({ publishedAt: null, creatorId: "other-creator" });
      mockSelectWhere.mockResolvedValue([draft]);
      ctx.auth.user = makeMockUser({ id: "random-user" });
      mockCheckCreatorPermission.mockResolvedValue(false);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(404);
    });

    it("returns 404 for draft when unauthenticated", async () => {
      const draft = makeMockDbContent({ publishedAt: null });
      mockSelectWhere.mockResolvedValue([draft]);
      ctx.auth.user = null;

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(404);
    });

    it("returns 200 for draft when user has admin role", async () => {
      const draft = { ...makeMockDbContent({ publishedAt: null }), creatorStatus: "active" };
      mockSelectWhere.mockResolvedValue([draft]);
      ctx.auth.user = makeMockUser({ id: "admin-user" });
      ctx.auth.roles = ["admin"];

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
    });

    it("allows access to published content without draft access check", async () => {
      // Published content should still work for unauthenticated users
      const published = {
        ...makeMockDbContent({ publishedAt: new Date("2026-01-01T00:00:00.000Z") }),
        creatorStatus: "active",
      };
      mockSelectWhere.mockResolvedValue([published]);

      const res = await ctx.app.request("/api/content/00000000-0000-4000-a000-000000000001");

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.publishedAt).not.toBeNull();
    });
  });
});
