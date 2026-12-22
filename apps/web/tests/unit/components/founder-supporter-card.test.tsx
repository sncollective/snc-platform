import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  makeMockFounderContribution,
  makeMockFounderMe,
} from "../../helpers/founder-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";

import {
  FounderSummary,
  FounderSupporterCard,
} from "../../../src/components/subscription/founder-supporter-card.js";

vi.mock("@tanstack/react-router", () => createRouterMock());

const onSave = vi.fn();

const renderCard = (overrides: Partial<Parameters<typeof FounderSupporterCard>[0]["me"]> = {}) =>
  render(<FounderSupporterCard me={makeMockFounderMe(overrides)} onSave={onSave} />);

const saveButton = (): HTMLButtonElement => screen.getByRole("button", { name: /save preference/i });

describe("FounderSupporterCard", () => {
  beforeEach(() => {
    onSave.mockReset();
  });

  it("renders the heading, badge and join date", () => {
    renderCard();

    expect(screen.getByRole("heading", { level: 2, name: "Founder Supporter" })).toBeInTheDocument();
    expect(screen.getByText("Founder")).toBeInTheDocument();
    expect(screen.getByText(/Founder since Dec 1, 2026/)).toBeInTheDocument();
  });

  it("states that the preference can change at any time", () => {
    renderCard();

    expect(screen.getByText("You can change this at any time.")).toBeInTheDocument();
  });

  it("checks the radio for the stored preference", () => {
    renderCard({ preference: { option: "artists_repertoire", otherText: null, isListed: true } });

    expect(screen.getByRole("radio", { name: /Artists & Repertoire/ })).toBeChecked();
  });

  it("checks the Other radio and shows its stored text", () => {
    renderCard({ preference: { option: "other", otherText: "More live sessions", isListed: true } });

    expect(screen.getByRole("radio", { name: /Other/ })).toBeChecked();
    expect(screen.getByLabelText("Tell us what you would like to see")).toHaveValue("More live sessions");
  });

  it("selects no radio and shows a calm note when the stored key is no longer offered", () => {
    renderCard({ preference: { option: "retired_option", otherText: null, isListed: false } });

    for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent(
      /Your earlier preference is an option we no longer offer/,
    );
    expect(saveButton()).toBeDisabled();
  });

  it("disables Save until a preference is chosen when none is stored", async () => {
    renderCard({ preference: null });
    expect(saveButton()).toBeDisabled();

    await userEvent.setup().click(screen.getByRole("radio", { name: /Events and live shows/ }));
    expect(saveButton()).toBeEnabled();
  });

  it("saves the write shape and confirms", async () => {
    const user = userEvent.setup();
    onSave.mockResolvedValue({ option: "creator_services", otherText: null, isListed: true });
    renderCard();

    await user.click(screen.getByRole("radio", { name: /Creator & professional services/ }));
    await user.click(saveButton());

    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ option: "creator_services", otherText: null }));
    expect(await screen.findByText("Preference saved.")).toHaveAttribute("role", "status");
    // The stored preference now follows the save, so the note about a retired key would clear.
    expect(screen.getByRole("radio", { name: /Creator & professional services/ })).toBeChecked();
  });

  it("adopts exactly what the server stored after a save", async () => {
    const user = userEvent.setup();
    onSave.mockResolvedValue({ option: "other", otherText: "Trimmed by the server", isListed: true });
    renderCard();

    await user.click(screen.getByRole("radio", { name: /Other/ }));
    await user.type(screen.getByLabelText("Tell us what you would like to see"), "  Trimmed by the server  ");
    await user.click(saveButton());

    expect(await screen.findByText("Preference saved.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tell us what you would like to see")).toHaveValue("Trimmed by the server");
  });

  it("clears the retired-key note once a new preference is saved", async () => {
    const user = userEvent.setup();
    onSave.mockResolvedValue({ option: "first_party_content", otherText: null, isListed: true });
    const { rerender } = render(
      <FounderSupporterCard
        me={makeMockFounderMe({ preference: { option: "retired_option", otherText: null, isListed: false } })}
        onSave={onSave}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/no longer offer/);

    await user.click(screen.getByRole("radio", { name: /First Party Content/ }));
    await user.click(saveButton());
    expect(await screen.findByText("Preference saved.")).toBeInTheDocument();

    // The parent replaces `me` with the stored preference; the note goes with it.
    rerender(
      <FounderSupporterCard
        me={makeMockFounderMe({ preference: { option: "first_party_content", otherText: null, isListed: true } })}
        onSave={onSave}
      />,
    );
    expect(screen.queryByText(/no longer offer/)).toBeNull();
  });

  it("normalises Other text to null when a non-Other option is saved", async () => {
    const user = userEvent.setup();
    onSave.mockResolvedValue({ option: "first_party_content", otherText: null, isListed: true });
    renderCard({ preference: { option: "other", otherText: "More live sessions", isListed: true } });

    await user.click(screen.getByRole("radio", { name: /First Party Content/ }));
    await user.click(saveButton());

    await waitFor(() =>
      expect(onSave).toHaveBeenCalledWith({ option: "first_party_content", otherText: null }),
    );
  });

  it("refuses to save an Other choice with blank text", async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(screen.getByRole("radio", { name: /Other/ }));
    await user.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Tell us what you would like to see.");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows the API error when the save fails", async () => {
    const user = userEvent.setup();
    onSave.mockRejectedValue(new Error("Only Founder supporters can update this preference"));
    renderCard();

    await user.click(screen.getByRole("radio", { name: /First Party Content/ }));
    await user.click(saveButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Only Founder supporters can update this preference",
    );
    expect(screen.queryByText("Preference saved.")).toBeNull();
  });

  it("lists the contribution history with amount, cadence, status and date", () => {
    renderCard({
      contributions: [
        makeMockFounderContribution({ id: "c1", cadence: "monthly", amountCents: 1000, status: "active" }),
        makeMockFounderContribution({
          id: "c2",
          cadence: "one_time",
          amountCents: 2500,
          status: "completed",
          createdAt: "2026-12-21T12:00:00.000Z",
        }),
      ],
    });

    const history = screen.getByRole("heading", { level: 3, name: "Your contributions" }).closest("div");
    expect(history).not.toBeNull();
    const items = within(history as HTMLElement).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("$10.00");
    expect(items[0]).toHaveTextContent("Monthly");
    expect(items[0]).toHaveTextContent("Active");
    expect(items[1]).toHaveTextContent("$25.00");
    expect(items[1]).toHaveTextContent("One-time");
    expect(items[1]).toHaveTextContent("Completed");
    expect(items[1]).toHaveTextContent("Dec 21, 2026");
  });

  it("shows an empty history message when nothing is recorded", () => {
    renderCard({ contributions: [] });

    expect(screen.getByText("No contributions recorded yet.")).toBeInTheDocument();
  });
});

describe("FounderSummary", () => {
  it("shows the badge, the join date and a link to edit the preference", () => {
    render(<FounderSummary founderSince="2026-12-01T12:00:00.000Z" />);

    expect(screen.getByText("Founder")).toBeInTheDocument();
    expect(screen.getByText(/Founder since Dec 1, 2026/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /view or change your preference/i })).toHaveAttribute(
      "href",
      "/settings/subscriptions",
    );
  });

  it("falls back to the status word when no join date is known", () => {
    render(<FounderSummary founderSince={null} />);

    expect(screen.getByText("Founder Supporter")).toBeInTheDocument();
  });
});
