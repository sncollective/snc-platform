import { describe, it, expect } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { STUDIO_GEAR_LIST } from "../../../../src/components/studio/studio-page-content.js";
import { StudioEquipment } from "../../../../src/components/studio/studio-equipment.js";

const categoryTrigger = (name: string): HTMLElement =>
  screen.getByRole("button", { name: new RegExp(`^${name}`) });

describe("StudioEquipment", () => {
  it("renders the Gear List heading with one collapsible trigger per category", () => {
    render(<StudioEquipment />);

    expect(
      screen.getByRole("heading", { level: 2, name: STUDIO_GEAR_LIST.heading }),
    ).toBeInTheDocument();
    const triggers = screen.getAllByRole("button", { expanded: true })
      .concat(screen.getAllByRole("button", { expanded: false }));
    expect(triggers).toHaveLength(STUDIO_GEAR_LIST.groups.length);
    for (const group of STUDIO_GEAR_LIST.groups) {
      expect(screen.getByRole("heading", { level: 3, name: new RegExp(group.name) })).toBeInTheDocument();
      expect(categoryTrigger(group.name)).toHaveTextContent(
        `${group.items.length} ${group.items.length === 1 ? "item" : "items"}`,
      );
    }
  });

  it("opens the first two categories by default and keeps the rest collapsed", () => {
    render(<StudioEquipment />);

    const [first, second, , , , last] = STUDIO_GEAR_LIST.groups;
    expect(categoryTrigger(first?.name ?? "")).toHaveAttribute("aria-expanded", "true");
    expect(categoryTrigger(second?.name ?? "")).toHaveAttribute("aria-expanded", "true");
    expect(categoryTrigger(last?.name ?? "")).toHaveAttribute("aria-expanded", "false");

    expect(screen.getByText(first?.items[0] ?? "")).toBeVisible();
    expect(screen.getByText(second?.items[0] ?? "")).toBeVisible();
    expect(screen.getByText(last?.items[0] ?? "")).not.toBeVisible();
  });

  it("expands a collapsed category on click and collapses it again", async () => {
    const user = userEvent.setup();
    render(<StudioEquipment />);

    const closed = STUDIO_GEAR_LIST.groups.at(-1);
    const trigger = categoryTrigger(closed?.name ?? "");
    const item = screen.getByText(closed?.items[0] ?? "");
    expect(item).not.toBeVisible();

    await user.click(trigger);
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "true"));
    expect(item).toBeVisible();
    expect(trigger).toHaveAttribute("aria-controls", item.closest("[data-scope='collapsible']")?.id);

    await user.click(trigger);
    await waitFor(() => expect(trigger).toHaveAttribute("aria-expanded", "false"));
    expect(item).not.toBeVisible();
  });

  it("ties each trigger to its own content region", () => {
    render(<StudioEquipment />);

    const contentIds = STUDIO_GEAR_LIST.groups.map((group) =>
      categoryTrigger(group.name).getAttribute("aria-controls"),
    );
    expect(new Set(contentIds).size).toBe(STUDIO_GEAR_LIST.groups.length);
    for (const id of contentIds) {
      expect(id && document.getElementById(id)).not.toBeNull();
    }
  });

  it("drops the stale venue and PA lighting entries", () => {
    render(<StudioEquipment />);

    expect(screen.queryByText("PA system")).not.toBeInTheDocument();
    expect(screen.queryByText("Stage monitors")).not.toBeInTheDocument();
    expect(screen.queryByText("Basic lighting rig")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "PA & Live" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Equipment" })).not.toBeInTheDocument();
  });

  it("nests every item list inside its category heading's group", () => {
    const { container } = render(<StudioEquipment />);

    const groups = container.querySelectorAll("section > ul > li");
    expect(groups).toHaveLength(STUDIO_GEAR_LIST.groups.length);
    const microphones = screen.getByRole("heading", { level: 3, name: /Microphones/ }).closest("li");
    expect(microphones).not.toBeNull();
    expect(within(microphones as HTMLElement).getAllByRole("listitem")).toHaveLength(
      STUDIO_GEAR_LIST.groups[0]?.items.length ?? 0,
    );
  });
});
