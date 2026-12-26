import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { PRIVACY_POLICY_VERSION } from "@snc/shared";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

// ── Route under test ──

const PrivacyPage = extractRouteComponent(() => import("../../../src/routes/privacy.js"));

// ── Approved copy (operator-accepted 2026-12-21) ──

const MAILING_LIST_BULLET =
  "Mailing list: Your name, email address, and a timestamped record of your consent and unsubscribe history when you sign up for S/NC updates.";

describe("PrivacyPage", () => {
  it("is an article inside the root layout's <main>, never a second main landmark", () => {
    const { container } = render(<PrivacyPage />);

    expect(container.querySelector("main")).toBeNull();
    const article = container.querySelector("article");
    expect(article).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1 })).toBe(article?.querySelector("h1") ?? null);
  });

  it("discloses the mailing-list sign-up data under What we collect", () => {
    render(<PrivacyPage />);

    const collected = screen.getByRole("heading", { name: "What we collect" }).closest("section");
    expect(collected).not.toBeNull();
    const items = within(collected as HTMLElement).getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toContain(MAILING_LIST_BULLET);
  });

  it("discloses functional browser storage and sign-in session metadata", () => {
    render(<PrivacyPage />);

    const collected = screen.getByRole("heading", { name: "What we collect" }).closest("section");
    expect(collected).toHaveTextContent(
      "Functional browser storage remembers preferences such as your theme in localStorage and holds a Founder checkout draft in sessionStorage for up to 30 minutes.",
    );
    expect(collected).toHaveTextContent(
      "plus the IP address and browser user-agent stored with your sign-in session",
    );
  });

  it("names an actual person as the signer of the statement", () => {
    render(<PrivacyPage />);

    expect(screen.getByText("Kevin Cook", { exact: false })).toBeInTheDocument();
  });

  it("keeps every existing collection disclosure alongside the new one", () => {
    render(<PrivacyPage />);

    const collected = screen.getByRole("heading", { name: "What we collect" }).closest("section");
    for (const label of ["Accounts", "Cookies and browser storage", "Creator follows and updates", "Studio inquiries", "Server logs and session metadata"]) {
      expect(within(collected as HTMLElement).getByText(new RegExp(`^${label}:`))).toBeInTheDocument();
    }
  });

  it("covers mailing-list records under retention and deletion", () => {
    render(<PrivacyPage />);

    const retention = screen.getByRole("heading", { name: "Retention, choices, and deletion" }).closest("section");
    expect(retention).not.toBeNull();
    expect(retention).toHaveTextContent(
      "We keep account, follow, mailing list, and studio inquiry records while your account, subscription, or inquiry is active, or until you ask us to remove them.",
    );
    expect(within(retention as HTMLElement).getByRole("link", { name: "admin@s-nc.org" })).toHaveAttribute(
      "href",
      "mailto:admin@s-nc.org",
    );
  });

  it("shows the policy version the consent checkbox records", () => {
    render(<PrivacyPage />);

    expect(screen.getByText(`Policy version: ${PRIVACY_POLICY_VERSION}`)).toBeInTheDocument();
    expect(PRIVACY_POLICY_VERSION).toBe("2026-12-21");
  });

  it("uses no em dash in the policy copy", () => {
    const { container } = render(<PrivacyPage />);

    expect(container.textContent).not.toContain("\u2014");
  });
});
