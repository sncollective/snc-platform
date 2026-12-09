import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import type React from "react";
import { FolderPlus } from "lucide-react";
import type { CreatorListItem } from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { ProjectBaseForm } from "../../components/project/project-base-form.js";
import { ProjectBaseItem } from "../../components/project/project-base-item.js";
import { useProjectList } from "../../hooks/use-project-list.js";
import { fetchAllCreators } from "../../lib/creator.js";
import listingStyles from "../../styles/listing-page.module.css";
import styles from "../projects.module.css";

// ── Route ──

export const Route = createFileRoute("/governance/projects")({
  head: () => ({
    meta: [{ title: "Projects — S/NC" }],
  }),
  errorComponent: RouteErrorBoundary,
  component: ProjectsPage,
});

// ── Component ──

function ProjectsPage(): React.ReactElement {
  const [creators, setCreators] = useState<CreatorListItem[]>([]);
  const list = useProjectList();

  useEffect(() => {
    void fetchAllCreators().then((all) => {
      setCreators(all.filter((c) => c.canManage === true));
    });
  }, []);

  return (
    <div className={styles.page}>
      <div className={styles.headerRow}>
        <h1 className={listingStyles.heading}>Projects</h1>
        <button
          type="button"
          className={styles.newButton}
          onClick={list.handleNewProject}
        >
          New Project
        </button>
      </div>

      {list.error !== null && (
        <div className={styles.error} role="alert">{list.error}</div>
      )}

      <div className={styles.filterRow}>
        <label className={styles.filterLabel}>
          <input
            type="checkbox"
            checked={list.showCompleted}
            onChange={(e) => list.setShowCompleted(e.target.checked)}
          />
          {" "}Show completed
        </label>
      </div>

      {list.showForm && (
        <div className={styles.formWrapper}>
          <ProjectBaseForm
            project={list.editingProject}
            creators={creators}
            onSuccess={list.handleFormSuccess}
            onCancel={list.handleFormCancel}
          />
        </div>
      )}

      {list.isLoading ? (
        <p className={listingStyles.status}>Loading projects...</p>
      ) : list.projects.length === 0 ? (
        <div className={listingStyles.empty}>
          <FolderPlus size={32} aria-hidden="true" />
          <p>No projects yet. Create one to get started.</p>
        </div>
      ) : (
        <div className={styles.projectList}>
          {list.projects.map((project) => (
            <ProjectBaseItem
              key={project.id}
              project={project}
              renderNameLink={(p) => (
                <Link
                  to="/projects/$projectSlug"
                  params={{ projectSlug: p.slug }}
                  className={styles.projectNameLink}
                >
                  {p.name}
                </Link>
              )}
              styles={styles}
              onEdit={list.handleEdit}
              onToggleComplete={(p) => { void list.handleToggleComplete(p); }}
              onDelete={(id) => { void list.handleDelete(id); }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
