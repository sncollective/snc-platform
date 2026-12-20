import { useEffect, useState } from "react";
import type React from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import type { CalendarEvent, Project } from "@snc/shared";

import { EventCard } from "../calendar/event-card.js";
import { EventForm } from "../calendar/event-form.js";
import { toggleCreatorEventComplete, toggleEventComplete } from "../../lib/calendar.js";
import { deleteProject, updateProject } from "../../lib/project.js";
import listingStyles from "../../styles/listing-page.module.css";
import styles from "./project-detail-view.module.css";

// ── Public Types ──

export interface ProjectDetailViewProps {
  /** The project as loaded; the view tracks later changes to it. */
  readonly project: Project;
  /** The project's timeline as loaded. */
  readonly events: readonly CalendarEvent[];
  /**
   * The project list this page belongs to: the target of "Back to Projects" and
   * where a deleted project returns to.
   */
  readonly listLink: Pick<LinkProps, "to" | "params">;
}

// ── Public API ──

/**
 * A project's detail page: header with complete and delete actions, and the
 * timeline of its events and tasks. The org-level and creator-manage detail
 * routes both render it; each supplies the list its back link leads to.
 *
 * Renders the page title as an `h1`; the route provides no other heading.
 */
export function ProjectDetailView({
  project: initialProject,
  events: initialEvents,
  listLink,
}: ProjectDetailViewProps): React.ReactElement {
  const navigate = useNavigate();
  const router = useRouter();

  const [project, setProject] = useState<Project>(initialProject);
  const [events, setEvents] = useState<CalendarEvent[]>([...initialEvents]);
  const [error, setError] = useState<string | null>(null);
  const [showEventForm, setShowEventForm] = useState(false);

  useEffect(() => {
    setProject(initialProject);
  }, [initialProject]);

  useEffect(() => {
    setEvents([...initialEvents]);
  }, [initialEvents]);

  const handleToggleComplete = async (id: string) => {
    setError(null);
    try {
      const updated = project.creatorId
        ? await toggleCreatorEventComplete(project.creatorId, id)
        : await toggleEventComplete(id);
      setEvents((prev) => prev.map((e) => (e.id === id ? updated : e)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update task");
    }
  };

  const handleToggleProjectComplete = async () => {
    setError(null);
    try {
      const updated = await updateProject(project.id, {
        completed: !project.completed,
      });
      setProject(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update project");
    }
  };

  const handleDeleteProject = async () => {
    setError(null);
    try {
      await deleteProject(project.id);
      void navigate(listLink);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to delete project");
    }
  };

  const handleEventFormSuccess = () => {
    setShowEventForm(false);
    // Reload events via router invalidation — avoids full-page reload
    void router.invalidate();
  };

  return (
    <div className={styles.page}>
      <Link {...listLink} className={styles.backLink}>
        Back to Projects
      </Link>

      {/* ── Project Header ── */}
      <div className={styles.projectHeader}>
        <div className={styles.projectTitleRow}>
          <h1 className={listingStyles.heading}>{project.name}</h1>
          {project.completed && (
            <span className={styles.completedBadge}>Completed</span>
          )}
        </div>
        {project.description && (
          <p className={styles.projectDescription}>{project.description}</p>
        )}
        <div className={styles.projectActions}>
          <button
            type="button"
            className={styles.actionButton}
            onClick={() => { void handleToggleProjectComplete(); }}
          >
            {project.completed ? "Reopen" : "Complete"}
          </button>
          <button
            type="button"
            className={styles.deleteButton}
            onClick={() => { void handleDeleteProject(); }}
          >
            Delete Project
          </button>
        </div>
      </div>

      {error !== null && (
        <div className={styles.error} role="alert">{error}</div>
      )}

      {/* ── Timeline Section ── */}
      <div className={styles.timelineSection}>
        <div className={styles.timelineHeader}>
          <h2 className={styles.timelineHeading}>Timeline</h2>
          <button
            type="button"
            className={styles.addEventButton}
            onClick={() => setShowEventForm(true)}
          >
            Add Event
          </button>
        </div>

        {showEventForm && (
          <div className={styles.formWrapper}>
            <EventForm
              creatorId={project.creatorId ?? undefined}
              defaultProjectId={project.id}
              onSuccess={handleEventFormSuccess}
              onCancel={() => setShowEventForm(false)}
            />
          </div>
        )}

        {events.length === 0 ? (
          <p className={listingStyles.status}>
            No upcoming events or tasks. Add one to get started.
          </p>
        ) : (
          <div className={styles.timelineList}>
            {events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onToggleComplete={(id) => { void handleToggleComplete(id); }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
