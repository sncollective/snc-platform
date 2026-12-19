import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { CREATOR_MEMBER_ROLES, CREATOR_ROLE_PERMISSIONS } from "@snc/shared";
import type { CreatorMemberRole } from "@snc/shared";

import { extractRouteComponent } from "../../../../helpers/route-test-utils.js";
import { createRouterMock } from "../../../../helpers/router-mock.js";

// jsdom does not implement scrollIntoView — ContextShell's chip-bar effect calls it.
window.HTMLElement.prototype.scrollIntoView = vi.fn();

// ── Hoisted Mocks ──

const { mockUseLoaderData } = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => {
  const base = createRouterMock({
    // ManageLayout renders <Outlet />; ContextShell reads the path via useRouterState.
    outlet: true,
    useRouterState: (opts?: { select?: (s: unknown) => unknown }) => {
      const state = { location: { pathname: "/creators/my-band/manage" } };
      return opts?.select ? opts.select(state) : state;
    },
  });
  base.createFileRoute = () => (routeOptions: Record<string, unknown>) => ({
    ...routeOptions,
    useLoaderData: mockUseLoaderData,
  });
  return base;
});

vi.mock("../../../../../src/components/layout/creator-switcher.js", () => ({
  CreatorSwitcher: () => <div data-testid="creator-switcher" />,
}));

vi.mock("../../../../../src/hooks/use-context-announcer.js", () => ({
  useContextAnnouncer: vi.fn(),
}));

vi.mock("../../../../../src/lib/config.js", () => ({
  // No feature flags gate the manage items under test.
  isFeatureEnabled: () => true,
}));

// ── Component Under Test ──

const ManageLayout = extractRouteComponent(
  () => import("../../../../../src/routes/creators/$creatorId/manage.js"),
);

// ── Helpers ──

const CREATOR = { id: "creator-123", handle: "my-band", displayName: "My Band" };

/** The manage-nav item gated on `manageStreaming`. */
const MANAGE_STREAMING_ITEMS = ["Streaming"] as const;

const renderManage = (memberRole: CreatorMemberRole, isAdmin: boolean): void => {
  mockUseLoaderData.mockReturnValue({
    creator: CREATOR,
    memberRole,
    isAdmin,
    userId: "u1",
  });

  render(<ManageLayout />);
};

/** Links carrying this exact name; zero means the nav item is not rendered at all. */
const linkCount = (label: string): number => screen.queryAllByRole("link", { name: label }).length;

const ORIGINAL_EDITOR_MANAGE_STREAMING = CREATOR_ROLE_PERMISSIONS.editor.manageStreaming;

/** The matrix is a readonly `as const` object; one entry changes for a single test. */
const setEditorManageStreaming = (value: boolean): void => {
  (CREATOR_ROLE_PERMISSIONS.editor as { manageStreaming: boolean }).manageStreaming = value;
};

// ── Lifecycle ──

afterEach(() => {
  vi.restoreAllMocks();
  // A matrix override must not leak into the real-matrix cases.
  setEditorManageStreaming(ORIGINAL_EDITOR_MANAGE_STREAMING);
});

beforeEach(() => {
  vi.clearAllMocks();
});

// ── Tests ──

describe("ManageLayout — Streaming follows the permission matrix", () => {
  describe.each(CREATOR_MEMBER_ROLES)("member role %s", (memberRole: CreatorMemberRole) => {
    it.each([
      ["as a platform admin", true],
      ["as a team member", false],
    ] as const)("gates Streaming on manageStreaming %s", (_case, isAdmin) => {
      const expectedVisible = isAdmin || CREATOR_ROLE_PERMISSIONS[memberRole].manageStreaming;

      renderManage(memberRole, isAdmin);

      for (const label of MANAGE_STREAMING_ITEMS) {
        const count = linkCount(label);
        if (expectedVisible) {
          // Dual-rendered (sidebar + mobile chip bar), so at least one link exists.
          expect(count).toBeGreaterThan(0);
        } else {
          expect(count).toBe(0);
        }
      }
    });
  });

  it("shows Streaming for an editor once the matrix grants editors manageStreaming", () => {
    // The nav reads the matrix rather than applying a separate hard-coded owner gate.
    setEditorManageStreaming(true);

    renderManage("editor", false);

    expect(linkCount("Streaming")).toBeGreaterThan(0);
  });

  it("never exposes Programming in Creator Manage navigation", () => {
    renderManage("owner", false);

    expect(linkCount("Programming")).toBe(0);
  });

  it("still hides items whose permission the role lacks", () => {
    renderManage("viewer", false);

    expect(screen.queryByRole("link", { name: "Library" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Overview" }).length).toBeGreaterThan(0);
  });
});
