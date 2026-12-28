import { afterEach, describe, expect, it, vi } from "vitest";

import { createRouterMock } from "../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const { mockRedirect } = vi.hoisted(() => ({ mockRedirect: vi.fn() }));

vi.mock("@tanstack/react-router", () => createRouterMock({ redirect: mockRedirect }));

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: vi.fn(),
  fetchAuthStateServer: vi.fn(),
}));

vi.mock("../../../src/lib/auth-client.js", () => ({
  authClient: { useSession: vi.fn(), signOut: vi.fn() },
}));

// ── Types ──

interface RouteOptions {
  readonly beforeLoad?: (context: unknown) => unknown;
}

type RouteModule = { readonly Route: unknown };

// ── Helpers ──

const REDIRECT_SENTINEL = { __redirect: true };

/** What `redirect()` hands back; throwing it is how a route hands the router a redirect. */
mockRedirect.mockReturnValue(REDIRECT_SENTINEL);

/** Every route under test, by the name the cases refer to it by. */
const ROUTE_MODULES = {
  feed: () => import("../../../src/routes/feed.js"),
  creatorsIndex: () => import("../../../src/routes/creators/index.js"),
  live: () => import("../../../src/routes/live.js"),
  about: () => import("../../../src/routes/about.js"),
  merchIndex: () => import("../../../src/routes/merch/index.js"),
  merchHandle: () => import("../../../src/routes/merch/$handle.js"),
  pricing: () => import("../../../src/routes/pricing.js"),
  studio: () => import("../../../src/routes/studio.js"),
  creatorDetail: () => import("../../../src/routes/creators/$creatorId.js"),
  press: () => import("../../../src/routes/creators/$creatorId/press.js"),
  join: () => import("../../../src/routes/join/$handle.js"),
  emissions: () => import("../../../src/routes/emissions.js"),
  privacy: () => import("../../../src/routes/privacy.js"),
  terms: () => import("../../../src/routes/terms.js"),
  dmca: () => import("../../../src/routes/dmca.js"),
  accessibility: () => import("../../../src/routes/accessibility.js"),
  unsubscribe: () => import("../../../src/routes/unsubscribe.js"),
  studioInquire: () => import("../../../src/routes/studio_.inquire.js"),
  confirm: () => import("../../../src/routes/mailing-list/confirm.js"),
} as const;

type RouteName = keyof typeof ROUTE_MODULES;

/**
 * Import every route under test under one launch mode. The guard reads the mode from the
 * config module bound at import, so each mode is a fresh set of route modules.
 */
const loadRoutesInMode = async (minimal: boolean): Promise<Map<RouteName, RouteOptions>> => {
  vi.resetModules();
  vi.doMock("../../../src/lib/config.js", () => ({
    DEMO_MODE: false,
    features: {},
    isFeatureEnabled: () => true,
    isMinimalLaunchMode: () => minimal,
  }));

  const entries = await Promise.all(
    (Object.keys(ROUTE_MODULES) as RouteName[]).map(async (name) => {
      const module = (await ROUTE_MODULES[name]()) as RouteModule;
      return [name, module.Route as RouteOptions] as const;
    }),
  );
  return new Map(entries);
};

const routeNamed = (routes: Map<RouteName, RouteOptions>, name: RouteName): RouteOptions => {
  const route = routes.get(name);
  if (route === undefined) throw new Error(`route "${name}" was not loaded`);
  return route;
};

/** Routes the minimal launch surface sends home, by name in the record above. */
const HOME_REDIRECT_ROUTES = [
  "feed",
  "creatorsIndex",
  "live",
  "about",
  "merchIndex",
  "merchHandle",
  "pricing",
  "emissions",
] as const;

/** Routes that stay reachable by direct link on the minimal launch surface. */
const DIRECT_LINK_ROUTES = [
  "creatorDetail",
  "press",
  "join",
  "privacy",
  "terms",
  "dmca",
  "accessibility",
  "unsubscribe",
  "studioInquire",
  "confirm",
] as const;

const beforeLoadOf = (route: RouteOptions): ((context: unknown) => unknown) => {
  if (route.beforeLoad === undefined) throw new Error("route has no beforeLoad");
  return route.beforeLoad;
};

// ── Lifecycle ──

afterEach(() => {
  vi.doUnmock("../../../src/lib/config.js");
  vi.resetModules();
  mockRedirect.mockReset();
  mockRedirect.mockReturnValue(REDIRECT_SENTINEL);
});

// ── Tests ──

describe("minimal launch mode route guards", () => {
  describe("in minimal mode", () => {
    it.each(HOME_REDIRECT_ROUTES)("redirects %s home before its loader runs", async (name) => {
      const routes = await loadRoutesInMode(true);

      expect(() => beforeLoadOf(routeNamed(routes, name))({})).toThrow(REDIRECT_SENTINEL);
      expect(mockRedirect).toHaveBeenCalledTimes(1);
      expect(mockRedirect).toHaveBeenCalledWith({ to: "/" });
    });

    it("sends /studio to the live inquiry form instead", async () => {
      const routes = await loadRoutesInMode(true);

      expect(() => beforeLoadOf(routeNamed(routes, "studio"))({})).toThrow(REDIRECT_SENTINEL);
      expect(mockRedirect).toHaveBeenCalledWith({ to: "/studio/inquire" });
    });

    it.each(DIRECT_LINK_ROUTES)("leaves %s without a guard, so its direct link stays active", async (name) => {
      const routes = await loadRoutesInMode(true);

      expect(routeNamed(routes, name).beforeLoad).toBeUndefined();
      expect(mockRedirect).not.toHaveBeenCalled();
    });
  });

  describe("in full mode", () => {
    it.each([...HOME_REDIRECT_ROUTES, "studio"] as const)(
      "lets %s load without redirecting",
      async (name) => {
        const routes = await loadRoutesInMode(false);

        expect(beforeLoadOf(routeNamed(routes, name))({})).toBeUndefined();
        expect(mockRedirect).not.toHaveBeenCalled();
      },
    );
  });
});
