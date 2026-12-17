import { beforeEach, describe, expect, it, vi } from "vitest";
import type React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { StudioInquiryRecord } from "@snc/shared";

const { mockApiGet, mockApiMutate } = vi.hoisted(() => ({ mockApiGet: vi.fn(), mockApiMutate: vi.fn() }));
vi.mock("../../../../src/lib/fetch-utils.js", () => ({ apiGet: mockApiGet, apiMutate: mockApiMutate }));

import { StudioInquiriesInbox } from "../../../../src/components/studio/studio-inquiries-inbox.js";

const inquiry: StudioInquiryRecord = {
  id: "4b33c184-5965-4e3e-b06c-f7db0ebca848",
  name: "Jane Smith",
  bandOrProjectName: "The Example Band",
  email: "jane@example.com",
  phone: "123-4567",
  preferredContactMethod: "email",
  musicLinks: "https://example.com/music javascript:alert(1)",
  background: null,
  services: ["recording"],
  projectType: "single",
  projectDetails: "A debut single",
  availability: null,
  budgetRange: null,
  demoInterest: null,
  referralSource: null,
  newsletterOptIn: false,
  newsletterConsentTextVersion: null,
  newsletterPolicyVersion: null,
  status: "new",
  internalNotes: "Initial note",
  notifiedAt: null,
  updatedBy: null,
  createdAt: "2026-12-17T00:00:00.000Z",
  updatedAt: "2026-12-17T00:00:00.000Z",
};

const renderInbox = (overrides: Partial<React.ComponentProps<typeof StudioInquiriesInbox>> = {}) => render(
  <StudioInquiriesInbox
    initialItems={[inquiry]}
    initialNextCursor={null}
    initialSelected={inquiry}
    selectedNotFound={false}
    statusFilter={undefined}
    onSelect={vi.fn()}
    onFilter={vi.fn()}
    {...overrides}
  />,
);

beforeEach(() => {
  mockApiGet.mockReset();
  mockApiMutate.mockReset();
});

describe("StudioInquiriesInbox", () => {
  it("filters by triage status", async () => {
    const onFilter = vi.fn();
    const user = userEvent.setup();
    renderInbox({ onFilter });
    await user.click(screen.getByRole("button", { name: "Contacted" }));
    expect(onFilter).toHaveBeenCalledWith("contacted");
  });

  it("shows deep-linked detail, a missing-notification indicator, and safe music links", () => {
    renderInbox();
    expect(screen.getByRole("heading", { name: "Jane Smith" })).toBeInTheDocument();
    expect(screen.getByText(/has not been marked as sent/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://example.com/music" })).toHaveAttribute("href", "https://example.com/music");
    const unsafe = screen.getByText("javascript:alert(1)");
    expect(unsafe.tagName).not.toBe("A");
    expect(screen.queryByRole("link", { name: "javascript:alert(1)" })).not.toBeInTheDocument();
  });

  it("saves status and internal notes through PATCH", async () => {
    mockApiMutate.mockResolvedValue({ inquiry: { ...inquiry, status: "contacted", internalNotes: "Called" } });
    const user = userEvent.setup();
    renderInbox();
    await user.selectOptions(screen.getByLabelText("Status"), "contacted");
    const notes = screen.getByLabelText("Internal follow-up notes");
    await user.clear(notes);
    await user.type(notes, "Called");
    await user.click(screen.getByRole("button", { name: "Save triage" }));
    await waitFor(() => expect(mockApiMutate).toHaveBeenCalledWith(`/api/studio/inquiries/${inquiry.id}`, {
      method: "PATCH",
      body: { status: "contacted", internalNotes: "Called" },
    }));
    expect(await screen.findByRole("status")).toHaveTextContent("Triage saved.");
  });

  it("keeps the list usable when a deep-linked inquiry is missing", () => {
    renderInbox({ initialSelected: null, selectedNotFound: true });
    expect(screen.getByRole("alert")).toHaveTextContent("Inquiry not found");
    expect(screen.getByRole("button", { name: /Jane Smith/ })).toBeInTheDocument();
  });
});
