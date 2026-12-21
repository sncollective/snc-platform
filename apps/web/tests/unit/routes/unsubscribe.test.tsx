import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS } from "@snc/shared";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockUseSearch } = vi.hoisted(() => ({
  mockUseSearch: vi.fn<() => { token?: string }>(),
}));

vi.mock("@tanstack/react-router", () => createRouterMock({ useSearch: mockUseSearch }));

// ── Component Under Test ──

const Page = extractRouteComponent(() => import("../../../src/routes/unsubscribe.js"));

// ── Fixtures ──

/** Signed-token shape; the page only needs a non-empty value to post. */
const TOKEN = `eyJ2IjoxLCJ1aWQiOiJ1c2VyLTEifQ.${`sig-nature_${"x".repeat(32)}`}`;

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const unsubscribeRequest = (): RequestInit => ({
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ token: TOKEN }),
});

const mockFetch = vi.fn<typeof fetch>();

const action = (): HTMLButtonElement =>
  screen.getByRole("button", { name: "Unsubscribe from all emails" });

const preferencesLink = (): HTMLAnchorElement =>
  screen.getByRole("link", { name: "Manage notification preferences" });

// ── Test Lifecycle ──

beforeEach(() => {
  mockUseSearch.mockReturnValue({ token: TOKEN });
  mockFetch.mockReset();
  mockFetch.mockResolvedValue(jsonResponse(200, { unsubscribed: true }));
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ── Tests ──

describe("UnsubscribePage", () => {
  it("offers one clear action, and a way to manage preferences instead", () => {
    render(<Page />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Unsubscribe from all emails",
    );
    expect(action()).toBeEnabled();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(preferencesLink()).toHaveAttribute("href", "/settings/notifications");
    // Nothing has happened yet: neither live region has anything to say.
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("sends nothing until the recipient confirms, then posts the token and confirms", async () => {
    const user = userEvent.setup();
    render(<Page />);
    expect(mockFetch).not.toHaveBeenCalled();

    await user.click(action());

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith("/api/email/unsubscribe", unsubscribeRequest());
    expect(
      within(screen.getByRole("status")).getByText(/you.re unsubscribed/i),
    ).toBeInTheDocument();
    // The action is gone once taken, and nothing is reported as wrong.
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(preferencesLink()).toBeInTheDocument();
  });

  it("explains an invalid or expired link and takes the action away", async () => {
    mockFetch.mockResolvedValue(
      jsonResponse(400, { error: { code: "VALIDATION_ERROR", message: "Invalid or expired" } }),
    );
    const user = userEvent.setup();
    render(<Page />);

    await user.click(action());

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(/invalid or has expired/i)).toBeInTheDocument();
    expect(alert).toHaveTextContent(`links work for ${EMAIL_UNSUBSCRIBE_TOKEN_TTL_DAYS} days`);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(preferencesLink()).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it.each([
    ["a server error", () => mockFetch.mockResolvedValue(jsonResponse(500, {}))],
    ["a network failure", () => mockFetch.mockRejectedValue(new TypeError("Failed to fetch"))],
  ])("keeps the action when unsubscribing fails for %s, so it can be retried", async (_name, fail) => {
    fail();
    const user = userEvent.setup();
    render(<Page />);

    await user.click(action());

    expect(
      within(screen.getByRole("alert")).getByText(/did not go through/i),
    ).toBeInTheDocument();
    expect(action()).toBeEnabled();

    mockFetch.mockResolvedValue(jsonResponse(200, { unsubscribed: true }));
    await user.click(action());

    await waitFor(() => {
      expect(within(screen.getByRole("status")).getByText(/you.re unsubscribed/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("disables the action and announces progress while the request is in flight", async () => {
    let resolveRequest: ((response: Response) => void) | undefined;
    mockFetch.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveRequest = resolve;
      }),
    );
    const user = userEvent.setup();
    render(<Page />);

    await user.click(action());

    expect(action()).toBeDisabled();
    expect(within(screen.getByRole("status")).getByText("Unsubscribing…")).toBeInTheDocument();
    // A second click while pending cannot post again.
    await user.click(action());
    expect(mockFetch).toHaveBeenCalledTimes(1);

    resolveRequest?.(jsonResponse(200, { unsubscribed: true }));
    await waitFor(() => {
      expect(within(screen.getByRole("status")).getByText(/you.re unsubscribed/i)).toBeInTheDocument();
    });
  });

  it.each([
    ["no token", undefined],
    ["an empty token", ""],
  ])("says the link is incomplete when the address carries %s", (_name, token) => {
    mockUseSearch.mockReturnValue(token === undefined ? {} : { token });

    render(<Page />);

    expect(
      within(screen.getByRole("alert")).getByText(/link is incomplete/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(preferencesLink()).toBeInTheDocument();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("says the opt-out covers mailing-list emails too, not only notifications", async () => {
    const user = userEvent.setup();
    render(<Page />);

    expect(screen.getByText(/mailing-list updates/)).toBeInTheDocument();

    await user.click(action());

    expect(screen.getByRole("status")).toHaveTextContent(/mailing-list updates/);
  });

  const recoveryLink = (): HTMLAnchorElement =>
    screen.getByRole("link", { name: "admin@s-nc.org" });

  it("points a subscriber without an account at admin@s-nc.org when their link has expired", async () => {
    mockFetch.mockResolvedValue(
      jsonResponse(400, { error: { code: "VALIDATION_ERROR", message: "Invalid or expired" } }),
    );
    const user = userEvent.setup();
    render(<Page />);

    await user.click(action());

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("If you do not have an S/NC account, email admin@s-nc.org");
    expect(within(alert).getByRole("link", { name: "admin@s-nc.org" })).toHaveAttribute(
      "href",
      "mailto:admin@s-nc.org",
    );
  });

  it("offers the same recovery when the address carries no token", () => {
    mockUseSearch.mockReturnValue({});

    render(<Page />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(/link is incomplete/i);
    expect(recoveryLink()).toHaveAttribute("href", "mailto:admin@s-nc.org");
  });

  it("offers no recovery address while the link is still usable", () => {
    render(<Page />);

    expect(screen.queryByRole("link", { name: "admin@s-nc.org" })).toBeNull();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("never writes the token into the page", async () => {
    const user = userEvent.setup();
    const { container } = render(<Page />);
    expect(container.innerHTML).not.toContain(TOKEN);

    await user.click(action());

    expect(within(screen.getByRole("status")).getByText(/you.re unsubscribed/i)).toBeInTheDocument();
    expect(container.innerHTML).not.toContain(TOKEN);
  });
});
