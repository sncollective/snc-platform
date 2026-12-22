import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  makeMockAdminFounder,
  makeMockAdminFoundersResponse,
} from "../../../helpers/founder-fixtures.js";
import { createRouterMock } from "../../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockApiGet } = vi.hoisted(() => ({ mockApiGet: vi.fn() }));

vi.mock("@tanstack/react-router", () => createRouterMock());

// `throwIfNotOk` is not involved (the hook uses apiGet), but keep the module partial so
// nothing else in fetch-utils is replaced.
vi.mock("../../../../src/lib/fetch-utils.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../src/lib/fetch-utils.js")>();
  return { ...actual, apiGet: mockApiGet };
});

// ── Route under test ──

const AdminFoundersPage = extractRouteComponent(
  () => import("../../../../src/routes/admin/founders.js"),
);
const { route } = extractRoute(() => import("../../../../src/routes/admin/founders.js"));

const ada = makeMockAdminFounder({
  userId: "u1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  preference: { option: "interviews_bts", otherText: null, isListed: true },
  totalContributedCents: 6000,
  contributionCount: 3,
  hasActiveMonthly: true,
});
const grace = makeMockAdminFounder({
  userId: "u2",
  name: "Grace Hopper",
  email: "grace@example.com",
  preference: { option: "retired_option", otherText: null, isListed: false },
  hasActiveMonthly: false,
});
const maya = makeMockAdminFounder({
  userId: "u3",
  name: "Maya Lin",
  email: "maya@example.com",
  preference: null,
  hasActiveMonthly: false,
});
const linus = makeMockAdminFounder({
  userId: "u4",
  name: "Linus T",
  email: "linus@example.com",
  preference: { option: "other", otherText: "More live sessions", isListed: true },
});

const defaultResponse = () =>
  makeMockAdminFoundersResponse({
    totalFounders: 4,
    preferenceCounts: [
      { key: "interviews_bts", label: "Interviews and behind-the-scenes content", count: 1 },
      { key: "unlisted", label: "Unlisted", count: 1 },
      { key: "unset", label: "Unset", count: 1 },
    ],
    otherWriteIns: [{ userId: "u4", name: "Linus T", otherText: "More live sessions", updatedAt: "2026-12-20T10:00:00.000Z" }],
    items: [ada, grace, maya],
    nextCursor: null,
  });

const table = (): HTMLTableElement => screen.getByRole("table", { name: "Founder Supporters" });

const rowFor = (email: string): HTMLElement => within(table()).getByRole("row", { name: new RegExp(email) });

beforeEach(() => {
  mockApiGet.mockReset();
  mockApiGet.mockResolvedValue(defaultResponse());
});

describe("/admin/founders", () => {
  it("declares an admin page title and description", () => {
    const head = route.head as unknown as () => { meta: Record<string, string>[] };
    const meta = head().meta;

    expect(meta.find((m) => m.title !== undefined)?.title).toBe("Founders — Admin — S/NC");
    expect(meta.find((m) => m.name === "description")?.content).toMatch(/Founder Supporters/);
    expect(meta.find((m) => m.name === "robots")?.content).toBe("noindex");
  });

  it("adds Founders to the admin navigation", async () => {
    const { ADMIN_NAV } = await import("../../../../src/config/context-nav.js");

    expect(ADMIN_NAV.items).toContainEqual({ to: "/founders", label: "Founders" });
  });

  it("requests the first page of Founder Supporters", async () => {
    render(<AdminFoundersPage />);

    await waitFor(() => expect(screen.getByRole("table", { name: "Founder Supporters" })).toBeInTheDocument());
    expect(mockApiGet).toHaveBeenCalledWith("/api/admin/founders", { limit: 50 }, expect.any(AbortSignal));
  });

  it("shows the heading, the total and the preference breakdown including unset and unlisted", async () => {
    render(<AdminFoundersPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Founders" })).toBeInTheDocument();
    const summary = await screen.findByRole("heading", { level: 2, name: "4 Founders" });
    const section = summary.closest("section");
    expect(section).not.toBeNull();
    const breakdown = within(section as HTMLElement).getByLabelText("Preference breakdown");
    const interviews = within(breakdown).getByText("Interviews and behind-the-scenes content");
    expect(interviews.parentElement).toHaveTextContent("1");
    expect(within(breakdown).getByText("Unlisted").parentElement).toHaveTextContent("1");
    expect(within(breakdown).getByText("Unset").parentElement).toHaveTextContent("1");
  });

  it("singularises the total for exactly one Founder", async () => {
    mockApiGet.mockResolvedValue(makeMockAdminFoundersResponse({ totalFounders: 1, items: [ada] }));

    render(<AdminFoundersPage />);

    expect(await screen.findByRole("heading", { level: 2, name: "1 Founder" })).toBeInTheDocument();
  });

  it("lists recent Other write-ins", async () => {
    render(<AdminFoundersPage />);

    const writeIns = await screen.findByRole("heading", { level: 3, name: /Other.*write-ins/i });
    const list = writeIns.nextElementSibling;
    expect(list).not.toBeNull();
    expect(within(list as HTMLElement).getByRole("listitem")).toHaveTextContent("Linus T");
    expect(within(list as HTMLElement).getByRole("listitem")).toHaveTextContent(/More live sessions/);
  });

  it("renders each supporter with preference, join date, contribution totals and monthly state", async () => {
    render(<AdminFoundersPage />);

    await screen.findByRole("table", { name: "Founder Supporters" });

    const adaRow = rowFor("ada@example.com");
    expect(adaRow).toHaveTextContent("Interviews and behind-the-scenes content");
    expect(adaRow).toHaveTextContent("Dec 1, 2026");
    expect(adaRow).toHaveTextContent("$60.00 (3)");
    expect(within(adaRow).getByText("Active")).toBeInTheDocument();

    const graceRow = rowFor("grace@example.com");
    expect(within(graceRow).getByText("Unlisted")).toBeInTheDocument();

    const mayaRow = rowFor("maya@example.com");
    expect(within(mayaRow).getByText("Unset")).toBeInTheDocument();
    expect(within(mayaRow).getByText("No")).toBeInTheDocument();
  });

  it("shows an Other write-in with its text in the supporter row", async () => {
    mockApiGet.mockResolvedValue(makeMockAdminFoundersResponse({ items: [linus] }));

    render(<AdminFoundersPage />);

    await screen.findByRole("table", { name: "Founder Supporters" });
    expect(rowFor("linus@example.com")).toHaveTextContent("Other: More live sessions");
  });

  it("appends the next page on load more and then disables the button", async () => {
    const user = userEvent.setup();
    mockApiGet
      .mockResolvedValueOnce(makeMockAdminFoundersResponse({ totalFounders: 4, items: [ada], nextCursor: "cur1" }))
      .mockResolvedValueOnce(
        makeMockAdminFoundersResponse({ totalFounders: 4, items: [linus], nextCursor: null }),
      );

    render(<AdminFoundersPage />);

    await screen.findByRole("table", { name: "Founder Supporters" });
    expect(screen.queryByText("linus@example.com")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Load more" }));

    await waitFor(() => expect(mockApiGet).toHaveBeenLastCalledWith("/api/admin/founders", { limit: 50, cursor: "cur1" }));
    await waitFor(() => expect(rowFor("linus@example.com")).toBeInTheDocument());
    expect(screen.getByText("Showing 2 of 4")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load more" })).toBeDisabled();
  });

  it("does not offer load more without a next page", async () => {
    render(<AdminFoundersPage />);

    await screen.findByRole("table", { name: "Founder Supporters" });
    expect(screen.getByRole("button", { name: "Load more" })).toBeDisabled();
  });

  it("shows an empty state when there are no Founder Supporters", async () => {
    mockApiGet.mockResolvedValue(
      makeMockAdminFoundersResponse({ totalFounders: 0, items: [], preferenceCounts: [] }),
    );

    render(<AdminFoundersPage />);

    expect(await screen.findByText("No Founder Supporters yet")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Founder Supporters" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("shows the API error and no table when the list fails to load", async () => {
    mockApiGet.mockRejectedValue(new Error("Forbidden"));

    render(<AdminFoundersPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
    expect(screen.queryByRole("table", { name: "Founder Supporters" })).toBeNull();
  });
});
