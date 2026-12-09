import type { CalendarEventsResponse, Project } from "@snc/shared";

import { fetchApiServer } from "./api-server.js";

// ── Public Types ──

/** What a project detail route loads: the project and its timeline. */
export interface ProjectDetailLoaderData {
  readonly project: Project;
  readonly events: CalendarEventsResponse;
}

// ── Public API ──

/** Load a project and its timeline for a project detail route, by project slug. */
export async function loadProjectDetail(
  projectSlug: string,
): Promise<ProjectDetailLoaderData> {
  const [projectRes, events] = await Promise.all([
    fetchApiServer({
      data: `/api/projects/${encodeURIComponent(projectSlug)}`,
    }) as Promise<{ project: Project }>,
    fetchApiServer({
      data: `/api/projects/${encodeURIComponent(projectSlug)}/events`,
    }) as Promise<CalendarEventsResponse>,
  ]);

  return { project: projectRes.project, events };
}
