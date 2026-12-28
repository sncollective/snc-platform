import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { PRIVACY_POLICY_VERSION } from "@snc/shared";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRouteComponent } from "../../helpers/route-test-utils.js";
import {
  APPEARANCE_STORAGE_KEY,
  appearanceController,
} from "../../../src/lib/appearance/appearance-controller.js";
import { FOUNDER_DRAFT_STORAGE_KEY } from "../../../src/lib/founder-draft.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

const PrivacyPage = extractRouteComponent(() => import("../../../src/routes/privacy.js"));

const MAILING_LIST_BULLET =
  "Mailing list: Your name, email address, and a timestamped record of your consent and unsubscribe history when you sign up for S/NC updates.";

beforeEach(() => {
  window.localStorage.removeItem(APPEARANCE_STORAGE_KEY);
  window.sessionStorage.removeItem(FOUNDER_DRAFT_STORAGE_KEY);
});

afterEach(() => {
  appearanceController.stop();
  window.localStorage.removeItem(APPEARANCE_STORAGE_KEY);
  window.sessionStorage.removeItem(FOUNDER_DRAFT_STORAGE_KEY);
  document.documentElement.removeAttribute("data-theme-preference");
  document.documentElement.removeAttribute("data-theme");
});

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

  it("discloses functional browser storage, age attestation without birthdates, and session metadata", () => {
    render(<PrivacyPage />);

    const collected = screen.getByRole("heading", { name: "What we collect" }).closest("section");
    expect(collected).toHaveTextContent(
      "Functional browser storage remembers preferences such as your theme in localStorage and holds a Founder checkout draft in sessionStorage for up to 30 minutes.",
    );
    expect(collected).toHaveTextContent("We never collect or store your date of birth.");
    expect(collected).toHaveTextContent(
      "plus the IP address and browser user-agent stored with your sign-in session",
    );
  });

  it("names an actual person as the signer of the statement", () => {
    render(<PrivacyPage />);

    expect(screen.getByText("Kevin Cook", { exact: false })).toBeInTheDocument();
  });

  it("keeps every existing collection disclosure alongside the age attestation", () => {
    render(<PrivacyPage />);

    const collected = screen.getByRole("heading", { name: "What we collect" }).closest("section");
    for (const label of ["Accounts", "Cookies and browser storage", "Creator follows and updates", "Studio inquiries", "Server logs and session metadata"]) {
      expect(within(collected as HTMLElement).getByText(new RegExp(`^${label}:`))).toBeInTheDocument();
    }
  });

  it("clears the real theme and Founder draft keys and confirms the reset accessibly", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "dark");
    window.sessionStorage.setItem(FOUNDER_DRAFT_STORAGE_KEY, "pending founder draft");
    appearanceController.start();
    expect(appearanceController.getSnapshot().preference).toBe("dark");

    render(<PrivacyPage />);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("status")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Reset local preferences" }));

    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(FOUNDER_DRAFT_STORAGE_KEY)).toBeNull();
    expect(appearanceController.getSnapshot().preference).toBe("system");
    expect(document.documentElement).toHaveAttribute("data-theme-preference", "system");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Local preferences reset. Your theme now follows your system setting, and any Founder draft has been cleared.",
    );
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
  });

  it("states the verified per-category retention schedules and deletion contact", () => {
    render(<PrivacyPage />);

    const retention = screen.getByRole("heading", { name: "Retention, choices, and deletion" }).closest("section");
    expect(retention).not.toBeNull();
    for (const schedule of [
      "deleted daily at 04:00",
      "expire after 10 minutes",
      "over 48 hours old",
      "over 90 days old",
      "over 365 days old",
      "usable for 7 days",
      "over 30 days past",
      "after 30 days",
      "other configured job queues use 7 days",
      "at least 24 months",
      "14 days on-host and 90 days off-host",
    ]) {
      expect(retention).toHaveTextContent(schedule);
    }
    expect(retention).toHaveTextContent("Non-archived inquiries remain until admin deletion");
    expect(retention).toHaveTextContent("Active records remain until deletion");
    expect(retention).toHaveTextContent("unexpired and recently expired rows remain");
    expect(within(retention as HTMLElement).getByRole("link", { name: "admin@s-nc.org" })).toHaveAttribute(
      "href",
      "mailto:admin@s-nc.org",
    );
  });

  it("names the payment, email, infrastructure, merchandise, and optional OAuth providers", () => {
    render(<PrivacyPage />);

    const providers = screen.getByRole("heading", { name: "Service providers and subprocessors" }).closest("section");
    for (const name of ["Stripe", "Shopify", "SMTP relay", "Hosting and DNS infrastructure", "Google, Apple, or Twitch"]) {
      expect(providers).toHaveTextContent(name);
    }
    expect(providers).toHaveTextContent("only when you choose that provider");
  });

  it("explicitly refuses sale and targeted-advertising sharing and honors Global Privacy Control by default", () => {
    render(<PrivacyPage />);

    const section = screen.getByRole("heading", { name: "What we do not do" }).closest("section");
    expect(section).toHaveTextContent("We do not sell or rent your personal information");
    expect(section).toHaveTextContent("We do not use it for targeted advertising");
    expect(section).toHaveTextContent("cross-context behavioral advertising");
    expect(section).toHaveTextContent("Sec-GPC: 1");
    expect(section).toHaveTextContent("requires no separate opt-out toggle");
    expect(section).toHaveTextContent("honor it by default");
  });

  it("shows the policy version the consent checkbox records", () => {
    render(<PrivacyPage />);

    expect(screen.getByText(`Policy version: ${PRIVACY_POLICY_VERSION}`)).toBeInTheDocument();
    expect(PRIVACY_POLICY_VERSION).toBe("2026-12-28");
  });

  it("uses no em dash in the policy copy", () => {
    const { container } = render(<PrivacyPage />);

    expect(container.textContent).not.toContain("—");
  });
});
