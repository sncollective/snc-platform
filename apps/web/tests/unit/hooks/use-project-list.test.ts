import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

import { makeMockProject } from "../../helpers/project-fixtures.js";

// ── Hoisted Mocks ──

const { mockFetchProjects, mockUpdateProject, mockDeleteProject } = vi.hoisted(() => ({
  mockFetchProjects: vi.fn(),
  mockUpdateProject: vi.fn(),
  mockDeleteProject: vi.fn(),
}));

vi.mock("../../../src/lib/project.js", () => ({
  fetchProjects: mockFetchProjects,
  updateProject: mockUpdateProject,
  deleteProject: mockDeleteProject,
}));

// ── Hook under test (after mocks) ──

import { useProjectList } from "../../../src/hooks/use-project-list.js";

// ── Fixtures ──

const project = makeMockProject();

// ── Tests ──

describe("useProjectList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchProjects.mockResolvedValue({ items: [project], nextCursor: null });
    mockUpdateProject.mockResolvedValue({ ...project, completed: true });
    mockDeleteProject.mockResolvedValue(undefined);
  });

  it.each([
    ["the org-level list", undefined, { completed: "false" }],
    ["a creator's list", "creator-1", { creatorId: "creator-1", completed: "false" }],
  ])("loads %s without completed projects", async (_list, creatorId, expectedParams) => {
    const { result } = renderHook(() =>
      useProjectList(creatorId === undefined ? {} : { creatorId }),
    );

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockFetchProjects).toHaveBeenCalledWith(expectedParams);
    expect(result.current.projects).toEqual([project]);
    expect(result.current.error).toBeNull();
  });

  it("reloads with completed projects once they are asked for", async () => {
    const { result } = renderHook(() => useProjectList());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => result.current.setShowCompleted(true));

    await waitFor(() => expect(mockFetchProjects).toHaveBeenCalledTimes(2));
    expect(mockFetchProjects).toHaveBeenLastCalledWith({});
    expect(result.current.showCompleted).toBe(true);
  });

  it("reports a failed load and stops loading", async () => {
    mockFetchProjects.mockRejectedValue(new Error("Projects unavailable"));
    const { result } = renderHook(() => useProjectList());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe("Projects unavailable");
    expect(result.current.projects).toEqual([]);
  });

  it("replaces an edited project in place and puts a new one first", async () => {
    const { result } = renderHook(() => useProjectList());
    await waitFor(() => expect(result.current.projects).toEqual([project]));

    act(() => result.current.handleEdit(project));
    expect(result.current.showForm).toBe(true);
    expect(result.current.editingProject).toBe(project);

    const renamed = { ...project, name: "Renamed" };
    act(() => result.current.handleFormSuccess(renamed));
    expect(result.current.projects).toEqual([renamed]);
    expect(result.current.showForm).toBe(false);
    expect(result.current.editingProject).toBeUndefined();

    act(() => result.current.handleNewProject());
    const created = makeMockProject({ id: "proj_new", name: "New Project" });
    act(() => result.current.handleFormSuccess(created));
    expect(result.current.projects).toEqual([created, renamed]);
  });

  it("closes the form without changing the list on cancel", async () => {
    const { result } = renderHook(() => useProjectList());
    await waitFor(() => expect(result.current.projects).toEqual([project]));

    act(() => result.current.handleEdit(project));
    act(() => result.current.handleFormCancel());

    expect(result.current.showForm).toBe(false);
    expect(result.current.editingProject).toBeUndefined();
    expect(result.current.projects).toEqual([project]);
  });

  it("swaps a project for the server's answer when it is completed or reopened", async () => {
    const { result } = renderHook(() => useProjectList());
    await waitFor(() => expect(result.current.projects).toEqual([project]));

    await act(async () => result.current.handleToggleComplete(project));

    expect(mockUpdateProject).toHaveBeenCalledWith(project.id, { completed: true });
    expect(result.current.projects).toEqual([{ ...project, completed: true }]);
  });

  it("drops a deleted project from the list", async () => {
    const { result } = renderHook(() => useProjectList());
    await waitFor(() => expect(result.current.projects).toEqual([project]));

    await act(async () => result.current.handleDelete(project.id));

    expect(mockDeleteProject).toHaveBeenCalledWith(project.id);
    expect(result.current.projects).toEqual([]);
  });

  it("reports a failed action and leaves the list as it was", async () => {
    mockDeleteProject.mockRejectedValue(new Error("Cannot delete"));
    const { result } = renderHook(() => useProjectList());
    await waitFor(() => expect(result.current.projects).toEqual([project]));

    await act(async () => result.current.handleDelete(project.id));

    expect(result.current.error).toBe("Cannot delete");
    expect(result.current.projects).toEqual([project]);
  });
});
