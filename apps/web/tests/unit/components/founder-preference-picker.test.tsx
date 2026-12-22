import { useState } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { FounderPreference } from "@snc/shared";
import { FOUNDER_PREFERENCE_OPTIONS } from "@snc/shared";

import { FounderPreferencePicker } from "../../../src/components/subscription/founder-preference-picker.js";

const onChange = vi.fn();

interface HarnessProps {
  readonly initial: FounderPreference | null;
  readonly otherError?: string | undefined;
  readonly hint?: string | undefined;
}

/** A controlled host: the picker is only useful wired to state, as its real callers do. */
function Harness({ initial, otherError, hint }: HarnessProps) {
  const [value, setValue] = useState<FounderPreference | null>(initial);
  return (
    <FounderPreferencePicker
      id="picker"
      legend="What would you most like to see us focus on?"
      hint={hint ?? "You can change this at any time."}
      options={FOUNDER_PREFERENCE_OPTIONS}
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
      otherError={otherError}
    />
  );
}

const renderPicker = (value: FounderPreference | null, otherError?: string) =>
  render(<Harness initial={value} otherError={otherError} />);

describe("FounderPreferencePicker", () => {
  it("renders one labelled radio per config option, grouped under the legend", () => {
    renderPicker(null);

    const group = screen.getByRole("group", { name: "What would you most like to see us focus on?" });
    expect(within(group).getAllByRole("radio")).toHaveLength(FOUNDER_PREFERENCE_OPTIONS.length);
    for (const option of FOUNDER_PREFERENCE_OPTIONS) {
      expect(within(group).getByRole("radio", { name: new RegExp(option.label) })).not.toBeChecked();
    }
  });

  it("shows the hint and ties it to each radio", () => {
    renderPicker(null);

    expect(screen.getByText("You can change this at any time.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Other/ })).toHaveAccessibleDescription(
      "You can change this at any time.",
    );
  });

  it("checks the radio matching the value", () => {
    renderPicker({ option: "artists_repertoire", otherText: null });

    expect(screen.getByRole("radio", { name: /Artists & Repertoire/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /First Party Content/ })).not.toBeChecked();
  });

  it("emits the write shape with otherText cleared when a non-Other option is chosen", async () => {
    const user = userEvent.setup();
    renderPicker({ option: "other", otherText: "leftover" });

    await user.click(screen.getByRole("radio", { name: /Events and live shows/ }));

    expect(onChange).toHaveBeenCalledWith({ option: "events_live_shows", otherText: null });
  });

  it("reveals a labelled text input for Other and emits its text", async () => {
    const user = userEvent.setup();
    renderPicker(null);

    expect(screen.queryByLabelText("Tell us what you would like to see")).toBeNull();

    await user.click(screen.getByRole("radio", { name: /Other/ }));
    const input = screen.getByLabelText("Tell us what you would like to see");
    expect(input).toHaveAttribute("maxlength", "280");
    expect(onChange).toHaveBeenLastCalledWith({ option: "other", otherText: "" });

    await user.type(input, "More live sessions");
    expect(onChange).toHaveBeenLastCalledWith({ option: "other", otherText: "More live sessions" });
  });

  it("clears the Other text when switching away, so Other starts empty when re-selected", async () => {
    const user = userEvent.setup();
    renderPicker({ option: "other", otherText: "Earlier text" });

    await user.click(screen.getByRole("radio", { name: /First Party Content/ }));
    expect(onChange).toHaveBeenLastCalledWith({ option: "first_party_content", otherText: null });
    expect(screen.queryByLabelText("Tell us what you would like to see")).toBeNull();

    await user.click(screen.getByRole("radio", { name: /Other/ }));

    expect(onChange).toHaveBeenLastCalledWith({ option: "other", otherText: "" });
    expect(screen.getByLabelText("Tell us what you would like to see")).toHaveValue("");
  });

  it("shows the Other validation error and marks the input invalid", () => {
    renderPicker({ option: "other", otherText: "" }, "Tell us what you would like to see.");

    const input = screen.getByLabelText("Tell us what you would like to see");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Tell us what you would like to see.");
  });

  it("disables every control when disabled", () => {
    render(
      <FounderPreferencePicker
        id="picker"
        legend="Pick one"
        options={FOUNDER_PREFERENCE_OPTIONS}
        value={{ option: "other", otherText: "text" }}
        onChange={onChange}
        disabled
      />,
    );

    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
    expect(screen.getByLabelText("Tell us what you would like to see")).toBeDisabled();
  });
});
