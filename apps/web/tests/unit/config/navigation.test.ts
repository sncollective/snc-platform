import { describe, it, expect, vi, afterEach } from "vitest";

import type { FeatureFlags } from "@snc/shared";
import type { NavLink } from "../../../src/config/navigation.js";

afterEach(() => {
  vi.resetModules();
});

const ALL_ON: FeatureFlags = {
  subscription: true,
  merch: true,
  booking: true,
  emissions: true,
  federation: true,
};

describe("NAV_LINKS", () => {
  it("includes all links when all features are enabled", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { NAV_LINKS } = await import("../../../src/config/navigation.js");

    const labels = NAV_LINKS.map((l) => l.label);
    expect(labels).toContain("Feed");
    expect(labels).toContain("Creators");
    expect(labels).toContain("Live");
    expect(labels).toContain("Studio");
    expect(labels).toContain("Merch");
    expect(labels).toContain("About");
    expect(labels).not.toContain("Pricing");
  });

  it("all links have disabled: false when all features are enabled", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { NAV_LINKS } = await import("../../../src/config/navigation.js");

    for (const link of NAV_LINKS) {
      expect(link.disabled).toBe(false);
    }
  });

  it("disabled features produce links with disabled: true", async () => {
    const flags: FeatureFlags = {
      ...ALL_ON,
      merch: false,
      booking: false,
    };

    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: flags,
      isFeatureEnabled: (flag: string) => flags[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { NAV_LINKS } = await import("../../../src/config/navigation.js");

    const labels = NAV_LINKS.map((l) => l.label);
    expect(labels).toContain("Feed");
    expect(labels).toContain("Creators");
    expect(labels).toContain("Merch");
    expect(labels).toContain("Studio");
    expect(labels).toContain("About");

    const merchLink = NAV_LINKS.find((l) => l.label === "Merch");
    const studioLink = NAV_LINKS.find((l) => l.label === "Studio");
    const aboutLink = NAV_LINKS.find((l) => l.label === "About");
    const feedLink = NAV_LINKS.find((l) => l.label === "Feed");

    expect(merchLink?.disabled).toBe(true);
    // Studio inquiry intake is live even when Phase 2 self-serve booking is off.
    expect(studioLink?.disabled).toBe(false);
    // About is an always-on standing-copy page linking out to /emissions and /privacy.
    expect(aboutLink?.disabled).toBe(false);
    expect(feedLink?.disabled).toBe(false);
  });

  it("always includes all nav links regardless of feature state", async () => {
    const flags: FeatureFlags = {
      subscription: false,
      merch: false,
      booking: false,
      emissions: false,
      federation: false,
    };

    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: flags,
      isFeatureEnabled: (flag: string) => flags[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { NAV_LINKS } = await import("../../../src/config/navigation.js");

    // Links with a feature flag are disabled; links with no flag are always enabled
    const flaggedLinks = NAV_LINKS.filter((l) => l.feature !== undefined);
    const unflaggedLinks = NAV_LINKS.filter((l) => l.feature === undefined);
    for (const link of flaggedLinks) {
      expect(link.disabled).toBe(true);
    }
    for (const link of unflaggedLinks) {
      expect(link.disabled).toBe(false);
    }
  });

  it("Studio link is an internal route", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { NAV_LINKS } = await import("../../../src/config/navigation.js");

    const studioLink = NAV_LINKS.find((l) => l.label === "Studio");
    expect(studioLink).toBeDefined();
    expect(studioLink?.external).toBeUndefined();
    expect(studioLink?.to).toBe("/studio");
  });

});

describe("isNavLinkActive", () => {
  const makeLink = (overrides: Partial<NavLink> = {}): NavLink => ({
    to: "/feed",
    label: "Feed",
    ...overrides,
  });

  const allLinks: readonly NavLink[] = [
    { to: "/feed", label: "Feed" },
    { to: "/creators", label: "Creators" },
    { to: "/settings", label: "Settings" },
    { to: "/settings/subscriptions", label: "Subscriptions" },
  ];

  it("returns true for exact path match", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { isNavLinkActive } = await import("../../../src/config/navigation.js");

    const link = makeLink({ to: "/feed" });
    expect(isNavLinkActive(link, "/feed", allLinks)).toBe(true);
  });

  it("returns true for prefix match", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { isNavLinkActive } = await import("../../../src/config/navigation.js");

    const link = makeLink({ to: "/feed" });
    expect(isNavLinkActive(link, "/feed/123", allLinks)).toBe(true);
  });

  it("returns false for unrelated path", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { isNavLinkActive } = await import("../../../src/config/navigation.js");

    const link = makeLink({ to: "/feed" });
    expect(isNavLinkActive(link, "/creators", allLinks)).toBe(false);
  });

  it("returns false when a more specific link claims the match", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { isNavLinkActive } = await import("../../../src/config/navigation.js");

    const settingsLink = makeLink({ to: "/settings", label: "Settings" });
    expect(isNavLinkActive(settingsLink, "/settings/subscriptions", allLinks)).toBe(false);
  });

  it("returns true for the more specific link itself", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { isNavLinkActive } = await import("../../../src/config/navigation.js");

    const subsLink = makeLink({ to: "/settings/subscriptions", label: "Subscriptions" });
    expect(isNavLinkActive(subsLink, "/settings/subscriptions", allLinks)).toBe(true);
  });

  it("returns false for external links", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { isNavLinkActive } = await import("../../../src/config/navigation.js");

    const link = makeLink({ to: "/feed", external: true });
    expect(isNavLinkActive(link, "/feed", allLinks)).toBe(false);
  });

  it("returns false for disabled links", async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => false,
    }));

    const { isNavLinkActive } = await import("../../../src/config/navigation.js");

    const link = makeLink({ to: "/feed", disabled: true });
    expect(isNavLinkActive(link, "/feed", allLinks)).toBe(false);
  });
});

describe("NAV_LINKS on the minimal launch surface", () => {
  const importMinimal = async () => {
    vi.doMock("../../../src/lib/config.js", () => ({
      DEMO_MODE: false,
      features: ALL_ON,
      isFeatureEnabled: (flag: string) => ALL_ON[flag as keyof FeatureFlags],
      isMinimalLaunchMode: () => true,
    }));
    return import("../../../src/config/navigation.js");
  };

  it("offers only the Studio inquiry and Emissions, both enabled", async () => {
    const { NAV_LINKS } = await importMinimal();

    expect(NAV_LINKS).toEqual([
      expect.objectContaining({ to: "/studio/inquire", label: "Studio Inquiry", disabled: false }),
      expect.objectContaining({ to: "/emissions", label: "Emissions", disabled: false }),
    ]);
  });

  it("drops every link whose route the minimal surface redirects home", async () => {
    const { NAV_LINKS } = await importMinimal();

    for (const label of ["Feed", "Creators", "Live", "Studio", "Merch", "About"]) {
      expect(NAV_LINKS.map((l) => l.label)).not.toContain(label);
    }
  });

  it("carries no feature flag, so no flag can disable a minimal link", async () => {
    const { NAV_LINKS } = await importMinimal();

    expect(NAV_LINKS.every((l) => l.feature === undefined)).toBe(true);
  });

  it("marks Studio Inquiry active on the inquiry form and on the Emissions page", async () => {
    const { NAV_LINKS, isNavLinkActive } = await importMinimal();
    const inquiry = NAV_LINKS.find((l) => l.label === "Studio Inquiry");
    const emissions = NAV_LINKS.find((l) => l.label === "Emissions");

    expect(inquiry).toBeDefined();
    expect(emissions).toBeDefined();
    expect(isNavLinkActive(inquiry!, "/studio/inquire", NAV_LINKS)).toBe(true);
    expect(isNavLinkActive(emissions!, "/emissions", NAV_LINKS)).toBe(true);
    expect(isNavLinkActive(inquiry!, "/", NAV_LINKS)).toBe(false);
  });

  it("does not light Studio Inquiry on the separate inquiries inbox route", async () => {
    const { NAV_LINKS, isNavLinkActive } = await importMinimal();
    const inquiry = NAV_LINKS.find((l) => l.label === "Studio Inquiry");

    // `/studio/inquiries` shares the `/studio/inquire` prefix but is not beneath it.
    expect(isNavLinkActive(inquiry!, "/studio/inquiries", NAV_LINKS)).toBe(false);
  });
});
