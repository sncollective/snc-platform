import type React from "react";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { RouteErrorBoundary } from "../../../../../components/error/route-error-boundary.js";
import { ProjectDetailView } from "../../../../../components/project/project-detail-view.js";
import { loadProjectDetail } from "../../../../../lib/project-detail.js";
import type { ProjectDetailLoaderData } from "../../../../../lib/project-detail.js";

// ── Route ──

const manageRoute = getRouteApi("/creators/$creatorId/manage");
const thisRoute = getRouteApi("/creators/$creatorId/manage/projects/$projectSlug");

export const Route = createFileRoute("/creators/$creatorId/manage/projects/$projectSlug")({
  errorComponent: RouteErrorBoundary,
  loader: async ({ params }): Promise<ProjectDetailLoaderData> =>
    loadProjectDetail(params.projectSlug),
  component: ManageProjectDetailPage,
});

// ── Component ──

function ManageProjectDetailPage(): React.ReactElement {
  const { project, events } = thisRoute.useLoaderData();
  // Links keep the creator as the visitor's URL names it, handle or id.
  const { creatorId } = thisRoute.useParams();

  // Access manage route data (needed for context, available via parent)
  manageRoute.useLoaderData();

  return (
    <ProjectDetailView
      project={project}
      events={events.items}
      listLink={{ to: "/creators/$creatorId/manage/projects", params: { creatorId } }}
    />
  );
}
