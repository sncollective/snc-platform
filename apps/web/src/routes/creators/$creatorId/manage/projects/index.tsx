import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import type React from "react";
import { FolderPlus } from "lucide-react";

import { ProjectBaseForm } from "../../../../../components/project/project-base-form.js";
import { ProjectBaseItem } from "../../../../../components/project/project-base-item.js";
import { useProjectList } from "../../../../../hooks/use-project-list.js";
import { manageSectionHead, manageSectionLoader } from "../-section-head.js";
import sectionStyles from "../../../../../styles/detail-section.module.css";
import listingStyles from "../../../../../styles/listing-page.module.css";
import styles from "./projects-manage.module.css";

// ── Route ──

const manageRoute = getRouteApi("/creators/$creatorId/manage");

export const Route = createFileRoute("/creators/$creatorId/manage/projects/")({
  loader: manageSectionLoader,
  head: manageSectionHead({
    section: "Projects",
    description: (creator) => `Track projects and timelines for ${creator} on S/NC.`,
  }),
  component: ManageProjectsPage,
});

// ── Component ──

function ManageProjectsPage(): React.ReactElement {
  const { creator } = manageRoute.useLoaderData();
  const list = useProjectList({ creatorId: creator.id });

  return (
    <div className={styles.projectsManage}>
      <section className={sectionStyles.section}>
        <div className={styles.headerRow}>
          <h2 className={sectionStyles.sectionHeading}>Projects</h2>
          <button
            type="button"
            className={styles.newButton}
            onClick={list.handleNewProject}
          >
            New Project
          </button>
        </div>

        {list.error !== null && (
          <div className={styles.error} role="alert">
            {list.error}
          </div>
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
              creatorId={creator.id}
              onSuccess={list.handleFormSuccess}
              onCancel={list.handleFormCancel}
            />
          </div>
        )}

        {list.isLoading ? (
          <p className={styles.status}>Loading projects...</p>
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
                    to="/creators/$creatorId/manage/projects/$projectSlug"
                    params={{ creatorId: creator.handle ?? creator.id, projectSlug: p.slug }}
                    className={styles.projectName}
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
      </section>
    </div>
  );
}
