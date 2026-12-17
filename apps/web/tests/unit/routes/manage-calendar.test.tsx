import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { makeMockCalendarEvent } from "../../helpers/calendar-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockUseLoaderData,
  mockFetchCreatorEvents,
  mockDeleteCreatorEvent,
  mockToggleCreatorEventComplete,
  mockIsFeatureEnabled,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockFetchCreatorEvents: vi.fn(),
  mockDeleteCreatorEvent: vi.fn(),
  mockToggleCreatorEventComplete: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    getRouteApi: () => ({
      useLoaderData: mockUseLoaderData,
      useParams: () => ({}),
      useRouteContext: () => ({}),
    }),
  }),
);

vi.mock("../../../src/lib/calendar.js", () => ({
  fetchCreatorEvents: mockFetchCreatorEvents,
  deleteCreatorEvent: mockDeleteCreatorEvent,
  toggleCreatorEventComplete: mockToggleCreatorEventComplete,
  fetchEventTypes: vi.fn().mockResolvedValue({ items: [] }),
}));

vi.mock("../../../src/lib/project.js", () => ({
  fetchProjects: vi.fn().mockResolvedValue({ items: [] }),
}));

vi.mock("../../../src/lib/bandsintown.js", () => ({
  fetchBandsintownConfig: vi.fn().mockResolvedValue({
    connected: false,
    artistIdentifier: null,
    artistDisplayName: null,
    artistUrl: null,
    apiKeyConfigured: false,
    platformFallbackAvailable: false,
    lastSyncedAt: null,
    lastSyncStatus: "pending",
    lastSyncError: null,
    upcomingCount: 0,
  }),
  saveBandsintownConfig: vi.fn(),
  syncBandsintown: vi.fn(),
  disconnectBandsintown: vi.fn(),
}));

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  isFeatureEnabled: mockIsFeatureEnabled,
}));

vi.mock("../../../src/components/calendar/event-form.js", () => ({
  EventForm: ({
    creatorId,
    onCancel,
  }: {
    creatorId: string;
    onCancel: () => void;
  }) => (
    <div data-testid="event-form" data-creator-id={creatorId}>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </div>
  ),
}));

vi.mock("../../../src/components/calendar/calendar-grid.js", () => ({
  CalendarGrid: ({ events }: { events: unknown[] }) => (
    <div data-testid="calendar-grid" data-count={events.length} />
  ),
}));

vi.mock("../../../src/components/calendar/timeline-view.js", () => ({
  TimelineView: ({
    onToggleComplete,
  }: {
    onToggleComplete?: (id: string) => void;
  }) => (
    <div data-testid="timeline-view">
      <button
        type="button"
        data-testid="timeline-toggle"
        onClick={() => onToggleComplete?.("evt-task-1")}
      >
        Toggle task
      </button>
    </div>
  ),
}));

vi.mock("../../../src/components/calendar/view-toggle.js", () => ({
  ViewToggle: ({ onViewChange }: { onViewChange: (v: string) => void }) => (
    <div data-testid="view-toggle">
      <button type="button" onClick={() => onViewChange("month")}>Month</button>
      <button type="button" onClick={() => onViewChange("timeline")}>Timeline</button>
    </div>
  ),
}));

vi.mock("../../../src/styles/detail-section.module.css", () => ({
  default: { section: "section", sectionHeading: "sectionHeading" },
}));

vi.mock(
  "../../../src/routes/creators/$creatorId/manage/calendar-manage.module.css",
  () => ({
    default: {
      calendarManage: "calendarManage",
      headerRow: "headerRow",
      newEventButton: "newEventButton",
      error: "error",
      navRow: "navRow",
      navButton: "navButton",
      monthLabel: "monthLabel",
      filterRow: "filterRow",
      filterSelect: "filterSelect",
      formWrapper: "formWrapper",
      status: "status",
    },
  }),
);

// ── Component Under Test ──

const { component: ManageEventsPage, route: calendarRoute } = extractRoute(
  () =>
    import(
      "../../../src/routes/creators/$creatorId/manage/calendar.js"
    ),
);

// ── Test Lifecycle ──

beforeEach(() => {
  mockIsFeatureEnabled.mockReturnValue(true);
  mockUseLoaderData.mockReturnValue({
    creator: { id: "creator-uuid-123", displayName: "Test Creator" },
    memberRole: "owner",
    isAdmin: false,
    userId: "user-1",
  });
  mockFetchCreatorEvents.mockResolvedValue({
    items: [makeMockCalendarEvent()],
    nextCursor: null,
  });
  mockDeleteCreatorEvent.mockResolvedValue(undefined);
  mockToggleCreatorEventComplete.mockResolvedValue(
    makeMockCalendarEvent({
      id: "evt-task-1",
      completedAt: "2026-06-20T00:00:00.000Z",
    }),
  );
});

// ── Tests ──

describe("ManageEventsPage", () => {
  it("renders Calendar as the page-level heading", () => {
    render(<ManageEventsPage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Calendar" }),
    ).toBeInTheDocument();
  });

  it("adds the Bandsintown Shows section under the route's single h1", async () => {
    render(<ManageEventsPage />);

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 2, name: "Bandsintown Shows" })).toBeInTheDocument();
    expect(await screen.findByText("Not connected")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Bandsintown Shows" }).closest("section")).not.toHaveTextContent("undefined");
  });

  it("renders the New Event button", () => {
    render(<ManageEventsPage />);
    expect(
      screen.getByRole("button", { name: "New Event" }),
    ).toBeInTheDocument();
  });

  it("renders month navigation buttons", () => {
    render(<ManageEventsPage />);
    expect(
      screen.getByRole("button", { name: "Previous" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
  });

  it("renders filter selects for event type and project", () => {
    render(<ManageEventsPage />);
    const selects = screen.getAllByRole("combobox");
    expect(selects).toHaveLength(2);
  });

  it("renders the calendar grid in month view", async () => {
    render(<ManageEventsPage />);
    await waitFor(() => {
      expect(screen.getByTestId("calendar-grid")).toBeInTheDocument();
    });
  });

  it("fetches events with the creator id", async () => {
    render(<ManageEventsPage />);
    await waitFor(() => {
      expect(mockFetchCreatorEvents).toHaveBeenCalledWith(
        "creator-uuid-123",
        expect.any(Object),
      );
    });
  });

  it("shows the EventForm when New Event is clicked", async () => {
    const user = userEvent.setup();
    render(<ManageEventsPage />);

    await user.click(screen.getByRole("button", { name: "New Event" }));

    expect(screen.getByTestId("event-form")).toBeInTheDocument();
    expect(screen.getByTestId("event-form")).toHaveAttribute(
      "data-creator-id",
      "creator-uuid-123",
    );
  });

  it("hides the EventForm when Cancel is clicked", async () => {
    const user = userEvent.setup();
    render(<ManageEventsPage />);

    await user.click(screen.getByRole("button", { name: "New Event" }));
    expect(screen.getByTestId("event-form")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("event-form")).not.toBeInTheDocument();
  });

  it("wires the timeline checkbox toggle to the creator-scoped complete endpoint", async () => {
    const user = userEvent.setup();
    render(<ManageEventsPage />);

    // Switch to the timeline view (where the task checkbox lives).
    await user.click(screen.getByRole("button", { name: "Timeline" }));
    const toggle = await screen.findByTestId("timeline-toggle");

    await user.click(toggle);

    // The handler must reach the creator-scoped endpoint (not the global one),
    // which gates on creator manageScheduling rather than the org stakeholder role.
    await waitFor(() => {
      expect(mockToggleCreatorEventComplete).toHaveBeenCalledWith(
        "creator-uuid-123",
        "evt-task-1",
      );
    });
  });
});

// ── Metadata ──

type SectionLoader = (ctx: {
  parentMatchPromise: Promise<{ loaderData?: unknown }>;
}) => Promise<{ creatorName: string }>;
type SectionHead = (ctx: { loaderData?: { creatorName: string } }) => {
  meta: Array<Record<string, string>>;
};

describe("ManageCalendarPage metadata", () => {
  it("names the section and the loaded creator in the title and description", async () => {
    const loader = calendarRoute.loader as SectionLoader;
    const head = calendarRoute.head as SectionHead;

    const loaderData = await loader({
      parentMatchPromise: Promise.resolve({ loaderData: mockUseLoaderData() }),
    });
    const { meta } = head({ loaderData });

    expect(meta).toEqual(
      expect.arrayContaining([
        { title: "Calendar — Test Creator — S/NC" },
        { property: "og:title", content: "Calendar — Test Creator — S/NC" },
        { name: "description", content: "Schedule events and tasks for Test Creator on S/NC." },
        { property: "og:description", content: "Schedule events and tasks for Test Creator on S/NC." },
        // The public profile route above the console types its pages `profile`.
        { property: "og:type", content: "website" },
      ]),
    );
  });

  it("keeps a section-only title when no creator name has loaded", async () => {
    const loader = calendarRoute.loader as SectionLoader;
    const head = calendarRoute.head as SectionHead;

    const unresolved = await loader({ parentMatchPromise: Promise.resolve({}) });

    expect(unresolved).toEqual({ creatorName: "" });
    expect(head({ loaderData: unresolved }).meta).toEqual(
      expect.arrayContaining([
        { title: "Calendar — S/NC" },
        { property: "og:title", content: "Calendar — S/NC" },
        { name: "description", content: "Schedule events and tasks for the creator on S/NC." },
        { property: "og:description", content: "Schedule events and tasks for the creator on S/NC." },
      ]),
    );
    expect(head({}).meta).toContainEqual({ title: "Calendar — S/NC" });
  });
});
