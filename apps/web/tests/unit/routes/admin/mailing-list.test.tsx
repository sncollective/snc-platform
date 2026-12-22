import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { ListMailingListResponse, MailingListSubscriberItem } from "@snc/shared";

import { createRouterMock } from "../../../helpers/router-mock.js";
import { extractRoute, extractRouteComponent } from "../../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockApiGet, mockApiMutate, mockToastSuccess } = vi.hoisted(() => ({
  mockApiGet: vi.fn(),
  mockApiMutate: vi.fn(),
  mockToastSuccess: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => createRouterMock());

// `throwIfNotOk` stays real: the export's failure path is under test.
vi.mock("../../../../src/lib/fetch-utils.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../src/lib/fetch-utils.js")>();
  return { ...actual, apiGet: mockApiGet, apiMutate: mockApiMutate };
});

vi.mock("../../../../src/components/ui/toast.js", () => ({
  toaster: { success: mockToastSuccess },
}));

// ── Route under test ──

const AdminMailingListPage = extractRouteComponent(
  () => import("../../../../src/routes/admin/mailing-list.js"),
);
const { route } = extractRoute(() => import("../../../../src/routes/admin/mailing-list.js"));

// ── Fixtures ──

const makeSubscriber = (
  overrides: Partial<MailingListSubscriberItem> = {},
): MailingListSubscriberItem => ({
  id: "sub-1",
  email: "ada@example.com",
  name: "Ada Lovelace",
  status: "active",
  confirmedAt: "2026-12-21T10:00:00.000Z",
  unsubscribedAt: null,
  lastConfirmationSentAt: "2026-12-21T09:00:00.000Z",
  createdAt: "2026-12-21T09:00:00.000Z",
  updatedAt: "2026-12-21T10:00:00.000Z",
  ...overrides,
});

const listResponse = (
  items: readonly MailingListSubscriberItem[],
  overrides: Partial<ListMailingListResponse> = {},
): ListMailingListResponse => ({
  items: [...items],
  nextCursor: null,
  counts: { active: 0, pending: 0, unsubscribed: 0, total: 0 },
  ...overrides,
});

const csvResponse = (status = 200): Response =>
  new Response('name,email,confirmedAt,unsubscribeUrl\r\n"Ada Lovelace",ada@example.com,2026-12-21,https://s-nc.org/unsubscribe?token=t\r\n', {
    status,
    headers: { "Content-Type": "text/csv; charset=utf-8" },
  });

const listQuery = (status: string, cursor: string | undefined): unknown =>
  ["/api/admin/mailing-list", { status, limit: 50, cursor }, expect.any(AbortSignal)];

const table = (): HTMLTableElement => screen.getByRole("table", { name: "Mailing list subscribers" });

const rowFor = (email: string): HTMLElement => within(table()).getByRole("row", { name: new RegExp(email) });

const rowAction = (name: string): HTMLButtonElement[] => screen.getAllByRole("button", { name });

const filterButton = (name: string): HTMLButtonElement =>
  within(screen.getByRole("group", { name: "Filter subscribers by status" })).getByRole("button", { name: new RegExp(name) });

// ── Lifecycle ──

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;
let clickSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  mockApiGet.mockReset();
  mockApiMutate.mockReset();
  mockToastSuccess.mockReset();
  // jsdom has no object URLs and no navigation: stand in for both halves of a download.
  URL.createObjectURL = vi.fn(() => "blob:mailing-list");
  URL.revokeObjectURL = vi.fn();
  clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// ── Tests ──

describe("AdminMailingListPage", () => {
  it("titles the page for the admin context and keeps it out of search results", () => {
    const { meta } = (route.head as () => { meta: Record<string, string>[] })();

    expect(meta).toEqual(
      expect.arrayContaining([
        { title: "Mailing List — Admin — S/NC" },
        { name: "robots", content: "noindex" },
      ]),
    );
  });

  it("loads the first page of active subscribers when it mounts", async () => {
    mockApiGet.mockResolvedValue(listResponse([makeSubscriber()]));

    render(<AdminMailingListPage />);

    expect(await screen.findByRole("table", { name: "Mailing list subscribers" })).toBeInTheDocument();
    expect(mockApiGet).toHaveBeenCalledTimes(1);
    expect(mockApiGet).toHaveBeenCalledWith(...(listQuery("active", undefined) as []));
    expect(screen.getByRole("heading", { level: 1, name: "Mailing List" })).toBeInTheDocument();
  });

  it("shows the whole-list counts on the status filters, with the current one pressed", async () => {
    mockApiGet.mockResolvedValue(
      listResponse([makeSubscriber()], {
        counts: { active: 2, pending: 1, unsubscribed: 3, total: 6 },
      }),
    );

    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });

    expect(filterButton("^Active")).toHaveTextContent("Active2");
    expect(filterButton("^Pending")).toHaveTextContent("Pending1");
    expect(filterButton("^Unsubscribed")).toHaveTextContent("Unsubscribed3");
    expect(filterButton("^All")).toHaveTextContent("All6");
    expect(filterButton("^Active")).toHaveAttribute("aria-pressed", "true");
    expect(filterButton("^Pending")).toHaveAttribute("aria-pressed", "false");
  });

  it("lists each subscriber with their status and dates, in the table and the card view", async () => {
    mockApiGet.mockResolvedValue(
      listResponse([
        makeSubscriber(),
        makeSubscriber({ id: "sub-2", email: "grace@example.com", name: "Grace Hopper", status: "pending", confirmedAt: null }),
      ]),
    );

    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });

    const active = rowFor("ada@example.com");
    expect(active).toHaveTextContent("Ada Lovelace");
    expect(active).toHaveTextContent("Active");
    expect(active).toHaveTextContent("Dec 21, 2026");
    const pending = rowFor("grace@example.com");
    expect(pending).toHaveTextContent("Pending");
    expect(pending).toHaveTextContent("Not yet");

    const cards = screen.getByRole("list", { name: "Mailing list subscribers" });
    expect(within(cards).getByRole("listitem", { name: "ada@example.com" })).toHaveTextContent("Ada Lovelace");
  });

  it("offers Unsubscribe only while subscribed, and Delete for everyone", async () => {
    mockApiGet.mockResolvedValue(
      listResponse([
        makeSubscriber(),
        makeSubscriber({ id: "sub-2", email: "gone@example.com", name: "Gone", status: "unsubscribed", unsubscribedAt: "2026-12-21T11:00:00.000Z" }),
      ]),
    );

    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });

    expect(within(rowFor("ada@example.com")).getByRole("button", { name: "Unsubscribe ada@example.com" })).toBeInTheDocument();
    expect(within(rowFor("gone@example.com")).queryByRole("button", { name: /Unsubscribe/ })).toBeNull();
    expect(within(rowFor("gone@example.com")).getByRole("button", { name: "Delete gone@example.com" })).toBeInTheDocument();
  });

  it("requests another status from the first page when the filter changes", async () => {
    mockApiGet.mockResolvedValue(listResponse([]));
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByRole("status");

    await user.click(filterButton("^Pending"));

    await waitFor(() => {
      expect(mockApiGet).toHaveBeenLastCalledWith(...(listQuery("pending", undefined) as []));
    });
    expect(filterButton("^Pending")).toHaveAttribute("aria-pressed", "true");
  });

  it("follows the server's cursor forward and comes back to the first page", async () => {
    mockApiGet.mockResolvedValueOnce(listResponse([makeSubscriber()], { nextCursor: "cursor-2" }));
    mockApiGet.mockResolvedValue(listResponse([makeSubscriber({ id: "sub-9", email: "later@example.com" })]));
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });

    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(mockApiGet).toHaveBeenLastCalledWith(...(listQuery("active", "cursor-2") as []));
    });
    expect(screen.getByText("Page 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Previous" }));

    await waitFor(() => {
      expect(mockApiGet).toHaveBeenLastCalledWith(...(listQuery("active", undefined) as []));
    });
    expect(screen.getByText("Page 1")).toBeInTheDocument();
  });

  it("unsubscribes only after a confirmation, then reloads the page", async () => {
    mockApiGet.mockResolvedValue(listResponse([makeSubscriber()]));
    mockApiMutate.mockResolvedValue({ unsubscribed: true });
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });
    mockApiGet.mockClear();

    await user.click(rowAction("Unsubscribe ada@example.com")[0]!);

    const dialog = await screen.findByRole("alertdialog", { name: "Unsubscribe this subscriber?" });
    expect(dialog).toHaveTextContent("Ada Lovelace (ada@example.com)");
    expect(dialog).toHaveTextContent("They can sign up again later.");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(mockApiMutate).not.toHaveBeenCalled();
    // Ark unmounts the content after its exit animation; jsdom only reaches "closed".
    await waitFor(() => expect(dialog).toHaveAttribute("data-state", "closed"));

    await user.click(rowAction("Unsubscribe ada@example.com")[0]!);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Unsubscribe" }));

    expect(mockApiMutate).toHaveBeenCalledTimes(1);
    expect(mockApiMutate).toHaveBeenCalledWith("/api/admin/mailing-list/sub-1/unsubscribe", { method: "POST" });
    expect(mockToastSuccess).toHaveBeenCalledWith({ title: "Subscriber unsubscribed" });
    expect(mockApiGet).toHaveBeenCalledTimes(1);
  });

  it("deletes only after a confirmation that says it cannot be undone", async () => {
    mockApiGet.mockResolvedValue(listResponse([makeSubscriber()]));
    mockApiMutate.mockResolvedValue({ deleted: true });
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });
    mockApiGet.mockClear();

    await user.click(rowAction("Delete ada@example.com")[0]!);

    const dialog = await screen.findByRole("alertdialog", { name: "Delete this subscriber?" });
    expect(dialog).toHaveTextContent("removes them and their consent history");
    expect(dialog).toHaveTextContent("This cannot be undone.");
    await user.click(within(dialog).getByRole("button", { name: "Delete subscriber" }));

    expect(mockApiMutate).toHaveBeenCalledWith("/api/admin/mailing-list/sub-1", { method: "DELETE" });
    expect(mockToastSuccess).toHaveBeenCalledWith({ title: "Subscriber deleted" });
    expect(mockApiGet).toHaveBeenCalledTimes(1);
  });

  it("reports a failed action in the page and closes the dialog", async () => {
    mockApiGet.mockResolvedValue(listResponse([makeSubscriber()]));
    mockApiMutate.mockRejectedValue(new Error("Subscriber not found"));
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });

    await user.click(rowAction("Unsubscribe ada@example.com")[0]!);
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Unsubscribe" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Subscriber not found");
    await waitFor(() => {
      const dialog = screen.queryByRole("alertdialog");
      expect(dialog === null || dialog.getAttribute("data-state") === "closed").toBe(true);
    });
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });

  it("warns that the export is sensitive, next to the button", async () => {
    mockApiGet.mockResolvedValue(listResponse([]));

    render(<AdminMailingListPage />);
    await screen.findByRole("status");

    const button = screen.getByRole("button", { name: "Export active CSV" });
    expect(button).toBeInTheDocument();
    expect(
      screen.getByText(/working unsubscribe link\. Treat it like a password file: keep it somewhere encrypted and delete it when you are done/),
    ).toBeInTheDocument();
  });

  it("downloads the export as a file without leaving the page", async () => {
    mockApiGet.mockResolvedValue(listResponse([makeSubscriber()]));
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(csvResponse());
    vi.stubGlobal("fetch", mockFetch);
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });

    await user.click(screen.getByRole("button", { name: "Export active CSV" }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledWith("/api/admin/mailing-list/export", { credentials: "include" });
    });
    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
    const link = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(link).toHaveAttribute("download", "snc-mailing-list.csv");
    expect(link).toHaveAttribute("href", "blob:mailing-list");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mailing-list");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("still says something when the server fails without a message", async () => {
    mockApiGet.mockResolvedValue(listResponse([makeSubscriber()]));
    // A proxy's error page: no JSON envelope, no status text.
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 })));
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });

    await user.click(screen.getByRole("button", { name: "Export active CSV" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The export did not go through. Please try again.",
    );
  });

  it("saves nothing and says so when the export fails", async () => {
    mockApiGet.mockResolvedValue(listResponse([makeSubscriber()]));
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(csvResponse(500));
    vi.stubGlobal("fetch", mockFetch);
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByRole("table", { name: "Mailing list subscribers" });

    await user.click(screen.getByRole("button", { name: "Export active CSV" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/did not go through/);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it("reports a failed list load instead of an empty table", async () => {
    mockApiGet.mockRejectedValue(new Error("Forbidden"));

    render(<AdminMailingListPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/No subscribers/)).toBeNull();
    expect(screen.queryByText(/Nobody has signed up/)).toBeNull();
  });

  it("says so when the filtered list is empty", async () => {
    mockApiGet.mockResolvedValue(listResponse([]));

    render(<AdminMailingListPage />);

    expect(await screen.findByText("No active subscribers.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("says so when nobody has signed up at all", async () => {
    mockApiGet.mockResolvedValue(listResponse([]));
    const user = userEvent.setup();
    render(<AdminMailingListPage />);
    await screen.findByText("No active subscribers.");

    await user.click(filterButton("^All"));

    expect(await screen.findByText("Nobody has signed up yet.")).toBeInTheDocument();
  });
});
