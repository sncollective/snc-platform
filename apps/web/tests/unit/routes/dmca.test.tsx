import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DmcaAgentConfigResponse } from "@snc/shared/dmca";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

const { mockFetchApiServer, mockUseLoaderData } = vi.hoisted(() => ({
  mockFetchApiServer: vi.fn(),
  mockUseLoaderData: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => createRouterMock({ useLoaderData: mockUseLoaderData }));
vi.mock("../../../src/lib/api-server.js", () => ({ fetchApiServer: mockFetchApiServer }));

const { component: DmcaPage, route } = extractRoute(() => import("../../../src/routes/dmca.js"));
const source = readFileSync(resolve(import.meta.dirname, "../../../src/routes/dmca.tsx"), "utf-8");

const PENDING: DmcaAgentConfigResponse = {
  registrationPending: true,
  agent: null,
  fallbackEmail: "admin@s-nc.org",
  repeatInfringerThreshold: 3,
  repeatInfringerWindowDays: 365,
  counterNoticeMinBusinessDays: 10,
  counterNoticeMaxBusinessDays: 14,
};
const CONFIGURED: DmcaAgentConfigResponse = {
  ...PENDING,
  registrationPending: false,
  agent: {
    name: "Registered Agent",
    email: "dmca@example.test",
    address: "1 Civic Way\nDenver, CO 80202",
    phone: "+1 555 0100",
  },
};

const loader = (): Promise<DmcaAgentConfigResponse> =>
  (route.loader as unknown as () => Promise<DmcaAgentConfigResponse>)();

beforeEach(() => {
  mockUseLoaderData.mockReturnValue(PENDING);
});

describe("DMCA policy page", () => {
  it("renders one h1, ordered h2 sections, and no second main landmark", () => {
    const { container } = render(<DmcaPage />);

    expect(container.querySelector("main")).toBeNull();
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(screen.getAllByRole("heading").map((heading) => heading.tagName)).toEqual([
      "H1", "H2", "H2", "H2", "H2",
    ]);
  });

  it("reports pending registration without fabricating an agent", () => {
    render(<DmcaPage />);

    const agent = screen.getByRole("heading", { name: "Designated Copyright Agent" }).closest("section");
    expect(agent).toHaveTextContent("registration with the U.S. Copyright Office is pending");
    expect(agent).toHaveTextContent("admin@s-nc.org");
    expect(agent).not.toHaveTextContent("Registered Agent");
  });

  it("renders the complete configured designated agent", () => {
    mockUseLoaderData.mockReturnValue(CONFIGURED);
    render(<DmcaPage />);

    const agent = screen.getByRole("heading", { name: "Designated Copyright Agent" }).closest("section");
    expect(agent).toHaveTextContent("Registered Agent");
    expect(agent).toHaveTextContent("1 Civic Way");
    expect(within(agent as HTMLElement).getAllByRole("link", { name: "dmca@example.test" }).length).toBeGreaterThan(0);
    expect(within(agent as HTMLElement).getByRole("link", { name: "+1 555 0100" })).toHaveAttribute("href", "tel:+1 555 0100");
    expect(agent).not.toHaveTextContent("registration with the U.S. Copyright Office is pending");
  });

  it("lists all statutory notice and counter-notice elements and the federal-business-day window", () => {
    render(<DmcaPage />);

    const notice = screen.getByRole("heading", { name: "Filing a Copyright Notice" }).closest("section");
    expect(notice).toHaveTextContent("17 U.S.C. §512(c)(3)(A)");
    expect(notice!.querySelectorAll("ol li")).toHaveLength(6);
    expect(notice).toHaveTextContent("physical or electronic signature");
    expect(notice).toHaveTextContent("good-faith belief");
    expect(notice).toHaveTextContent("under penalty of perjury");

    const counter = screen.getByRole("heading", { name: "Submitting a Counter-Notification" }).closest("section");
    expect(counter).toHaveTextContent("17 U.S.C. §512(g)(3)");
    expect(counter!.querySelectorAll("ol li")).toHaveLength(4);
    expect(counter).toHaveTextContent("mistake or misidentification");
    expect(counter).toHaveTextContent("accept service of process");
    expect(counter).toHaveTextContent("no earlier than 10");
    expect(counter).toHaveTextContent("no later than 14");
    expect(counter).toHaveTextContent("America/New_York");
  });

  it("states strike retraction, automatic creator deactivation, manual review, and account termination review", () => {
    render(<DmcaPage />);

    const policy = screen.getByRole("heading", { name: "Repeat-Infringer Policy" }).closest("section");
    expect(policy).toHaveTextContent("automatically retracted");
    expect(policy).toHaveTextContent("3 active strikes");
    expect(policy).toHaveTextContent("rolling 365-day");
    expect(policy).toHaveTextContent("automatically deactivate");
    expect(policy).toHaveTextContent("Reinstatement requires administrator review");
    expect(policy).toHaveTextContent("termination in appropriate circumstances");
  });
});

describe("DMCA route metadata and loader", () => {
  it("sets title, description, Open Graph tags, and canonical URL", () => {
    const head = (route.head as unknown as (args: { loaderData: DmcaAgentConfigResponse }) => {
      meta: unknown[];
      links: unknown[];
    })({ loaderData: CONFIGURED });

    expect(head.meta).toEqual(expect.arrayContaining([
      { title: "Copyright & DMCA Policy - S/NC" },
      { name: "description", content: expect.stringContaining("designated copyright agent") },
      { property: "og:title", content: "Copyright & DMCA Policy - S/NC" },
      { property: "og:description", content: expect.stringContaining("counter-notice") },
      { property: "og:type", content: "website" },
    ]));
    expect(head.links).toContainEqual({ rel: "canonical", href: "https://s-nc.org/dmca" });
  });

  it("loads public legal configuration and falls back cleanly when unavailable", async () => {
    mockFetchApiServer.mockResolvedValueOnce(CONFIGURED);
    await expect(loader()).resolves.toEqual(CONFIGURED);
    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/legal/dmca" });

    mockFetchApiServer.mockRejectedValueOnce(new Error("API unavailable"));
    await expect(loader()).resolves.toEqual(PENDING);
  });

  it("has no launch-mode guard and no client-side full-zod import", () => {
    expect(route.beforeLoad).toBeUndefined();
    expect(source).not.toContain("isMinimalLaunchMode");
    expect(source).not.toContain("redirect(");
    expect(source).not.toMatch(/from ["']zod["']/);
  });
});
