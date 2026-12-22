import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";

import { STUDIO_SESSION_STEPS } from "../../../../src/components/studio/studio-page-content.js";
import { StudioSessionSteps } from "../../../../src/components/studio/studio-session-steps.js";

describe("StudioSessionSteps", () => {
  it("renders an ordered three-step strip from inquiry to delivery", () => {
    render(<StudioSessionSteps />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_SESSION_STEPS.heading }),
    ).toBeInTheDocument();

    const list = screen.getByRole("list");
    const steps = within(list).getAllByRole("listitem");
    expect(steps).toHaveLength(3);

    const titles = steps.map((step) => within(step).getByRole("heading", { level: 3 }).textContent);
    expect(titles).toEqual([
      "Share your project & intro call with Madeline",
      "Studio walkthrough & session prep",
      "Tracking, mixing, and delivery",
    ]);
  });

  it("describes each step in a sentence", () => {
    render(<StudioSessionSteps />);

    for (const step of STUDIO_SESSION_STEPS.steps) {
      expect(screen.getByText(step.text)).toBeInTheDocument();
    }
    expect(screen.getByText(/set up an intro call/)).toBeInTheDocument();
    expect(screen.getByText(/walkthrough of the space/)).toBeInTheDocument();
    expect(screen.getByText(/release-ready masters/)).toBeInTheDocument();
    expect(screen.getByText(/Madeline, our Studio Manager/)).toBeInTheDocument();
    expect(screen.getByText(/Doug at the desk/)).toBeInTheDocument();
  });

  it("keeps the step numbers presentational so the ordered list carries the sequence", () => {
    const { container } = render(<StudioSessionSteps />);

    const numbers = [...container.querySelectorAll('span[aria-hidden="true"]')].map(
      (node) => node.textContent,
    );
    expect(numbers).toEqual(["1", "2", "3"]);
  });
});
