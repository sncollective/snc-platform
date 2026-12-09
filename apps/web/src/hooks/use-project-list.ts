import { useEffect, useState } from "react";
import type { Project } from "@snc/shared";

import { deleteProject, fetchProjects, updateProject } from "../lib/project.js";

// ── Public Types ──

export interface UseProjectListOptions {
  /** Limit the list to one creator's projects; omit for the org-level list. */
  readonly creatorId?: string;
}

export interface UseProjectListReturn {
  readonly projects: Project[];
  readonly isLoading: boolean;
  /** Message of the last failed load or action; null when none failed. */
  readonly error: string | null;
  /** Whether completed projects are listed. Turning it on reloads the list. */
  readonly showCompleted: boolean;
  readonly setShowCompleted: (showCompleted: boolean) => void;

  /** Whether the create/edit form is open, and the project being edited when it is an edit. */
  readonly showForm: boolean;
  readonly editingProject: Project | undefined;
  readonly handleNewProject: () => void;
  readonly handleEdit: (project: Project) => void;
  /** Merge a saved project into the list and close the form. */
  readonly handleFormSuccess: (project: Project) => void;
  readonly handleFormCancel: () => void;

  readonly handleToggleComplete: (project: Project) => Promise<void>;
  readonly handleDelete: (id: string) => Promise<void>;
}

// ── Public API ──

/**
 * State and actions of a project list, shared by the org-level projects page and a
 * creator's manage projects page. The two pages differ only in scope, given as
 * `creatorId`.
 *
 * The list loads without completed projects until they are asked for. A failed load
 * or action puts the server's message in `error` and leaves the list as it was.
 */
export function useProjectList(options: UseProjectListOptions = {}): UseProjectListReturn {
  const { creatorId } = options;

  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | undefined>(undefined);
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    const loadProjects = async (): Promise<void> => {
      try {
        const params: Record<string, string> = {};
        if (creatorId !== undefined) params.creatorId = creatorId;
        if (!showCompleted) params.completed = "false";
        const result = await fetchProjects(params);
        setProjects(result.items);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load projects");
      } finally {
        setIsLoading(false);
      }
    };
    void loadProjects();
  }, [creatorId, showCompleted]);

  const handleFormSuccess = (project: Project): void => {
    if (editingProject) {
      setProjects((prev) => prev.map((p) => (p.id === project.id ? project : p)));
    } else {
      setProjects((prev) => [project, ...prev]);
    }
    setShowForm(false);
    setEditingProject(undefined);
  };

  const handleEdit = (project: Project): void => {
    setEditingProject(project);
    setShowForm(true);
  };

  const handleToggleComplete = async (project: Project): Promise<void> => {
    try {
      const updated = await updateProject(project.id, {
        completed: !project.completed,
      });
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update project");
    }
  };

  const handleDelete = async (id: string): Promise<void> => {
    try {
      await deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete project");
    }
  };

  return {
    projects,
    isLoading,
    error,
    showCompleted,
    setShowCompleted,
    showForm,
    editingProject,
    handleNewProject: () => {
      setEditingProject(undefined);
      setShowForm(true);
    },
    handleEdit,
    handleFormSuccess,
    handleFormCancel: () => {
      setShowForm(false);
      setEditingProject(undefined);
    },
    handleToggleComplete,
    handleDelete,
  };
}
