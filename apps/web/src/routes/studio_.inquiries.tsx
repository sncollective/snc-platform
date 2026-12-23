import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import type React from "react";
import { z } from "zod/mini";

import { STUDIO_INQUIRY_STATUSES } from "@snc/shared/studio-constants";
import type {
  ListStudioInquiriesResponse,
  StudioInquiryRecord,
  StudioInquiryStatus,
} from "@snc/shared";

import { RouteErrorBoundary } from "../components/error/route-error-boundary.js";
import { StudioInquiriesInbox } from "../components/studio/studio-inquiries-inbox.js";
import { fetchApiServer } from "../lib/api-server.js";
import { isApiServerError } from "../lib/errors.js";
import { AccessDeniedError } from "../lib/errors.js";
import { buildLoginRedirect } from "../lib/return-to.js";
import { resolveRouteAuthState } from "../lib/route-auth.js";
import styles from "./studio-inquiries.module.css";

interface SelectedInquiryResult {
  readonly inquiry: StudioInquiryRecord | null;
  readonly notFound: boolean;
}

export const Route = createFileRoute("/studio_/inquiries")({
  validateSearch: z.object({
    selected: z.optional(z.uuid()),
    status: z.optional(z.enum(STUDIO_INQUIRY_STATUSES)),
  }),
  beforeLoad: async ({ context, location }) => {
    const { user, roles } = await resolveRouteAuthState(context);
    if (!user) throw redirect(buildLoginRedirect(`${location.pathname}${location.searchStr ?? ""}`));
    if (!roles.includes("stakeholder") && !roles.includes("admin")) throw new AccessDeniedError();
  },
  loaderDeps: ({ search }) => ({ selected: search.selected, status: search.status }),
  loader: async ({ deps }) => {
    const query = new URLSearchParams({ limit: "25" });
    if (deps.status) query.set("status", deps.status);
    const listRequest = fetchApiServer({ data: `/api/studio/inquiries?${query.toString()}` }) as Promise<ListStudioInquiriesResponse>;
    const selectedRequest: Promise<SelectedInquiryResult> = deps.selected
      ? (async () => {
          try {
            const result = await fetchApiServer({ data: `/api/studio/inquiries/${deps.selected}` }) as { inquiry: StudioInquiryRecord };
            return { inquiry: result.inquiry, notFound: false };
          } catch (error) {
            if (isApiServerError(error) && error.statusCode === 404) return { inquiry: null, notFound: true };
            throw error;
          }
        })()
      : Promise.resolve({ inquiry: null, notFound: false });
    const [list, selected] = await Promise.all([listRequest, selectedRequest]);
    return { list, selected };
  },
  head: () => ({
    meta: [
      { title: "Studio Inquiries — S/NC" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  errorComponent: RouteErrorBoundary,
  component: StudioInquiriesPage,
});

function StudioInquiriesPage(): React.ReactElement {
  const { list, selected } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const selectInquiry = (selected: string): void => {
    void navigate({ search: (previous) => ({ ...previous, selected }) });
  };
  const filterInquiries = (status?: StudioInquiryStatus): void => {
    void navigate({ search: status ? { status } : {} });
  };

  return (
    <div className={styles.page}>
      <div className={styles.heading}>
        <h1>Studio Inquiries</h1>
        <p>Review client interest submissions and coordinate follow-up.</p>
      </div>
      <StudioInquiriesInbox
        key={search.status ?? "all"}
        initialItems={list.items}
        initialNextCursor={list.nextCursor}
        initialSelected={selected.inquiry}
        selectedNotFound={selected.notFound}
        statusFilter={search.status}
        onSelect={selectInquiry}
        onFilter={filterInquiries}
      />
    </div>
  );
}
