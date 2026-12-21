import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "@snc/shared";

import { createRouterMock } from "../../../helpers/router-mock.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

import { MailingListSignupForm } from "../../../../src/components/landing/mailing-list-signup-form.js";

// ── Fixtures ──

const NAME = "Ada Lovelace";
const EMAIL = "ada@example.com";

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const accepted = (): Response => jsonResponse(201, { submitted: true });

const subscribeRequest = (overrides: Partial<Record<string, string>> = {}): RequestInit => ({
  method: "POST",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name: NAME,
    email: EMAIL,
    consent: true,
    policyVersion: PRIVACY_POLICY_VERSION,
    consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
    ...overrides,
  }),
});

const mockFetch = vi.fn<typeof fetch>();

const nameInput = (): HTMLInputElement => screen.getByRole("textbox", { name: "Name" });
const emailInput = (): HTMLInputElement => screen.getByRole("textbox", { name: "Email" });
// Located by the opening phrase: jsdom computes the accessible name with a stray space
// before the closing period, since it reports no `display` for the inline link.
const consentBox = (): HTMLInputElement =>
  screen.getByRole("checkbox", { name: /I agree to receive occasional email updates from Signal to Noise Collective/ });
const submitButton = (): HTMLButtonElement => screen.getByRole("button", { name: "Subscribe" });
const confirmation = (): HTMLElement => screen.getByText("Check your email to confirm your subscription.");

/** Fill in a complete, consented signup and submit it. */
const signUp = async (user: ReturnType<typeof userEvent.setup>, consent = true): Promise<void> => {
  await user.type(nameInput(), NAME);
  await user.type(emailInput(), EMAIL);
  if (consent) await user.click(consentBox());
  await user.click(submitButton());
};

// ── Lifecycle ──

beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockResolvedValue(accepted());
  vi.stubGlobal("fetch", mockFetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ── Tests ──

describe("MailingListSignupForm", () => {
  it("labels its fields and states the consent copy with a link to the privacy policy", () => {
    render(<MailingListSignupForm />);

    expect(nameInput()).toHaveAccessibleName("Name");
    expect(emailInput()).toHaveAccessibleName("Email");
    expect(consentBox()).toBeRequired();
    expect(consentBox().closest("label")).toHaveTextContent(
      "I agree to receive occasional email updates from Signal to Noise Collective. See our privacy policy.",
    );
    expect(
      within(consentBox().closest("label") as HTMLElement).getByRole("link", { name: "privacy policy" }),
    ).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("form", { name: "Mailing list signup" })).toBeInTheDocument();
  });

  it("sends nothing until the visitor consents", async () => {
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await signUp(user, false);

    expect(mockFetch).not.toHaveBeenCalled();
    const error = screen.getByText("Please agree to receiving updates before subscribing.");
    expect(consentBox()).toHaveAccessibleDescription(error.textContent ?? "");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("sends nothing for a malformed email address", async () => {
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await user.type(nameInput(), NAME);
    await user.type(emailInput(), "not-an-email");
    await user.click(consentBox());
    await user.click(submitButton());

    expect(mockFetch).not.toHaveBeenCalled();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(emailInput()).toHaveAttribute("aria-invalid", "true");
  });

  it("describes a field by its error only while one is shown", async () => {
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    // Clean fields carry no aria-describedby at all: an empty one announces nothing useful.
    expect(nameInput()).not.toHaveAttribute("aria-describedby");
    expect(emailInput()).not.toHaveAttribute("aria-describedby");
    expect(consentBox()).not.toHaveAttribute("aria-describedby");

    await user.type(nameInput(), NAME);
    await user.type(emailInput(), "not-an-email");
    await user.click(consentBox());
    await user.click(submitButton());

    const error = screen.getByText("Enter a valid email address.");
    expect(emailInput()).toHaveAttribute("aria-describedby", error.id);
    expect(nameInput()).not.toHaveAttribute("aria-describedby");
    expect(consentBox()).not.toHaveAttribute("aria-describedby");
  });

  it("posts the signup with both copy versions the consent was shown under", async () => {
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await signUp(user);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith("/api/mailing-list/subscribe", subscribeRequest());
  });

  it("trims the name and email before posting them", async () => {
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await user.type(nameInput(), `  ${NAME}  `);
    await user.type(emailInput(), `  ${EMAIL}  `);
    await user.click(consentBox());
    await user.click(submitButton());

    expect(mockFetch).toHaveBeenCalledWith("/api/mailing-list/subscribe", subscribeRequest());
  });

  it("replaces the form with a confirmation that tells the visitor to check their email", async () => {
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await signUp(user);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Check your email to confirm your subscription.");
    // The form gave way to the message, so focus follows it.
    await waitFor(() => expect(confirmation()).toHaveFocus());
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.queryByRole("button", { name: "Subscribe" })).toBeNull();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("disables the button and announces progress while the signup is in flight", async () => {
    let resolveRequest: ((response: Response) => void) | undefined;
    mockFetch.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveRequest = resolve;
      }),
    );
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await user.type(nameInput(), NAME);
    await user.type(emailInput(), EMAIL);
    await user.click(consentBox());
    await user.click(submitButton());

    expect(submitButton()).toBeDisabled();
    // The label holds still and the live region says what is happening.
    expect(within(screen.getByRole("status")).getByText("Subscribing…")).toBeInTheDocument();
    await user.click(submitButton());
    expect(mockFetch).toHaveBeenCalledTimes(1);

    resolveRequest?.(accepted());
    expect(await screen.findByText("Check your email to confirm your subscription.")).toBeInTheDocument();
  });

  it("says when the address is signing up too often, and keeps the form", async () => {
    mockFetch.mockResolvedValue(jsonResponse(429, { error: { code: "RATE_LIMITED", message: "Too many requests" } }));
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await signUp(user);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Too many signups in a short time. Please wait a minute and try again.",
    );
    expect(submitButton()).toBeEnabled();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("asks for a reload when the server refuses the payload itself", async () => {
    mockFetch.mockResolvedValue(jsonResponse(400, { error: { code: "VALIDATION_ERROR", message: "Invalid" } }));
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await signUp(user);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The signup could not be accepted. Reload this page and try again.",
    );
  });

  it.each([
    ["a server error", () => mockFetch.mockResolvedValue(jsonResponse(500, {}))],
    ["a network failure", () => mockFetch.mockRejectedValue(new TypeError("Failed to fetch"))],
  ])("keeps the form when the signup fails for %s, so it can be retried", async (_name, fail) => {
    fail();
    const user = userEvent.setup();
    render(<MailingListSignupForm />);

    await signUp(user);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your signup did not go through. Please try again.",
    );
    expect(submitButton()).toBeEnabled();
    expect(nameInput()).toHaveValue(NAME);

    mockFetch.mockResolvedValue(accepted());
    await user.click(submitButton());

    expect(await screen.findByText("Check your email to confirm your subscription.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("uses no em dash in its public copy", async () => {
    const user = userEvent.setup();
    const { container } = render(<MailingListSignupForm />);

    await signUp(user, false);
    expect(container.textContent).not.toContain("\u2014");
  });
});
