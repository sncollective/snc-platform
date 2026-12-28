import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";

// ── Hoisted Mocks ──

/**
 * A stand-in for the router's `Link` that records what it is handed: how the nav item marks a
 * disabled link is a property of what it passes down, not of what the router renders.
 */
const { linkRenders, RecordingLink } = vi.hoisted(() => {
  const linkRenders: Record<string, unknown>[] = [];
  const RecordingLink = (props: Record<string, unknown>): null => {
    linkRenders.push(props);
    return null;
  };
  return { linkRenders, RecordingLink };
});

vi.mock("@tanstack/react-router", () => createRouterMock({ extras: { Link: RecordingLink } }));

// ── Component under test ──

import { NavLinkItem } from "../../../../src/components/layout/nav-link-item.js";

// ── Fixtures ──

const NO_ROLES: readonly never[] = [];

const CLASSES = {
  linkClass: "nav-link",
  activeClass: "nav-link-active",
  disabledClass: "nav-link-disabled",
} as const;

// ── Lifecycle ──

beforeEach(() => {
  linkRenders.length = 0;
});

// ── Tests ──

describe("NavLinkItem disabled state", () => {
  it("hands the router its disabled flag for a link whose feature is off", () => {
    render(
      <NavLinkItem
        link={{ to: "/merch", label: "Merch", disabled: true }}
        currentPath="/"
        effectiveRoles={NO_ROLES}
        {...CLASSES}
      />,
    );

    expect(linkRenders).toHaveLength(1);
    expect(linkRenders[0]).toMatchObject({ to: "/merch", disabled: true });
    expect(linkRenders[0]?.["className"]).toBe("nav-link nav-link-disabled");
  });

  it("leaves an enabled link alone", () => {
    render(
      <NavLinkItem
        link={{ to: "/about", label: "About" }}
        currentPath="/"
        effectiveRoles={NO_ROLES}
        {...CLASSES}
      />,
    );

    expect(linkRenders).toHaveLength(1);
    expect(linkRenders[0]).toMatchObject({ to: "/about", disabled: false });
  });

  it("keeps the label of a disabled link, so its name still reads", () => {
    render(
      <NavLinkItem
        link={{ to: "/merch", label: "Merch", disabled: true }}
        currentPath="/"
        effectiveRoles={NO_ROLES}
        {...CLASSES}
      />,
    );

    expect(linkRenders[0]?.["children"]).toEqual(expect.arrayContaining(["Merch"]));
  });

  it("marks a disabled external link the same way: a named link with no address to follow", () => {
    render(
      <NavLinkItem
        link={{ to: "https://example.com/shop", label: "Shop", external: true, disabled: true }}
        currentPath="/"
        effectiveRoles={NO_ROLES}
        {...CLASSES}
      />,
    );

    const link = screen.getByRole("link", { name: "Shop" });
    expect(link).toHaveAttribute("aria-disabled", "true");
    expect(link).not.toHaveAttribute("href");
    expect(link).toHaveClass("nav-link-disabled");
  });

  it("keeps an enabled external link addressable", () => {
    render(
      <NavLinkItem
        link={{ to: "https://example.com/shop", label: "Shop", external: true }}
        currentPath="/"
        effectiveRoles={NO_ROLES}
        {...CLASSES}
      />,
    );

    const link = screen.getByRole("link", { name: "Shop" });
    expect(link).toHaveAttribute("href", "https://example.com/shop");
    expect(link).not.toHaveAttribute("aria-disabled");
  });
});
