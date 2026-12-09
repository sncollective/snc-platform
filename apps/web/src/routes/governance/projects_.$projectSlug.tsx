import type React from "react";
import { createFileRoute } from "@tanstack/react-router";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { ProjectDetailView } from "../../components/project/project-detail-view.js";
import { loadProjectDetail } from "../../lib/project-detail.js";
import type { ProjectDetailLoaderData } from "../../lib/project-detail.js";

// ── Route ──

export const Route = createFileRoute("/governance/projects_/$projectSlug")({
  errorComponent: RouteErrorBoundary,
  loader: async ({ params }): Promise<ProjectDetailLoaderData> =>
    loadProjectDetail(params.projectSlug),
  // `head` can run before the loader resolves, so the generic title stays as the fallback.
  head: ({ loaderData }) => {
    const project = loaderData?.project;
    const title = project?.name ? `${project.name} — S/NC` : "Project — S/NC";
    const description = project?.description
      || (project?.name ? `Timeline and tasks for ${project.name} on S/NC.` : "A project on S/NC.");
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
      ],
    };
  },
  component: ProjectDetailPage,
});

// ── Component ──

function ProjectDetailPage(): React.ReactElement {
  const { project, events } = Route.useLoaderData();

  return (
    <ProjectDetailView
      project={project}
      events={events.items}
      listLink={{ to: "/governance/projects" }}
    />
  );
}
