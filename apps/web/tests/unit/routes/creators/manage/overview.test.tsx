import { describe, expect, it, vi } from "vitest";

import { createRouterMock } from "../../../../helpers/router-mock.js";
import { extractRoute } from "../../../../helpers/route-test-utils.js";

// The route reads its parent's loader data through getRouteApi at module load.
vi.mock("@tanstack/react-router", () =>
  createRouterMock({ getRouteApi: () => ({ useLoaderData: vi.fn() }) }),
);

// ── Route Under Test ──

const { route } = extractRoute(
  () => import("../../../../../src/routes/creators/$creatorId/manage/index.js"),
);

// ── Types ──

type SectionLoader = (ctx: {
  parentMatchPromise: Promise<{ loaderData?: unknown }>;
}) => Promise<{ creatorName: string }>;
type SectionHead = (ctx: { loaderData?: { creatorName: string } }) => {
  meta: Array<Record<string, string>>;
};

// ── Tests ──

describe("creator manage overview page metadata", () => {
  it("names the section and the loaded creator in the title and description", async () => {
    const loader = route.loader as SectionLoader;
    const head = route.head as SectionHead;

    const loaderData = await loader({
      parentMatchPromise: Promise.resolve({
        loaderData: { creator: { displayName: "My Band" } },
      }),
    });
    const { meta } = head({ loaderData });

    expect(meta).toEqual(
      expect.arrayContaining([
        { title: "Overview — My Band — S/NC" },
        { property: "og:title", content: "Overview — My Band — S/NC" },
        {
          name: "description",
          content:
            "Manage My Band on S/NC: quick links to profile settings, team management and the public page.",
        },
        {
          property: "og:description",
          content:
            "Manage My Band on S/NC: quick links to profile settings, team management and the public page.",
        },
      ]),
    );
  });
});
