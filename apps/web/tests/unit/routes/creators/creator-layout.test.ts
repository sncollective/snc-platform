import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiServerError } from "../../../../src/lib/errors.js";
import { createRouterMock } from "../../../helpers/router-mock.js";
import { extractRoute } from "../../../helpers/route-test-utils.js";

const { mockFetchApiServer } = vi.hoisted(() => ({
  mockFetchApiServer: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => createRouterMock());
vi.mock("../../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
}));

const { route: CreatorLayoutRoute } = extractRoute(
  () => import("../../../../src/routes/creators/$creatorId.js"),
);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("creators/$creatorId parent loader", () => {
  it("converts a 404 ApiServerError into TanStack Router notFound()", async () => {
    mockFetchApiServer.mockRejectedValueOnce(new ApiServerError("Creator not found", 404));
    const loader = CreatorLayoutRoute.loader as (ctx: {
      params: { creatorId: string };
    }) => Promise<unknown>;

    await expect(loader({ params: { creatorId: "nonexistent-band" } })).rejects.toMatchObject({
      isNotFound: true,
    });
  });

  it("rethrows non-404 errors unchanged", async () => {
    const boom = new ApiServerError("Upstream failure", 502);
    mockFetchApiServer.mockRejectedValueOnce(boom);
    const loader = CreatorLayoutRoute.loader as (ctx: {
      params: { creatorId: string };
    }) => Promise<unknown>;

    await expect(loader({ params: { creatorId: "animalfuture" } })).rejects.toBe(boom);
  });
});
