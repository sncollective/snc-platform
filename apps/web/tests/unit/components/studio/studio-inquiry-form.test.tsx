import { beforeEach, describe, expect, it, vi } from "vitest";
import type React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION } from "@snc/shared";

const { mockApiMutate } = vi.hoisted(() => ({ mockApiMutate: vi.fn() }));
vi.mock("../../../../src/lib/fetch-utils.js", () => ({ apiMutate: mockApiMutate }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string; className?: string }) => (
    <a href={to} {...props}>{children}</a>
  ),
}));

import { StudioInquiryForm } from "../../../../src/components/studio/studio-inquiry-form.js";
import formStyles from "../../../../src/styles/form.module.css";

beforeEach(() => {
  mockApiMutate.mockReset();
  mockApiMutate.mockResolvedValue({ success: true });
});

/** Required labels carry a visual asterisk after their text, so they are matched by prefix. */
const fillRequiredFields = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.type(screen.getByLabelText(/^Name/), "Jane Smith");
  await user.type(screen.getByLabelText(/^Email/), "jane@example.com");
  await user.click(screen.getByLabelText("Recording"));
};

describe("StudioInquiryForm", () => {
  it("marks required fields with a visual asterisk and leaves optional fields unmarked", async () => {
    const user = userEvent.setup();
    render(<StudioInquiryForm />);

    const requiredMarker = formStyles.requiredMarker;
    const markersIn = (label: HTMLElement): number =>
      label.querySelectorAll(`.${requiredMarker}`).length;
    const labelOf = (matcher: RegExp): HTMLLabelElement => {
      const labels = (screen.getByLabelText(matcher) as HTMLInputElement).labels;
      expect(labels).not.toBeNull();
      return labels![0]!;
    };
    expect(markersIn(labelOf(/^Name/))).toBe(1);
    expect(markersIn(labelOf(/^Email/))).toBe(1);
    expect(markersIn(screen.getByText(/^Services you're interested in/))).toBe(1);
    // Optional fields stay unmarked, and the legend explains the mark.
    expect(markersIn(screen.getByText("Band / Artist / Project Name"))).toBe(0);
    expect(markersIn(labelOf(/^Phone/))).toBe(0);
    expect(screen.getByText("Fields marked * are required.")).toBeInTheDocument();

    // The phone number becomes required, and marked, once phone or SMS contact is chosen.
    await user.selectOptions(screen.getByLabelText("Preferred contact method"), "phone");
    expect(markersIn(labelOf(/^Phone/))).toBe(1);
  });

  it("gives each required control its required semantics without duplicating it in the name", () => {
    render(<StudioInquiryForm />);

    expect(screen.getByRole("textbox", { name: "Name" })).toBeRequired();
    expect(screen.getByRole("textbox", { name: "Email" })).toBeRequired();
    expect(screen.getByRole("combobox", { name: "Preferred contact method" })).not.toBeRequired();
  });
  it("renders the three sections and the real service lineup", () => {
    render(<StudioInquiryForm />);
    expect(screen.getByRole("group", { name: "About You" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Your Project" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Free Demo & Staying in Touch" })).toBeInTheDocument();
    expect(screen.getByLabelText("Mixing")).toBeInTheDocument();
    expect(screen.getByLabelText("Mastering")).toBeInTheDocument();
    expect(screen.getByLabelText("Audio & podcast production")).toBeInTheDocument();
    expect(screen.getByLabelText("Live / field recording (audio & video)")).toBeInTheDocument();
    expect(screen.getByLabelText("Not sure yet")).toBeInTheDocument();
  });

  it("requires contact details and at least one service", async () => {
    const user = userEvent.setup();
    render(<StudioInquiryForm />);
    await user.click(screen.getByRole("button", { name: "Send Inquiry" }));
    expect(await screen.findByText("Name is required")).toBeInTheDocument();
    expect(screen.getByText("Please enter a valid email address")).toBeInTheDocument();
    expect(screen.getByText("Choose at least one service")).toBeInTheDocument();
    expect(mockApiMutate).not.toHaveBeenCalled();
  });

  it("requires a phone number only after phone or SMS contact is selected", async () => {
    const user = userEvent.setup();
    render(<StudioInquiryForm />);
    await fillRequiredFields(user);
    await user.selectOptions(screen.getByLabelText("Preferred contact method"), "sms");
    await user.click(screen.getByRole("button", { name: "Send Inquiry" }));
    expect(await screen.findByText(/Enter a phone number/)).toBeInTheDocument();
    expect(mockApiMutate).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/^Phone/), "123-4567");
    await user.click(screen.getByRole("button", { name: "Send Inquiry" }));
    await waitFor(() => expect(mockApiMutate).toHaveBeenCalledOnce());
    expect(mockApiMutate).toHaveBeenCalledWith("/api/studio/inquiries", expect.objectContaining({
      body: expect.objectContaining({ phone: "123-4567", preferredContactMethod: "sms" }),
    }));
  });

  it("hides the free-demo prompt when disabled", () => {
    render(<StudioInquiryForm freeDemoEnabled={false} />);
    expect(screen.queryByText(/record a free demo/)).not.toBeInTheDocument();
  });

  it("posts structured fields and active newsletter consent, then announces success", async () => {
    const user = userEvent.setup();
    render(<StudioInquiryForm />);
    await fillRequiredFields(user);
    await user.click(screen.getByLabelText("Mixing"));
    await user.selectOptions(screen.getByLabelText("Project format / goal"), "ep");
    const newsletter = screen.getByRole("checkbox", { name: /occasional S\/NC Studio news/ });
    expect(newsletter).toHaveAccessibleDescription(/separate confirmation email/);
    await user.click(newsletter);
    await user.click(screen.getByRole("button", { name: "Send Inquiry" }));

    await waitFor(() => expect(mockApiMutate).toHaveBeenCalledWith("/api/studio/inquiries", {
      method: "POST",
      body: expect.objectContaining({
        name: "Jane Smith",
        email: "jane@example.com",
        services: ["recording", "mixing"],
        projectType: "ep",
        newsletterOptIn: true,
        newsletterConsentTextVersion: CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION,
      }),
    }));
    expect(await screen.findByRole("status")).toHaveTextContent("Inquiry Sent");
  });

  it("announces an accessible error when submission fails", async () => {
    mockApiMutate.mockRejectedValue(new Error("Network error"));
    const user = userEvent.setup();
    render(<StudioInquiryForm />);
    await fillRequiredFields(user);
    await user.click(screen.getByRole("button", { name: "Send Inquiry" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  });
});
