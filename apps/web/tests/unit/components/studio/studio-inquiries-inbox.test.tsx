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
  it("renders every date in a fixed timezone and locale, so server and browser markup match", () => {
    const read = (): { list: string | null; submitted: string | null; notified: string | null } => {
      const { container, unmount } = renderInbox();
      const text = container.textContent ?? "";
      const submitted = /Submitted(\w{3} \d{1,2}, \d{4}, \d{1,2}:\d{2} [AP]M)/.exec(text)?.[1] ?? null;
      const notified = /Studio notified (.+?)\./.exec(text)?.[1] ?? null;
      const list = container.querySelector("li button > span:last-child")?.textContent ?? null;
      unmount();
      return { list, submitted, notified };
    };

    const originalTz = process.env.TZ;
    try {
      process.env.TZ = "UTC";
      const utc = read();
      process.env.TZ = "America/Denver";
      const denver = read();
      process.env.TZ = "Australia/Brisbane";
      const brisbane = read();

      expect(utc).toEqual(denver);
      expect(utc).toEqual(brisbane);
      // Midnight UTC on the 17th is the evening of the 16th in Colorado: shown as the studio's wall clock.
      expect(utc.submitted).toBe("Dec 16, 2026, 5:00 PM");
      expect(utc.list).toBe("Dec 17, 2026");
    } finally {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    }
  });

  it("shows when the studio notification was marked sent, in the studio's wall-clock time", () => {
    renderInbox({
      initialSelected: { ...inquiry, notifiedAt: "2026-12-17T15:30:00.000Z" },
    });

    expect(screen.getByText(/Studio notified Dec 17, 2026, 8:30 AM\./)).toBeInTheDocument();
  });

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

  it("uses role='group' on the filter bar and updates visible rows when loader props change", () => {
    const contacted: StudioInquiryRecord = {
      ...inquiry,
      id: "99a0f121-22c2-437e-8a6d-2f93e7a4b5d1",
      name: "Alex Rivera",
      status: "contacted",
    };
    const { rerender } = renderInbox({ initialSelected: null });
    expect(screen.getByRole("group", { name: "Filter inquiries by status" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Jane Smith/ })).toBeInTheDocument();

    rerender(
      <StudioInquiriesInbox
        initialItems={[contacted]}
        initialNextCursor={null}
        initialSelected={null}
        selectedNotFound={false}
        statusFilter="contacted"
        onSelect={vi.fn()}
        onFilter={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: /Jane Smith/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Alex Rivera/ })).toBeInTheDocument();
  });

  it("loads additional pages via Load more and preserves them when selecting another row", async () => {
    const secondPageItem: StudioInquiryRecord = {
      ...inquiry,
      id: "1c895b4e-8f42-4fd9-a8d4-05b1c5f9e0a1",
      name: "Samira Patel",
      bandOrProjectName: "Echo Valley",
    };
    mockApiGet.mockResolvedValue({ items: [secondPageItem], nextCursor: null });
    const onSelect = vi.fn();
    const user = userEvent.setup();
    const { rerender } = renderInbox({
      initialNextCursor: "cursor-page-2",
      initialSelected: null,
      statusFilter: "new",
      onSelect,
    });

    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(mockApiGet).toHaveBeenCalledWith("/api/studio/inquiries", {
      limit: 25,
      cursor: "cursor-page-2",
      status: "new",
    });
    expect(await screen.findByRole("button", { name: /Samira Patel/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Samira Patel/ }));
    expect(onSelect).toHaveBeenCalledWith(secondPageItem.id);

    rerender(
      <StudioInquiriesInbox
        initialItems={[inquiry]}
        initialNextCursor="cursor-page-2"
        initialSelected={secondPageItem}
        selectedNotFound={false}
        statusFilter="new"
        onSelect={onSelect}
        onFilter={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: /Samira Patel/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Samira Patel" })).toBeInTheDocument();
  });
});
