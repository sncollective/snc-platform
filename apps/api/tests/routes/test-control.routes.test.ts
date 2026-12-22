import { describe, expect, it, vi } from "vitest";

import { TEST_CONFIG } from "../helpers/test-constants.js";
import { setupRouteTest } from "../helpers/route-test-factory.js";

// ── Service Mocks ──

const mockIssueTokens = vi.fn();
const mockCleanup = vi.fn();
const mockSeedFounder = vi.fn();
const mockCleanupFounder = vi.fn();

const SECRET = TEST_CONFIG.TEST_CONTROL_SECRET;
if (SECRET === undefined) throw new Error("The test config fixture must set a test-control secret");
const E2E_EMAIL = "e2e-mailing-list-run-7@example.com";
/** Shape only: the route passes the service's tokens through untouched. */
const TOKENS = {
  subscriberId: "0b0f6a1e-7c3d-4e2f-9a8b-1c2d3e4f5a6b",
  confirmToken: "confirm-token",
  unsubscribeToken: "unsubscribe-token",
};

// ── Test Context ──

// The test-control surface authenticates with its shared secret header, not a session.
const ctx = setupRouteTest({
  mockAuth: false,
  mockRole: false,
  mocks: () => {
    vi.doMock("../../src/services/mailing-list.js", () => ({
      issueMailingListE2eTokens: mockIssueTokens,
      MAILING_LIST_E2E_EMAIL_PATTERN: /^e2e-mailing-list-[a-z0-9-]+@example\.com$/,
    }));
    vi.doMock("../../src/services/test-control.js", () => ({
      cleanupSoftLaunchE2eState: mockCleanup,
      resetAdminPlayoutPool: vi.fn(),
      seedAdminPlayoutPool: vi.fn(),
      resetMayaCreatorProgramming: vi.fn(),
      seedMayaCreatorProgramming: vi.fn(),
      seedFounderSupporterE2e: mockSeedFounder,
      cleanupFounderSupporterE2e: mockCleanupFounder,
    }));
  },
  mountRoute: async (app) => {
    const { testControlRoutes } = await import("../../src/routes/test-control.routes.js");
    app.route("/api/test-control", testControlRoutes);
  },
  beforeEach: () => {
    mockIssueTokens.mockResolvedValue({ ok: true, value: TOKENS });
  },
});

// ── Request Helpers ──

const post = (body: unknown, headers: Record<string, string> = {}) =>
  ctx.app.request("/api/test-control/mailing-list-tokens", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

// ── Tests ──

describe("POST /api/test-control/mailing-list-tokens", () => {
  it("returns the subscriber id and both signed tokens for a reserved address", async () => {
    const res = await post({ email: E2E_EMAIL }, { "x-test-control-secret": SECRET });

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual(TOKENS);
    expect(mockIssueTokens).toHaveBeenCalledWith(E2E_EMAIL);
  });

  it.each([
    ["no secret header", {}],
    ["a wrong secret", { "x-test-control-secret": "wrong-test-control-secret-minimum-32-chars" }],
  ])("is refused with 403 for %s, before any token is minted", async (_name, headers) => {
    const res = await post({ email: E2E_EMAIL }, headers);

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: "FORBIDDEN" } });
    expect(mockIssueTokens).not.toHaveBeenCalled();
  });

  it.each([
    ["a real person's address", "person@example.com"],
    ["another journey's reserved address", "e2e-join-someone@example.com"],
    ["a reserved local part on another domain", "e2e-mailing-list-a1@example.org"],
    ["an address with upper-case letters", "E2E-mailing-list-a1@example.com"],
    ["an address that is not an email", "not-an-email"],
  ])("answers 400 for %s: only the reserved mailing-list namespace is served", async (_name, email) => {
    const res = await post({ email }, { "x-test-control-secret": SECRET });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    // The refusal never echoes the address back.
    expect(JSON.stringify(body)).not.toContain(email);
    expect(mockIssueTokens).not.toHaveBeenCalled();
  });

  it("answers 404 when no subscriber has the reserved address", async () => {
    const { NotFoundError } = await import("@snc/shared");
    vi.mocked(mockIssueTokens).mockResolvedValueOnce({
      ok: false,
      error: new NotFoundError("No mailing-list subscriber for that address"),
    });

    const res = await post({ email: "e2e-mailing-list-nobody@example.com" }, { "x-test-control-secret": SECRET });

    expect(res.status).toBe(404);
    expect(await res.json()).toStrictEqual({
      error: { code: "NOT_FOUND", message: "No mailing-list subscriber for that address" },
    });
  });
});

describe("POST /api/test-control/founder-supporter", () => {
  const FOUNDER_EMAIL = "e2e-founder-7f3a@example.com";
  const seeded = {
    userId: "0b0f6a1e-7c3d-4e2f-9a8b-1c2d3e4f5a6b",
    stripeCheckoutSessionId: "cs_e2e_abc",
    stripeSubscriptionId: "sub_e2e_abc",
  };
  const postFounder = (body: unknown, headers: Record<string, string> = {}) =>
    ctx.app.request("/api/test-control/founder-supporter", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });

  it("seeds a reserved founder user and returns the ids the real handler recorded", async () => {
    mockSeedFounder.mockResolvedValue({ ok: true, value: seeded });

    const res = await postFounder(
      { email: FOUNDER_EMAIL, cadence: "monthly", amountCents: 1500, preference: { option: "other", otherText: "Jazz" } },
      { "x-test-control-secret": SECRET },
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual(seeded);
    expect(mockSeedFounder).toHaveBeenCalledWith({
      email: FOUNDER_EMAIL,
      cadence: "monthly",
      amountCents: 1500,
      preference: { option: "other", otherText: "Jazz" },
    });
  });

  it("is refused with 403 without the test-control secret, before anything is seeded", async () => {
    const res = await postFounder({ email: FOUNDER_EMAIL, cadence: "one_time", amountCents: 100 });

    expect(res.status).toBe(403);
    expect(mockSeedFounder).not.toHaveBeenCalled();
  });

  it.each([
    ["a real person's address", { email: "person@example.com", cadence: "monthly", amountCents: 100 }],
    ["another journey's reserved address", { email: "e2e-join-a1@example.com", cadence: "monthly", amountCents: 100 }],
    ["an amount below the minimum", { email: FOUNDER_EMAIL, cadence: "monthly", amountCents: 99 }],
    ["an unknown cadence", { email: FOUNDER_EMAIL, cadence: "weekly", amountCents: 100 }],
    ["an other preference without text", { email: FOUNDER_EMAIL, cadence: "one_time", amountCents: 100, preference: { option: "other" } }],
  ])("answers 400 for %s", async (_name, body) => {
    const res = await postFounder(body, { "x-test-control-secret": SECRET });

    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    expect(mockSeedFounder).not.toHaveBeenCalled();
  });

  it("answers 404 when no reserved user has the address yet", async () => {
    const { NotFoundError } = await import("@snc/shared");
    vi.mocked(mockSeedFounder).mockResolvedValueOnce({
      ok: false,
      error: new NotFoundError("Reserved founder e2e user not found; register it first"),
    });

    const res = await postFounder({ email: FOUNDER_EMAIL, cadence: "one_time", amountCents: 100 }, { "x-test-control-secret": SECRET });

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});

describe("DELETE /api/test-control/founder-supporter", () => {
  const FOUNDER_EMAIL = "e2e-founder-7f3a@example.com";
  const remove = (query: string, headers: Record<string, string> = {}) =>
    ctx.app.request(`/api/test-control/founder-supporter${query}`, { method: "DELETE", headers });

  it("cleans up the reserved founder user and billing rows, and reports what was removed", async () => {
    const counts = { contributionsDeleted: 2, supportersDeleted: 1, subscriptionsDeleted: 1, usersDeleted: 1 };
    mockCleanupFounder.mockResolvedValue({ ok: true, value: counts });

    const res = await remove(`?email=${encodeURIComponent(FOUNDER_EMAIL)}`, { "x-test-control-secret": SECRET });

    expect(res.status).toBe(200);
    expect(await res.json()).toStrictEqual(counts);
    expect(mockCleanupFounder).toHaveBeenCalledWith(FOUNDER_EMAIL);
  });

  it("is refused with 403 without the test-control secret", async () => {
    const res = await remove(`?email=${encodeURIComponent(FOUNDER_EMAIL)}`);

    expect(res.status).toBe(403);
    expect(mockCleanupFounder).not.toHaveBeenCalled();
  });

  it.each([
    ["a real person's address", "person@example.com"],
    ["another journey's reserved address", "e2e-studio-a1@example.com"],
  ])("answers 400 for %s", async (_name, email) => {
    const res = await remove(`?email=${encodeURIComponent(email)}`, { "x-test-control-secret": SECRET });

    expect(res.status).toBe(400);
    expect(mockCleanupFounder).not.toHaveBeenCalled();
  });
});
