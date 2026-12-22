import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { PRIVACY_POLICY_VERSION } from "@snc/shared";

import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const { mockFetchApiServer } = vi.hoisted(() => ({ mockFetchApiServer: vi.fn() }));

vi.mock("@tanstack/react-router", () => createRouterMock({ useNavigate: () => vi.fn() }));

vi.mock("../../../src/lib/api-server.js", () => ({ fetchApiServer: mockFetchApiServer }));

vi.mock("../../../src/hooks/use-platform-auth.js", () => ({
  usePlatformAuth: () => ({ isAuthenticated: false, isSubscribed: false }),
}));

// The minimal launch surface: the mode is fixed at build, so the config module says so.
vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: () => true,
  isMinimalLaunchMode: () => true,
}));

// ── Route under test ──

const { component: LandingPage, route } = extractRoute(() => import("../../../src/routes/index.js"));

// ── Fixtures ──

const APPROVED_SUMMARY =
  "Signal to Noise Collective is a cooperatively-run community of workers, artists, and supporters striving to define a more virtuous industry for creative arts. We offer recording, production, and artist support services while we build out an independent, ad-free platform to connect creators directly with fans.";

const APPROVED_DESCRIPTION =
  "A cooperatively-run community of workers, artists, and supporters offering recording, production, and artist support services.";

type Meta = Record<string, string>;

const metaByKey = (key: "name" | "property", name: string): string | undefined =>
  (route.head as () => { meta: Meta[]; links: Meta[] })().meta.find((m) => m[key] === name)?.content;

// ── Lifecycle ──

beforeEach(() => {
  mockFetchApiServer.mockReset();
});

// ── Tests ──

describe("launch landing (minimal launch mode)", () => {
  describe("route", () => {
    it("fetches none of the full platform's landing data", async () => {
      const load = route.loader as () => Promise<unknown>;

      await expect(load()).resolves.toEqual({
        creators: [],
        recentContent: [],
        plans: [],
        founderConfig: expect.objectContaining({ enabled: false }),
        channels: { channels: [], defaultChannelId: null },
        upcomingEvents: [],
      });
      expect(mockFetchApiServer).not.toHaveBeenCalled();
    });

    it("describes the collective without claiming a cooperative legal entity", () => {
      expect(metaByKey("name", "description")).toBe(APPROVED_DESCRIPTION);
      expect(metaByKey("property", "og:description")).toBe(APPROVED_DESCRIPTION);
      expect(metaByKey("name", "twitter:description")).toBe(APPROVED_DESCRIPTION);
    });

    it("shares the launch card and the canonical home address", () => {
      expect(metaByKey("property", "og:image")).toBe("https://s-nc.org/og/launch.png");
      expect(metaByKey("name", "twitter:image")).toBe("https://s-nc.org/og/launch.png");
      expect(metaByKey("property", "og:url")).toBe("https://s-nc.org/");
      expect(metaByKey("name", "twitter:card")).toBe("summary_large_image");

      const { links } = (route.head as () => { links: Meta[] })();
      expect(links).toContainEqual({ rel: "canonical", href: "https://s-nc.org/" });
    });

    it("carries no incorporation or cooperative-platform wording in its metadata", () => {
      const { meta } = (route.head as () => { meta: Meta[] })();
      const text = JSON.stringify(meta);

      expect(text).not.toContain("platform cooperative");
      expect(text).not.toContain("Limited Cooperative Association");
    });

    it("stays reachable without a guard, like the full landing", () => {
      expect(route).not.toHaveProperty("beforeLoad");
    });
  });

  describe("page", () => {
    it("introduces the collective under the approved heading and summary", () => {
      render(<LandingPage />);

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Signal to Noise Collective");
      expect(screen.getByText(APPROVED_SUMMARY)).toBeInTheDocument();
    });

    it("offers the Studio inquiry as the call to action", () => {
      render(<LandingPage />);

      expect(screen.getByRole("heading", { level: 2, name: "Work with S/NC" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Start a Studio Inquiry" })).toHaveAttribute(
        "href",
        "/studio/inquire",
      );
    });

    it("invites the mailing-list signup with its approved intro and the form", () => {
      render(<LandingPage />);

      const section = screen.getByRole("heading", { level: 2, name: "Stay in the loop" }).closest("section");
      expect(section).not.toBeNull();
      expect(section).toHaveTextContent(
        "Get occasional updates on S/NC releases, studio news, and our platform launch.",
      );
      expect(within(section!).getByRole("form", { name: "Mailing list signup" })).toBeInTheDocument();
    });

    it("renders none of the full platform's sections", () => {
      const { container } = render(<LandingPage />);

      expect(container.querySelector("main")).toBeNull();
      for (const heading of ["What's on", "Featured creators", "Pricing", "Coming up"]) {
        expect(screen.queryByRole("heading", { name: heading })).toBeNull();
      }
    });

    it("makes no incorporation or cooperative-platform claim anywhere on the page", () => {
      const { container } = render(<LandingPage />);

      expect(container.textContent).not.toContain("Limited Cooperative Association");
      expect(container.textContent).not.toContain("platform cooperative");
    });

    it("nests headings without skipping a level", () => {
      render(<LandingPage />);

      expect(
        screen.getAllByRole("heading").map((h) => Number(h.tagName[1])),
      ).toEqual([1, 2, 3, 3, 3, 2, 2]);
    });

    it("carries the policy version the consent checkbox links to", () => {
      render(<LandingPage />);

      const consent = screen.getByRole("checkbox", { name: /I agree to receive occasional email updates/ });
      const label = consent.closest("label");
      expect(label).toHaveTextContent("I agree to receive occasional email updates from Signal to Noise Collective. See our privacy policy.");
      expect(within(label!).getByRole("link", { name: "privacy policy" })).toHaveAttribute("href", "/privacy");
      expect(PRIVACY_POLICY_VERSION).toBe("2026-12-21");
    });
  });
});
