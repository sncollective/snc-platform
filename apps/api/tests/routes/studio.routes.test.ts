import { beforeEach, describe, expect, it, vi } from "vitest";

import type { StudioInquiryRecord } from "@snc/shared";

import { setupRouteTest } from "../helpers/route-test-factory.js";
import { makeTestConfig } from "../helpers/test-constants.js";

const mockSubmit = vi.fn();
const mockList = vi.fn();
const mockGet = vi.fn();
const mockUpdate = vi.fn();
const mockDelete = vi.fn();
const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
const mockConfig = makeTestConfig();

const record: StudioInquiryRecord = {
  id: "4b33c184-5965-4e3e-b06c-f7db0ebca848",
  name: "Jane Smith",
  bandOrProjectName: null,
  email: "jane@example.com",
  phone: null,
  preferredContactMethod: "email",
  musicLinks: null,
  background: null,
  services: ["recording"],
  projectType: null,
  projectDetails: null,
  availability: null,
  budgetRange: null,
  demoInterest: null,
  referralSource: null,
  newsletterOptIn: false,
  newsletterConsentTextVersion: null,
  newsletterPolicyVersion: null,
  status: "new",
  internalNotes: "",
  notifiedAt: null,
  updatedBy: null,
  createdAt: "2026-12-17T00:00:00.000Z",
  updatedAt: "2026-12-17T00:00:00.000Z",
};

const ctx = setupRouteTest({
  defaultAuth: { roles: ["stakeholder"] },
  mocks: () => {
    vi.doMock("../../src/config.js", () => ({
      config: mockConfig,
      parseOrigins: (raw: string) => raw.split(",").map((origin) => origin.trim()).filter(Boolean),
    }));
    vi.doMock("../../src/services/studio-inquiries.js", () => ({
      submitStudioInquiry: mockSubmit,
      listStudioInquiries: mockList,
      getStudioInquiryById: mockGet,
      updateStudioInquiry: mockUpdate,
      deleteStudioInquiry: mockDelete,
    }));
    vi.doMock("../../src/logging/logger.js", () => ({ rootLogger: mockLogger }));
  },
  mountRoute: async (app) => {
    const { studioRoutes } = await import("../../src/routes/studio.routes.js");
    app.route("/api/studio", studioRoutes);
  },
  beforeEach: () => {
    for (const mock of [mockSubmit, mockList, mockGet, mockUpdate, mockDelete, mockLogger.info]) mock.mockReset();
    mockConfig.STUDIO_FREE_DEMO_ENABLED = true;
    mockSubmit.mockResolvedValue({ ok: true, value: { persisted: true, inquiry: record } });
    mockList.mockResolvedValue({ ok: true, value: { items: [record], nextCursor: null } });
    mockGet.mockResolvedValue({ ok: true, value: record });
    mockUpdate.mockResolvedValue({ ok: true, value: { ...record, status: "contacted" } });
    mockDelete.mockResolvedValue({ ok: true, value: { deleted: true } });
  },
});

const validInquiry = { name: "Jane Smith", email: "jane@example.com", services: ["recording"] };
const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

describe("public studio intake routes", () => {
  it("returns the public free-demo configuration", async () => {
    const res = await ctx.app.request("/api/studio/config");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ freeDemoEnabled: true });
    mockConfig.STUDIO_FREE_DEMO_ENABLED = false;
    const disabled = await ctx.app.request("/api/studio/config");
    expect(await disabled.json()).toEqual({ freeDemoEnabled: false });
  });

  it("accepts a valid inquiry and returns the same success shape for honeypot drops", async () => {
    const res = await ctx.app.request("/api/studio/inquiries", jsonRequest("POST", validInquiry));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ success: true });
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ preferredContactMethod: "email", newsletterOptIn: false }),
      expect.anything(),
    );

    mockSubmit.mockResolvedValueOnce({ ok: true, value: { persisted: false } });
    const honeypot = await ctx.app.request("/api/studio/inquiries", jsonRequest("POST", {
      ...validInquiry,
      contactRef: "automated",
    }));
    expect(honeypot.status).toBe(201);
    expect(await honeypot.json()).toEqual({ success: true });
  });

  it("rejects invalid input before reaching the service", async () => {
    const res = await ctx.app.request("/api/studio/inquiries", jsonRequest("POST", {
      ...validInquiry,
      services: [],
    }));
    expect(res.status).toBe(400);
    expect(mockSubmit).not.toHaveBeenCalled();
  });
});

describe("admin studio inquiry deletion", () => {
  it("deletes an inquiry and audits the admin actor without contact details", async () => {
    ctx.auth.roles = ["admin"];

    const res = await ctx.app.request(`/api/studio/inquiries/${record.id}`, {
      method: "DELETE",
      headers: { "X-Forwarded-For": "203.0.113.10" },
    });

    expect(res.status).toBe(204);
    expect(mockDelete).toHaveBeenCalledWith(record.id);
    expect(mockLogger.info).toHaveBeenCalledWith({
      event: "studio_inquiry_deleted",
      actorId: "user_test123",
      inquiryId: record.id,
      ip: "203.0.113.10",
    }, "Admin deleted studio inquiry");
    expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(record.email);
  });

  it("returns 404 for an unknown inquiry", async () => {
    const { NotFoundError } = await import("@snc/shared");
    ctx.auth.roles = ["admin"];
    mockDelete.mockResolvedValueOnce({ ok: false, error: new NotFoundError("Studio inquiry not found") });

    const res = await ctx.app.request(`/api/studio/inquiries/${record.id}`, { method: "DELETE" });

    expect(res.status).toBe(404);
  });

  it.each([null, [] as string[], ["stakeholder"]])("refuses a caller without the admin role", async (roles) => {
    ctx.auth.user = roles === null
      ? null
      : (await import("../helpers/auth-fixtures.js")).makeMockUser();
    ctx.auth.roles = roles ?? [];

    const res = await ctx.app.request(`/api/studio/inquiries/${record.id}`, { method: "DELETE" });

    expect(res.status).toBe(roles === null ? 401 : 403);
    expect(mockDelete).not.toHaveBeenCalled();
  });
});

describe("stakeholder studio inquiry routes", () => {
  it("lists inquiries with validated status and pagination parameters", async () => {
    const res = await ctx.app.request("/api/studio/inquiries?status=new&limit=25");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ items: [record], nextCursor: null });
    expect(mockList).toHaveBeenCalledWith({ status: "new", limit: 25 });
  });

  it("reads and updates an inquiry as the authenticated actor", async () => {
    const get = await ctx.app.request(`/api/studio/inquiries/${record.id}`);
    expect(get.status).toBe(200);
    expect(await get.json()).toEqual({ inquiry: record });

    const patch = await ctx.app.request(
      `/api/studio/inquiries/${record.id}`,
      jsonRequest("PATCH", { status: "contacted", internalNotes: "Called" }),
    );
    expect(patch.status).toBe(200);
    expect(mockUpdate).toHaveBeenCalledWith(record.id, { status: "contacted", internalNotes: "Called" }, "user_test123");
  });

  it("returns 404 for an unknown inquiry and 400 for an empty patch", async () => {
    const { NotFoundError } = await import("@snc/shared");
    mockGet.mockResolvedValueOnce({ ok: false, error: new NotFoundError("Studio inquiry not found") });
    const missing = await ctx.app.request(`/api/studio/inquiries/${record.id}`);
    expect(missing.status).toBe(404);

    const emptyPatch = await ctx.app.request(`/api/studio/inquiries/${record.id}`, jsonRequest("PATCH", {}));
    expect(emptyPatch.status).toBe(400);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ["GET", "/api/studio/inquiries"],
    ["GET", `/api/studio/inquiries/${record.id}`],
    ["PATCH", `/api/studio/inquiries/${record.id}`],
  ])("refuses unauthenticated and ordinary users on %s %s", async (method, path) => {
    ctx.auth.user = null;
    const guest = await ctx.app.request(path, method === "PATCH" ? jsonRequest(method, { status: "new" }) : { method });
    expect(guest.status).toBe(401);

    ctx.auth.user = (await import("../helpers/auth-fixtures.js")).makeMockUser();
    ctx.auth.roles = [];
    const forbidden = await ctx.app.request(path, method === "PATCH" ? jsonRequest(method, { status: "new" }) : { method });
    expect(forbidden.status).toBe(403);
  });
});
