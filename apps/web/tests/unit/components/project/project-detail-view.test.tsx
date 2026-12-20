import type { ComponentProps } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { makeMockProject } from "../../../helpers/project-fixtures.js";
import { makeMockCalendarEvent } from "../../../helpers/calendar-fixtures.js";
import { createRouterMock } from "../../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const {
  mockUseNavigate,
  mockUseRouterInvalidate,
  mockUpdateProject,
  mockDeleteProject,
  mockToggleEventComplete,
} = vi.hoisted(() => ({
  mockUseNavigate: vi.fn(),
  mockUseRouterInvalidate: vi.fn(),
  mockUpdateProject: vi.fn(),
  mockDeleteProject: vi.fn(),
  mockToggleEventComplete: vi.fn(),
}));

vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useNavigate: () => mockUseNavigate,
    useRouter: () => ({ invalidate: mockUseRouterInvalidate }),
  }),
);

vi.mock("../../../../src/lib/project.js", () => ({
  fetchProject: vi.fn(),
  fetchProjects: vi.fn(),
  updateProject: mockUpdateProject,
  deleteProject: mockDeleteProject,
  fetchProjectEvents: vi.fn(),
  createProject: vi.fn(),
}));

vi.mock("../../../../src/lib/calendar.js", () => ({
  toggleEventComplete: mockToggleEventComplete,
  fetchCalendarEvents: vi.fn(),
  createCalendarEvent: vi.fn(),
  updateCalendarEvent: vi.fn(),
  deleteCalendarEvent: vi.fn(),
}));

vi.mock("../../../../src/styles/listing-page.module.css", () => ({
  default: { heading: "heading", status: "status" },
}));

vi.mock("../../../../src/components/project/project-detail-view.module.css", () => ({
  default: {
    page: "page",
    backLink: "backLink",
    projectHeader: "projectHeader",
    projectTitleRow: "projectTitleRow",
    completedBadge: "completedBadge",
    projectDescription: "projectDescription",
    projectActions: "projectActions",
    actionButton: "actionButton",
    deleteButton: "deleteButton",
    error: "error",
    timelineSection: "timelineSection",
    timelineHeader: "timelineHeader",
    timelineHeading: "timelineHeading",
    addEventButton: "addEventButton",
    formWrapper: "formWrapper",
    timelineList: "timelineList",
  },
}));

vi.mock("../../../../src/components/calendar/event-card.js", () => ({
  EventCard: ({ event }: { event: { id: string; title: string } }) => (
    <div data-testid="event-card">{event.title}</div>
  ),
}));

vi.mock("../../../../src/components/calendar/event-form.js", () => ({
  EventForm: ({
    creatorId,
    defaultProjectId,
    onSuccess,
    onCancel,
  }: {
    creatorId?: string;
    defaultProjectId?: string;
    onSuccess: () => void;
    onCancel: () => void;
  }) => (
    <div
      data-testid="event-form"
      data-creator-id={creatorId ?? ""}
      data-project-id={defaultProjectId ?? ""}
    >
      <button type="button" onClick={onSuccess}>Save Event</button>
      <button type="button" onClick={onCancel}>Cancel Form</button>
    </div>
  ),
}));

// ── Component Under Test ──

import { ProjectDetailView } from "../../../../src/components/project/project-detail-view.js";

// ── Fixtures ──

const project = makeMockProject();
const event = makeMockCalendarEvent({ eventType: "task", completedAt: null });

const LIST_LINK = { to: "/governance/projects" } as const;

const renderView = (overrides: Partial<ComponentProps<typeof ProjectDetailView>> = {}) =>
  render(
    <ProjectDetailView project={project} events={[event]} listLink={LIST_LINK} {...overrides} />,
  );

// ── Tests ──

describe("ProjectDetailView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateProject.mockResolvedValue({ ...project, completed: true });
    mockDeleteProject.mockResolvedValue(undefined);
  });

  it("leads back to the list it was opened from", () => {
    renderView({ listLink: { to: "/creators/$creatorId/manage/projects", params: { creatorId: "maya" } } });
    expect(screen.getByRole("link", { name: "Back to Projects" })).toHaveAttribute(
      "href",
      "/creators/maya/manage/projects",
    );
  });

  it("returns to that list once the project is deleted", async () => {
    const user = userEvent.setup();
    renderView();

    await user.click(screen.getByRole("button", { name: "Delete Project" }));

    await waitFor(() => expect(mockUseNavigate).toHaveBeenCalledWith(LIST_LINK));
    expect(mockDeleteProject).toHaveBeenCalledWith(project.id);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("stays on the page and reports a failed delete", async () => {
    mockDeleteProject.mockRejectedValue(new Error("Project is in use"));
    const user = userEvent.setup();
    renderView();

    await user.click(screen.getByRole("button", { name: "Delete Project" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Project is in use");
    expect(mockUseNavigate).not.toHaveBeenCalled();
  });

  it("swaps the header to the server's answer when the project is completed", async () => {
    const user = userEvent.setup();
    renderView();
    expect(screen.getByRole("button", { name: "Complete" })).toBeInTheDocument();
    expect(screen.queryByText("Completed")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Complete" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Reopen" })).toBeInTheDocument());
    expect(mockUpdateProject).toHaveBeenCalledWith(project.id, { completed: true });
    expect(screen.getByText("Completed")).toBeInTheDocument();
  });

  it("reports a failed completion and leaves the project as it was", async () => {
    mockUpdateProject.mockRejectedValue(new Error("Not yours to complete"));
    const user = userEvent.setup();
    renderView();

    await user.click(screen.getByRole("button", { name: "Complete" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Not yours to complete");
    expect(screen.getByRole("button", { name: "Complete" })).toBeInTheDocument();
  });

  it("closes the event form on cancel and reloads the timeline after an event is saved", async () => {
    const user = userEvent.setup();
    renderView();

    await user.click(screen.getByRole("button", { name: "Add Event" }));
    await user.click(screen.getByRole("button", { name: "Cancel Form" }));
    expect(screen.queryByTestId("event-form")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add Event" }));
    await user.click(screen.getByRole("button", { name: "Save Event" }));

    expect(screen.queryByTestId("event-form")).not.toBeInTheDocument();
    expect(mockUseRouterInvalidate).toHaveBeenCalledTimes(1);
  });

  it("passes creatorId to EventForm for creator projects and refreshes events when loader props update", async () => {
    const creatorProject = makeMockProject({ creatorId: "creator-uuid-42" });
    const newEvent = makeMockCalendarEvent({ id: "event-2", title: "Mix Down Task", eventType: "task" });
    const user = userEvent.setup();
    const { rerender } = render(
      <ProjectDetailView project={creatorProject} events={[event]} listLink={LIST_LINK} />,
    );

    await user.click(screen.getByRole("button", { name: "Add Event" }));
    expect(screen.getByTestId("event-form")).toHaveAttribute("data-creator-id", "creator-uuid-42");
    expect(screen.getByTestId("event-form")).toHaveAttribute("data-project-id", creatorProject.id);

    rerender(
      <ProjectDetailView project={creatorProject} events={[event, newEvent]} listLink={LIST_LINK} />,
    );
    expect(screen.getByText("Mix Down Task")).toBeInTheDocument();
  });
});
