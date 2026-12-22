import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { makeMockCreatorListItem } from "../../../helpers/creator-fixtures.js";
import { createRouterMock } from "../../../helpers/router-mock.js";

// ── Hoisted Mocks ──

vi.mock("@tanstack/react-router", () => createRouterMock());

// ── Import component under test (after mocks) ──

import {
  FeaturedCreators,
  sortCreatorsByPublishedWork,
} from "../../../../src/components/landing/featured-creators.js";

// ── Tests ──

describe("FeaturedCreators", () => {
  it("renders section heading 'Creators'", () => {
    render(
      <FeaturedCreators creators={[makeMockCreatorListItem()]} />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Creators" }),
    ).toBeInTheDocument();
  });

  it("renders creator cards from passed data", () => {
    const creators = [
      makeMockCreatorListItem({ id: "u1", displayName: "Alice" }),
      makeMockCreatorListItem({ id: "u2", displayName: "Bob" }),
      makeMockCreatorListItem({ id: "u3", displayName: "Carol" }),
    ];

    render(<FeaturedCreators creators={creators} />);

    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByText("Carol")).toBeInTheDocument();
  });

  it("scroll container has role='region' and aria-label", () => {
    render(
      <FeaturedCreators creators={[makeMockCreatorListItem()]} />,
    );

    const region = screen.getByRole("region", {
      name: "Creators",
    });
    expect(region).toBeInTheDocument();
  });

  it("leads with creators that have published work, keeping the API order among equals", () => {
    const creators = [
      makeMockCreatorListItem({ id: "empty", displayName: "New Here", contentCount: 0 }),
      makeMockCreatorListItem({ id: "few", displayName: "Few Posts", contentCount: 2 }),
      makeMockCreatorListItem({ id: "also-empty", displayName: "Also New", contentCount: 0 }),
      makeMockCreatorListItem({ id: "many", displayName: "Many Posts", contentCount: 9 }),
      makeMockCreatorListItem({ id: "also-few", displayName: "Also Few", contentCount: 2 }),
    ];
    render(<FeaturedCreators creators={creators} />);

    const names = screen
      .getAllByRole("heading", { level: 3 })
      .map((heading) => heading.textContent);
    expect(names).toEqual(["Many Posts", "Few Posts", "Also Few", "New Here", "Also New"]);
    // The input is left as given; the sorted copy is what the section renders.
    expect(creators[0]?.id).toBe("empty");
    expect(sortCreatorsByPublishedWork([{ contentCount: 1 }, { contentCount: 3 }])).toEqual([
      { contentCount: 3 },
      { contentCount: 1 },
    ]);
  });

  it("shows empty message when creators array is empty", () => {
    render(<FeaturedCreators creators={[]} />);

    expect(screen.getByText(/No creators listed yet/)).toBeInTheDocument();
  });
});
