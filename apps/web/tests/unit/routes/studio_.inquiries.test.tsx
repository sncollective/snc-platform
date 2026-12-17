import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import type { ListStudioInquiriesResponse, StudioInquiryRecord, StudioInquiryStatus } from "@snc/shared";

import { AccessDeniedError, ApiServerError } from "../../../src/lib/errors.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockFetchApiServer,
  mockFetchAuthStateServer,
  mockNavigate,
  mockRedirect,
  loaderDataRef,
  searchRef,
} = vi.hoisted(() => ({
  mockFetchApiServer: vi.fn(),
  mockFetchAuthStateServer: vi.fn(),
  mockNavigate: vi.fn(),
  mockRedirect: vi.fn((opts: unknown) => ({ __redirect: true, opts })),
  loaderDataRef: {
    current: {
      list: { items: [], nextCursor: null } as ListStudioInquiriesResponse,
      selected: { inquiry: null as StudioInquiryRecord | null, notFound: false },
    },
  },
  searchRef: {
    current: {} as { selected?: string; status?: StudioInquiryStatus },
  },
}));

vi.mock("@tanstack/react-router", () => ({
  ...createRouterMock({ redirect: mockRedirect }),
  useNavigate: () => mockNavigate,
  createFileRoute: () => (options: Record<string, unknown>) => ({
    ...options,
    fullPath: "/studio/inquiries",
    useLoaderData: () => loaderDataRef.current,
    useSearch: () => searchRef.current,
  }),
}));

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
  fetchAuthStateServer: mockFetchAuthStateServer,
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiGet: vi.fn(),
  apiMutate: vi.fn(),
}));

const { route: inquiriesRoute, component: StudioInquiriesPage } = extractRoute(
  () => import("../../../src/routes/studio_.inquiries.js"),
);

// ── Fixtures ──

const makeInquiry = (overrides: Partial<StudioInquiryRecord> = {}): StudioInquiryRecord => ({
  id: "4b33c184-5965-4e3e-b06c-f7db0ebca848",
  name: "Jane Smith",
  bandOrProjectName: "The Example Band",
  email: "jane@example.com",
  phone: null,
  preferredContactMethod: "email",
  musicLinks: null,
  background: null,
  services: ["recording"],
  projectType: "single",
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
  notifiedAt: "2026-12-17T00:01:00.000Z",
  updatedBy: null,
  createdAt: "2026-12-17T00:00:00.000Z",
  updatedAt: "2026-12-17T00:00:00.000Z",
  ...overrides,
});

beforeEach(() => {
  mockFetchApiServer.mockReset();
  mockFetchAuthStateServer.mockReset();
  mockNavigate.mockReset();
  mockRedirect.mockClear();
  loaderDataRef.current = {
    list: { items: [], nextCursor: null },
    selected: { inquiry: null, notFound: false },
  };
  searchRef.current = {};
});

describe("/studio/inquiries route", () => {
  describe("beforeLoad authz gate", () => {
    it("redirects guests to login while preserving deep-link query params", async () => {
      mockFetchAuthStateServer.mockResolvedValue({ user: null, roles: [], isPatron: false });
      const beforeLoad = inquiriesRoute.beforeLoad as (ctx: {
        location: { pathname: string; searchStr: string };
      }) => Promise<void>;

      await expect(
        beforeLoad({
          location: {
            pathname: "/studio/inquiries",
            searchStr: "?selected=4b33c184-5965-4e3e-b06c-f7db0ebca848",
          },
        }),
      ).rejects.toEqual({
        __redirect: true,
        opts: {
          to: "/login",
          search: { returnTo: "/studio/inquiries?selected=4b33c184-5965-4e3e-b06c-f7db0ebca848" },
        },
      });
    });

    it("throws AccessDeniedError for an authenticated user without stakeholder or admin role", async () => {
      mockFetchAuthStateServer.mockResolvedValue({
        user: { id: "u1" },
        roles: [],
        isPatron: false,
      });
      const beforeLoad = inquiriesRoute.beforeLoad as (ctx: {
        location: { pathname: string; searchStr: string };
      }) => Promise<void>;

      await expect(
        beforeLoad({ location: { pathname: "/studio/inquiries", searchStr: "" } }),
      ).rejects.toBeInstanceOf(AccessDeniedError);
    });

    it.each([["stakeholder"], ["admin"]])("allows callers with %s role", async (role) => {
      mockFetchAuthStateServer.mockResolvedValue({
        user: { id: "u1" },
        roles: [role],
        isPatron: false,
      });
      const beforeLoad = inquiriesRoute.beforeLoad as (ctx: {
        location: { pathname: string; searchStr: string };
      }) => Promise<void>;

      await expect(
        beforeLoad({ location: { pathname: "/studio/inquiries", searchStr: "" } }),
      ).resolves.toBeUndefined();
    });
  });

  describe("loader deep-link and status fetching", () => {
    it("fetches filtered list and deep-linked inquiry detail", async () => {
      const target = makeInquiry({ status: "contacted" });
      mockFetchApiServer
        .mockResolvedValueOnce({ items: [target], nextCursor: "next-1" })
        .mockResolvedValueOnce({ inquiry: target });

      const loader = inquiriesRoute.loader as (ctx: {
        deps: { selected?: string; status?: StudioInquiryStatus };
      }) => Promise<{
        list: ListStudioInquiriesResponse;
        selected: { inquiry: StudioInquiryRecord | null; notFound: boolean };
      }>;

      const result = await loader({ deps: { status: "contacted", selected: target.id } });

      expect(mockFetchApiServer).toHaveBeenCalledWith({
        data: "/api/studio/inquiries?limit=25&status=contacted",
      });
      expect(mockFetchApiServer).toHaveBeenCalledWith({
        data: `/api/studio/inquiries/${target.id}`,
      });
      expect(result).toEqual({
        list: { items: [target], nextCursor: "next-1" },
        selected: { inquiry: target, notFound: false },
      });
    });

    it("returns notFound: true when deep-linked inquiry returns 404", async () => {
      const missingId = "11111111-1111-4111-8111-111111111111";
      mockFetchApiServer
        .mockResolvedValueOnce({ items: [makeInquiry()], nextCursor: null })
        .mockRejectedValueOnce(new ApiServerError("Not found", 404));

      const loader = inquiriesRoute.loader as (ctx: {
        deps: { selected?: string; status?: StudioInquiryStatus };
      }) => Promise<{
        list: ListStudioInquiriesResponse;
        selected: { inquiry: StudioInquiryRecord | null; notFound: boolean };
      }>;

      const result = await loader({ deps: { selected: missingId } });

      expect(result.selected).toEqual({ inquiry: null, notFound: true });
      expect(result.list.items).toHaveLength(1);
    });
  });

  describe("page rendering and filter key remount", () => {
    it("updates visible rows when status filter changes with no inquiry selected", () => {
      const newLead = makeInquiry({ name: "Unfiltered Lead", status: "new" });
      const contactedLead = makeInquiry({
        id: "22222222-2222-4222-8222-222222222222",
        name: "Contacted Lead",
        status: "contacted",
      });
      loaderDataRef.current = {
        list: { items: [newLead], nextCursor: null },
        selected: { inquiry: null, notFound: false },
      };
      searchRef.current = {};

      const { rerender } = render(<StudioInquiriesPage />);
      expect(screen.getByRole("button", { name: /Unfiltered Lead/ })).toBeInTheDocument();

      loaderDataRef.current = {
        list: { items: [contactedLead], nextCursor: null },
        selected: { inquiry: null, notFound: false },
      };
      searchRef.current = { status: "contacted" };

      rerender(<StudioInquiriesPage />);
      expect(screen.queryByRole("button", { name: /Unfiltered Lead/ })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Contacted Lead/ })).toBeInTheDocument();
    });

    it("renders the Inquiry not found banner when loader reports selected.notFound", () => {
      loaderDataRef.current = {
        list: { items: [makeInquiry()], nextCursor: null },
        selected: { inquiry: null, notFound: true },
      };
      render(<StudioInquiriesPage />);
      expect(screen.getByRole("alert")).toHaveTextContent("Inquiry not found");
    });

    it("sets noindex head metadata", () => {
      const head = inquiriesRoute.head as () => { meta: Array<Record<string, string>> };
      expect(head().meta).toContainEqual({ name: "robots", content: "noindex, nofollow" });
    });
  });
});
