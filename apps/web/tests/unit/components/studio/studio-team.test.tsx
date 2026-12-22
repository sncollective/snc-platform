import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { createRouterMock } from "../../../helpers/router-mock.js";
import { STUDIO_TEAM } from "../../../../src/components/studio/studio-page-content.js";
import { StudioTeam } from "../../../../src/components/studio/studio-team.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

describe("StudioTeam", () => {
  it("names the three studio members with their roles", () => {
    render(<StudioTeam />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_TEAM.heading }),
    ).toBeInTheDocument();
    const members = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(members.map((member) => within(member).getByRole("heading", { level: 3 }).textContent)).toEqual([
      "Doug Wooldridge",
      "Madeline Cook",
      "Kevin Cook",
    ]);
    expect(screen.getByText("Lead Engineer")).toBeInTheDocument();
    expect(screen.getByText("Studio Manager")).toBeInTheDocument();
    expect(screen.getByText("Executive Producer, Video & Photography")).toBeInTheDocument();
  });

  it("gives Madeline a direct booking email and nobody else a contact link", () => {
    render(<StudioTeam />);

    const email = screen.getByRole("link", { name: "booking@s-nc.org" });
    expect(email).toHaveAttribute("href", "mailto:booking@s-nc.org");
    expect(email.closest("li")).toHaveTextContent("Madeline Cook");
    expect(screen.getAllByRole("link", { name: /@s-nc\.org/ })).toHaveLength(1);
  });

  it("links to the full cooperative on About", () => {
    render(<StudioTeam />);

    expect(screen.getByRole("link", { name: "Meet the full cooperative on About" })).toHaveAttribute(
      "href",
      "/about",
    );
  });
});
