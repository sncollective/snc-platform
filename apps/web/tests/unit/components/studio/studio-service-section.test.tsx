import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import { StudioServiceSection } from "../../../../src/components/studio/studio-service-section.js";

describe("StudioServiceSection", () => {
  it("renders the recording section with correct label", () => {
    render(<StudioServiceSection service="recording" />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Recording, Mixing & Mastering" }),
    ).toBeInTheDocument();
  });

  it("renders the podcast section with correct label", () => {
    render(<StudioServiceSection service="podcast" />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Audio & Podcast Production" }),
    ).toBeInTheDocument();
  });

  it("renders the live-field section with correct label", () => {
    render(<StudioServiceSection service="live-field" />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Live & Field Recording" }),
    ).toBeInTheDocument();
  });

  it("renders description text for the recording section", () => {
    render(<StudioServiceSection service="recording" />);

    expect(
      screen.getByText(/acoustically treated live room/i),
    ).toBeInTheDocument();
  });

  it("renders feature list items for the recording section", () => {
    render(<StudioServiceSection service="recording" />);

    expect(screen.getByText("Multi-track recording")).toBeInTheDocument();
    expect(screen.getByText("Basic mixing included")).toBeInTheDocument();
  });

  it("renders rate range for the recording section", () => {
    render(<StudioServiceSection service="recording" />);

    expect(screen.getByText("From $30/hr")).toBeInTheDocument();
  });

  it("renders rate range for the live-field section", () => {
    render(<StudioServiceSection service="live-field" />);

    expect(screen.getByText("Custom quote")).toBeInTheDocument();
  });

  it("section has the correct id anchor", () => {
    const { container } = render(<StudioServiceSection service="recording" />);

    const section = container.querySelector("section");
    expect(section?.id).toBe("service-recording");
  });
});
