import { describe, it, expect, vi, afterEach } from "vitest";
import { Hono } from "hono";

afterEach(() => {
  vi.resetModules();
});

describe("app boot", () => {
  it("assembles without throwing", async () => {
    const { app } = await import("../../src/app.js");

    expect(app).toBeInstanceOf(Hono);
  });

  // Creator sub-apps are merged into one router in registration order, and one of them applies
  // `requireAuth` to everything under /api/creators. A public creator route must therefore be
  // mounted ahead of it; this pins that ordering for the public Bandsintown shows route.
  it("keeps the public creator shows route public beside the auth-gated creator sub-apps", async () => {
    const { app } = await import("../../src/app.js");
    const missingCreator = "00000000-0000-4000-8000-000000000000";

    const shows = await app.request(`/api/creators/${missingCreator}/shows`);
    const manage = await app.request(`/api/creators/${missingCreator}/bandsintown`);

    expect(shows.status).toBe(404);
    expect(await shows.json()).toEqual({ error: { code: "NOT_FOUND", message: "Creator not found" } });
    expect(manage.status).toBe(401);
  });
});
