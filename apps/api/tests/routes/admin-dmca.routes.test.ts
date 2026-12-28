import { describe, expect, it, vi } from "vitest";

import type { DmcaNotice, DmcaStrike } from "@snc/shared";

import { setupRouteTest } from "../helpers/route-test-factory.js";

const mocks = {
  listDmcaNotices: vi.fn(),
  createDmcaNotice: vi.fn(),
  getDmcaNotice: vi.fn(),
  recordDmcaNotifications: vi.fn(),
  executeDmcaTakedown: vi.fn(),
  rejectDmcaNotice: vi.fn(),
  recordDmcaCounterNotice: vi.fn(),
  recordDmcaLitigationHold: vi.fn(),
  restoreDmcaNotice: vi.fn(),
  closeDmcaNotice: vi.fn(),
  listDmcaStrikes: vi.fn(),
  retractDmcaStrike: vi.fn(),
};

const NOTICE: DmcaNotice = {
  id: "0b0f6a1e-7c3d-4e2f-9a8b-1c2d3e4f5a6b",
  status: "received",
  contentId: null,
  targetCreatorId: null,
  targetUserId: null,
  targetSubjectHash: null,
  targetSubjectHashVersion: null,
  reportedUrl: "https://s-nc.test/content/example",
  workDescription: "Protected work",
  claimantName: "Claimant",
  claimantEmail: "claimant@example.test",
  claimantReference: null,
  receivedAt: "2026-01-01T00:00:00.000Z",
  previousPublishedAt: null,
  alreadyRemovedByCreator: false,
  takedownExecutedAt: null,
  subjectNotifiedAt: null,
  counterNoticeReceivedAt: null,
  counterNoticeReference: null,
  claimantForwardedAt: null,
  putBackEarliestAt: null,
  putBackLatestAt: null,
  litigationHoldAt: null,
  litigationReference: null,
  restoredAt: null,
  restoreBasis: null,
  resolutionNotes: null,
  handledByUserId: "user_test123",
  overduePutBack: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};
const STRIKE: DmcaStrike = {
  id: "2b8c72ee-b929-4f75-bb34-c4ab8d54052f",
  noticeId: NOTICE.id,
  creatorId: null,
  userId: null,
  subjectHash: null,
  subjectHashVersion: null,
  status: "active",
  issuedAt: "2026-01-01T00:00:00.000Z",
  issuedByUserId: "user_test123",
  retractedAt: null,
  retractedByUserId: null,
  retractionReason: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const ctx = setupRouteTest({
  mocks: () => {
    vi.doMock("../../src/services/dmca.js", () => mocks);
    vi.doMock("../../src/logging/logger.js", () => ({
      rootLogger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
    }));
  },
  mountRoute: async (app) => {
    const { adminDmcaRoutes } = await import("../../src/routes/admin-dmca.routes.js");
    app.route("/api/admin/dmca", adminDmcaRoutes);
  },
  beforeEach: () => {
    mocks.listDmcaNotices.mockResolvedValue({ ok: true, value: { items: [NOTICE], nextCursor: null } });
    mocks.createDmcaNotice.mockResolvedValue({ ok: true, value: { notice: NOTICE } });
    mocks.getDmcaNotice.mockResolvedValue({ ok: true, value: { notice: NOTICE } });
    mocks.recordDmcaNotifications.mockResolvedValue({ ok: true, value: { notice: NOTICE } });
    mocks.executeDmcaTakedown.mockResolvedValue({ ok: true, value: {
      notice: NOTICE,
      strike: STRIKE,
      activeStrikeCount: 1,
      repeatInfringerThresholdReached: false,
      userRepeatInfringerThresholdReached: false,
      creatorDeactivated: false,
      alreadyRemovedByCreator: false,
      sharedAssetContentIds: [],
    } });
    for (const mock of [
      mocks.rejectDmcaNotice,
      mocks.recordDmcaCounterNotice,
      mocks.recordDmcaLitigationHold,
      mocks.closeDmcaNotice,
    ]) mock.mockResolvedValue({ ok: true, value: { notice: NOTICE } });
    mocks.restoreDmcaNotice.mockResolvedValue({ ok: true, value: {
      notice: NOTICE,
      strikeRetracted: true,
      contentRestored: false,
      contentRestoreReason: "no_content_linked",
      claimantForwardUnrecorded: false,
    } });
    mocks.listDmcaStrikes.mockResolvedValue({ ok: true, value: { items: [STRIKE], nextCursor: null, activeRollingCount: null } });
    mocks.retractDmcaStrike.mockResolvedValue({ ok: true, value: { strike: STRIKE } });
  },
});

const BASE = "/api/admin/dmca";
const json = (body: unknown = {}): RequestInit => ({
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const requests: readonly [string, () => Response | Promise<Response>][] = [
  ["GET notices", () => ctx.app.request(`${BASE}/notices`)],
  ["POST notices", () => ctx.app.request(`${BASE}/notices`, { method: "POST", ...json({
    reportedUrl: "https://s-nc.test/content/example",
    workDescription: "Protected work",
    claimantName: "Claimant",
    claimantEmail: "claimant@example.test",
  }) })],
  ["GET notice", () => ctx.app.request(`${BASE}/notices/${NOTICE.id}`)],
  ["PATCH notifications", () => ctx.app.request(`${BASE}/notices/${NOTICE.id}/notifications`, { method: "PATCH", ...json({ subjectNotifiedAt: "2026-01-02T00:00:00Z" }) })],
  ["POST takedown", () => ctx.app.request(`${BASE}/notices/${NOTICE.id}/takedown`, { method: "POST", ...json() })],
  ["POST reject", () => ctx.app.request(`${BASE}/notices/${NOTICE.id}/reject`, { method: "POST", ...json({ resolutionNotes: "Incomplete notice" }) })],
  ["POST counter-notice", () => ctx.app.request(`${BASE}/notices/${NOTICE.id}/counter-notice`, { method: "POST", ...json() })],
  ["POST litigation-hold", () => ctx.app.request(`${BASE}/notices/${NOTICE.id}/litigation-hold`, { method: "POST", ...json({ litigationReference: "Case 1:26-cv-00001" }) })],
  ["POST restore", () => ctx.app.request(`${BASE}/notices/${NOTICE.id}/restore`, { method: "POST", ...json({ restoreBasis: "claimant_withdrawn" }) })],
  ["POST close", () => ctx.app.request(`${BASE}/notices/${NOTICE.id}/close`, { method: "POST", ...json() })],
  ["GET strikes", () => ctx.app.request(`${BASE}/strikes`)],
  ["POST retract", () => ctx.app.request(`${BASE}/strikes/${STRIKE.id}/retract`, { method: "POST", ...json({ reason: "Claim resolved" }) })],
];

describe("admin DMCA authorization", () => {
  it.each(requests)("%s returns 401 without a session and 403 without admin", async (_name, request) => {
    ctx.auth.user = null;
    ctx.auth.session = null;
    expect((await request()).status).toBe(401);

    ctx.auth.user = (await import("../helpers/auth-fixtures.js")).makeMockUser();
    ctx.auth.session = (await import("../helpers/auth-fixtures.js")).makeMockSession();
    ctx.auth.roles = ["stakeholder"];
    expect((await request()).status).toBe(403);
    for (const mock of Object.values(mocks)) expect(mock).not.toHaveBeenCalled();
  });
});

describe("admin DMCA routes", () => {
  it.each(requests)("%s delegates successfully and disables caching", async (_name, request) => {
    ctx.auth.roles = ["admin"];

    const response = await request();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("passes validated list filters to the service", async () => {
    ctx.auth.roles = ["admin"];

    const response = await ctx.app.request(`${BASE}/notices?status=received&overduePutBack=true&sort=put_back_due&limit=10`);

    expect(response.status).toBe(200);
    expect(mocks.listDmcaNotices).toHaveBeenCalledWith({
      status: "received",
      overduePutBack: true,
      sort: "put_back_due",
      limit: 10,
    });
  });
});
