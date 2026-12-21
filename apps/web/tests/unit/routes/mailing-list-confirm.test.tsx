import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS } from "@snc/shared";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockUseSearch } = vi.hoisted(() => ({
  mockUseSearch: vi.fn<() => { token?: string }>(),
}));

vi.mock("@tanstack/react-router", () => createRouterMock({ useSearch: mockUseSearch }));

// ── Route under test ──

const { component: Page, route } = extractRoute(() => import("../../../src/routes/mailing-list/confirm.js"));

// ── Fixtures ──

/** Signed-token shape; the page only needs a non-empty value to post. */
const TOKEN = `eyJ2IjoxLCJzaWQiOiJzdWJzY3JpYmVyLTEifQ.${`sig-nature_${"y".repeat(32)}`}`;

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const confirmRequest = (): RequestInit => ({
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ token: TOKEN }),
});

const mockFetch = vi.fn<typeof fetch>();

const confirmButton = (): HTMLButtonElement =>
  screen.getByRole("button", { name: "Confirm subscription" });

const signUpAgainLink = (scope: HTMLElement): HTMLAnchorElement =>
  within(scope).getByRole("link", { name: "sign up again" });

// ── Lifecycle ──

beforeEach(() => {
  mockUseSearch.mockReturnValue({ token: TOKEN });
  mockFetch.mockReset();
  mockFetch.mockResolvedValue(jsonResponse(200, { confirmed: true }));
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ── Tests ──

describe("MailingListConfirmPage", () => {
  it("is kept out of search results and carries its own title", () => {
    const { meta } = (route.head as () => { meta: Record<string, string>[] })();

    expect(meta).toEqual(
      expect.arrayContaining([
        { title: "Confirm Subscription — S/NC" },
        { property: "og:title", content: "Confirm Subscription — S/NC" },
        { name: "robots", content: "noindex" },
      ]),
    );
  });

  it("confirms nothing on load: opening the link is not a confirmation", () => {
    render(<Page />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Confirm your subscription");
    expect(confirmButton()).toBeEnabled();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("posts the token once the visitor clicks, then announces the subscription", async () => {
    const user = userEvent.setup();
    render(<Page />);
    expect(mockFetch).not.toHaveBeenCalled();

    await user.click(confirmButton());

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith("/api/mailing-list/confirm", confirmRequest());
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/you.re subscribed/i);
    expect(status).toHaveTextContent("one-click unsubscribe link");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("explains an invalid or expired link, takes the action away and offers a fresh signup", async () => {
    mockFetch.mockResolvedValue(
      jsonResponse(400, { error: { code: "VALIDATION_ERROR", message: "Invalid or expired confirmation link" } }),
    );
    const user = userEvent.setup();
    render(<Page />);

    await user.click(confirmButton());

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("invalid or has expired");
    expect(alert).toHaveTextContent(`links work for ${MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS} hours`);
    expect(signUpAgainLink(alert)).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it.each([
    ["a server error", () => mockFetch.mockResolvedValue(jsonResponse(500, {}))],
    ["a network failure", () => mockFetch.mockRejectedValue(new TypeError("Failed to fetch"))],
  ])("keeps the action when confirming fails for %s, so it can be retried", async (_name, fail) => {
    fail();
    const user = userEvent.setup();
    render(<Page />);

    await user.click(confirmButton());

    expect(screen.getByRole("alert")).toHaveTextContent("did not go through. Please try again.");
    expect(confirmButton()).toBeEnabled();

    mockFetch.mockResolvedValue(jsonResponse(200, { confirmed: true }));
    await user.click(confirmButton());

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/you.re subscribed/i);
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

    await user.click(confirmButton());

    expect(confirmButton()).toBeDisabled();
    expect(within(screen.getByRole("status")).getByText("Confirming…")).toBeInTheDocument();
    await user.click(confirmButton());
    expect(mockFetch).toHaveBeenCalledTimes(1);

    resolveRequest?.(jsonResponse(200, { confirmed: true }));
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/you.re subscribed/i);
    });
  });

  it.each([
    ["no token", undefined],
    ["an empty token", ""],
  ])("says the link is incomplete when the address carries %s", (_name, token) => {
    mockUseSearch.mockReturnValue(token === undefined ? {} : { token });

    render(<Page />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("link is incomplete");
    expect(signUpAgainLink(alert)).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button")).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("tells an unintended recipient that nothing happens unless they confirm", () => {
    render(<Page />);

    expect(screen.getByText(/nothing is subscribed until you confirm/i)).toBeInTheDocument();
  });

  it("never writes the token into the page", async () => {
    const user = userEvent.setup();
    const { container } = render(<Page />);
    expect(container.innerHTML).not.toContain(TOKEN);

    await user.click(confirmButton());

    expect(screen.getByRole("status")).toHaveTextContent(/you.re subscribed/i);
    expect(container.innerHTML).not.toContain(TOKEN);
  });

  it("renders no second main landmark (the root layout owns <main>)", () => {
    const { container } = render(<Page />);

    expect(container.querySelector("main")).toBeNull();
  });
});
