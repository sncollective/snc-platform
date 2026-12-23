import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { makeMockFeedItem } from "../../../helpers/content-fixtures.js";
import { createRouterMock } from "../../../helpers/router-mock.js";

// ── Hoisted Mocks ──

vi.mock("@tanstack/react-router", () => createRouterMock());

// ── Import component under test (after mocks) ──

import { RecentContent } from "../../../../src/components/landing/recent-content.js";

// ── Tests ──

describe("RecentContent", () => {
  it("renders section heading 'Fresh Drops'", () => {
    render(<RecentContent items={[makeMockFeedItem()]} />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Fresh Drops" }),
    ).toBeInTheDocument();
  });

  it("renders content cards from passed data", () => {
    const items = [
      makeMockFeedItem({ id: "c1", title: "First Post" }),
      makeMockFeedItem({ id: "c2", title: "Second Post" }),
      makeMockFeedItem({ id: "c3", title: "Third Post" }),
    ];

    render(<RecentContent items={items} />);

    expect(screen.getByText("First Post")).toBeInTheDocument();
    expect(screen.getByText("Second Post")).toBeInTheDocument();
    expect(screen.getByText("Third Post")).toBeInTheDocument();
  });

  it("maps content voices while keeping written items parent-neutral", () => {
    render(
      <RecentContent
        items={[
          makeMockFeedItem({ id: "video", title: "Video Item", type: "video" }),
          makeMockFeedItem({ id: "written", title: "Written Item", type: "written" }),
        ]}
      />,
    );

    expect(screen.getByText("Video Item").closest("a")).toHaveAttribute("data-item-voice", "tv");
    expect(screen.getByText("Written Item").closest("a")).toHaveAttribute(
      "data-item-voice",
      "parent",
    );
    expect(screen.getByText("Written Item").closest("a")?.getAttribute("style")).toBeNull();
  });

  it("renders 'View all content' link with href to /feed", () => {
    render(<RecentContent items={[makeMockFeedItem()]} />);

    const link = screen.getByRole("link", { name: /view all content/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", "/feed");
  });

  it("renders nothing when no content is published", () => {
    // A landing section with nothing to show is omitted, not left as an empty box.
    const { container } = render(<RecentContent items={[]} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("heading", { name: "Fresh Drops" })).toBeNull();
  });

  it("keeps the supporting row to four cards under the featured one", () => {
    const items = Array.from({ length: 7 }, (_, index) =>
      makeMockFeedItem({ id: `c${index}`, title: `Item ${index}` }),
    );

    render(<RecentContent items={items} />);

    expect(screen.getByText("Item 0")).toBeInTheDocument();
    for (const title of ["Item 1", "Item 2", "Item 3", "Item 4"]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    expect(screen.queryByText("Item 5")).toBeNull();
    expect(screen.queryByText("Item 6")).toBeNull();
  });

  it("renders first item in hero slot and rest in grid", () => {
    const items = [
      makeMockFeedItem({ id: "c1", title: "Hero Item" }),
      makeMockFeedItem({ id: "c2", title: "Grid Item One" }),
      makeMockFeedItem({ id: "c3", title: "Grid Item Two" }),
    ];

    render(<RecentContent items={items} />);

    expect(screen.getByText("Hero Item")).toBeInTheDocument();
    expect(screen.getByText("Grid Item One")).toBeInTheDocument();
    expect(screen.getByText("Grid Item Two")).toBeInTheDocument();
  });

  it("renders a lone item as the featured card with no supporting row", () => {
    const { container } = render(
      <RecentContent items={[makeMockFeedItem({ id: "c1", title: "Only Item" })]} />,
    );

    expect(screen.getByText("Only Item")).toBeInTheDocument();
    expect(container.querySelector(".content-grid")).toBeNull();
    expect(screen.getByRole("link", { name: /view all content/i })).toHaveAttribute("href", "/feed");
  });
});
