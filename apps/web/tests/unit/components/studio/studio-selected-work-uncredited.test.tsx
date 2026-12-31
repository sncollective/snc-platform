import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";

// ── Hoisted Mocks ──

/*
 * The featured credit is swapped for one the Studio did not record: the "Recorded at S/NC" brass
 * chip is a claim only an explicitly credited release may make, so it must never render here.
 */
vi.mock("../../../../src/components/studio/studio-page-content.js", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("../../../../src/components/studio/studio-page-content.js")
  >();
  return {
    ...actual,
    STUDIO_SELECTED_WORK: {
      ...actual.STUDIO_SELECTED_WORK,
      releases: actual.STUDIO_SELECTED_WORK.releases.map((item) => ({
        ...item,
        releaseStatus: "released" as const,
        recordedAtStudio: false,
      })),
    },
  };
});

vi.mock("@tanstack/react-router", () => createRouterMock());

// ── Import component under test (after mocks) ──

import { StudioSelectedWork } from "../../../../src/components/studio/studio-selected-work.js";

describe("StudioSelectedWork on an uncredited release", () => {
  it("withholds the brass chip and keeps every other line of the card", () => {
    render(<StudioSelectedWork />);

    expect(screen.queryByText("Recorded at S/NC")).not.toBeInTheDocument();
    expect(screen.getByText("Featured credit")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Survived By" })).toBeInTheDocument();
  });
});
