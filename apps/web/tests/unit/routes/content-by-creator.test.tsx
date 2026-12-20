import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeMockFeedItem } from "../../helpers/content-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";
import { ApiServerError } from "../../../src/lib/errors.js";

const { mockFetchApiServer } = vi.hoisted(() => ({
  mockFetchApiServer: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => createRouterMock());
vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
}));

const { route: RouteObject } = extractRoute(
  () => import("../../../src/routes/content/$creatorSlug/$contentSlug.js"),
);

type LoaderContext = { params: { creatorSlug: string; contentSlug: string } };

// The route module loads in the helper's `beforeAll`, so read options inside each test.
const load = (ctx: LoaderContext): Promise<unknown> =>
  (RouteObject.loader as (ctx: LoaderContext) => Promise<unknown>)(ctx);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("content/$creatorSlug/$contentSlug loader", () => {
  it("converts a 404 ApiServerError into notFound()", async () => {
    mockFetchApiServer.mockRejectedValueOnce(new ApiServerError("Content not found", 404));

    await expect(
      load({ params: { creatorSlug: "maya-chen", contentSlug: "no-such-post" } }),
    ).rejects.toMatchObject({ isNotFound: true });
    expect(mockFetchApiServer).toHaveBeenCalledWith({
      data: "/api/content/by-creator/maya-chen/no-such-post",
    });
  });

  it("renders an unpublished item as not found instead of leaking the draft", async () => {
    mockFetchApiServer.mockResolvedValueOnce(
      makeMockFeedItem({ id: "c1", publishedAt: null }),
    );

    await expect(
      load({ params: { creatorSlug: "maya-chen", contentSlug: "draft" } }),
    ).rejects.toMatchObject({ isNotFound: true });
  });

  it("rethrows non-404 errors unchanged", async () => {
    const boom = new ApiServerError("Upstream failure", 502);
    mockFetchApiServer.mockRejectedValueOnce(boom);

    await expect(
      load({ params: { creatorSlug: "maya-chen", contentSlug: "midnight-frequencies" } }),
    ).rejects.toBe(boom);
  });
});
