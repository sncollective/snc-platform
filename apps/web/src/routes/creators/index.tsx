import { useState, useEffect } from "react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import type React from "react";
import { Users } from "lucide-react";
import type { CreatorListItem, CreatorListResponse, CreatorProfileResponse } from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { CreatorCard } from "../../components/creator/creator-card.js";
import { CreateCreatorForm } from "../../components/creator/create-creator-form.js";
import { fetchApiServer } from "../../lib/api-server.js";
import { isMinimalLaunchMode } from "../../lib/config.js";
import { getCreatorsViewModeServer } from "../../lib/creators-view-mode-server.js";
import {
  CREATORS_VIEW_MODE_COOKIE,
  serializeCreatorsViewModeCookie,
  type CreatorsViewMode,
} from "../../lib/creators-view-mode.js";
import { buildCreatorListJsonLd } from "../../lib/json-ld.js";
import { useCursorPagination } from "../../hooks/use-cursor-pagination.js";
import { fetchAuthState } from "../../lib/auth.js";
import { clsx } from "clsx/lite";

import styles from "./creators.module.css";
import listingStyles from "../../styles/listing-page.module.css";
import buttonStyles from "../../styles/button.module.css";

type CreatorsLoaderData = CreatorListResponse & {
  readonly initialViewMode: CreatorsViewMode;
};

export const Route = createFileRoute("/creators/")({
  // The listing alone goes home in the minimal launch surface. The parent `/creators/$creatorId`
  // route carries no guard, so press-kit and manage direct links keep working.
  beforeLoad: () => {
    if (isMinimalLaunchMode()) throw redirect({ to: "/" });
  },
  errorComponent: RouteErrorBoundary,
  loader: async (): Promise<CreatorsLoaderData> => {
    const [creators, initialViewMode] = await Promise.all([
      (async (): Promise<CreatorListResponse> => {
        try {
          return (await fetchApiServer({
            data: "/api/creators?limit=24",
          })) as CreatorListResponse;
        } catch {
          return { items: [], nextCursor: null };
        }
      })(),
      getCreatorsViewModeServer(),
    ]);

    return { ...creators, initialViewMode };
  },
  head: ({ loaderData }) => {
    const siteUrl = import.meta.env.VITE_SITE_URL ?? "";
    const itemList = buildCreatorListJsonLd(loaderData?.items ?? [], siteUrl);
    return {
      meta: [
        { title: "Creators — S/NC" },
        { name: "description", content: "Discover creators on the S/NC platform." },
        { property: "og:title", content: "Creators — S/NC" },
        { property: "og:description", content: "Discover creators on the S/NC platform." },
        { property: "og:type", content: "website" },
      ],
      links: [{ rel: "canonical", href: "https://s-nc.org/creators" }],
      ...(itemList && {
        scripts: [{ type: "application/ld+json", children: JSON.stringify(itemList) }],
      }),
    };
  },
  component: CreatorsPage,
});

// ── Private Constants ──

const VIEW_MODE_KEY = CREATORS_VIEW_MODE_COOKIE;

// ── Private Helpers ──

function buildCreatorsUrl({
  cursor,
  limit,
}: {
  cursor: string | null;
  limit: number;
}): string {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (cursor) {
    params.set("cursor", cursor);
  }
  return `/api/creators?${params.toString()}`;
}

// ── Page Component ──

function CreatorsPage(): React.ReactElement {
  const loaderData = Route.useLoaderData();
  const navigate = useNavigate();

  const { items, nextCursor, isLoading, loadMore } =
    useCursorPagination<CreatorListItem>({
      buildUrl: (cursor) => buildCreatorsUrl({ cursor, limit: 24 }),
      fetchOptions: { credentials: "include" },
      initialData: loaderData,
    });

  const [viewMode, setViewMode] = useState<CreatorsViewMode>(
    loaderData.initialViewMode,
  );
  const [canManage, setCanManage] = useState(false);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    if (loaderData.initialViewMode !== "grid") return;

    const hasViewModeCookie = document.cookie
      .split(";")
      .some((pair) => pair.trim().startsWith(`${CREATORS_VIEW_MODE_COOKIE}=`));
    if (hasViewModeCookie) return;
    if (localStorage.getItem(VIEW_MODE_KEY) !== "list") return;

    document.cookie = serializeCreatorsViewModeCookie("list");
    setViewMode("list");
  }, [loaderData.initialViewMode]);

  useEffect(() => {
    void fetchAuthState().then((auth) => {
      const manage = auth.roles.includes("stakeholder") || auth.roles.includes("admin");
      setCanManage(manage);
    }).catch(() => {});
  }, []);

  const handleViewModeChange = (mode: CreatorsViewMode) => {
    setViewMode(mode);
    document.cookie = serializeCreatorsViewModeCookie(mode);
    localStorage.setItem(VIEW_MODE_KEY, mode);
  };

  const handleCreated = (profile: CreatorProfileResponse) => {
    void navigate({ to: "/creators/$creatorId/manage", params: { creatorId: profile.handle ?? profile.id } });
  };


  return (
    <div className={styles.creatorsPage}>
      <div className={styles.pageHeader}>
        <h1 className={listingStyles.heading}>Creators</h1>
        {canManage && (
          <button
            type="button"
            className={buttonStyles.primaryButton}
            onClick={() => setShowForm((v) => !v)}
          >
            {showForm ? "Cancel" : "New Creator"}
          </button>
        )}
        {canManage && (
          <div className={styles.viewToggle}>
            <button
              type="button"
              className={clsx(styles.viewToggleButton, viewMode === "grid" && styles.viewToggleActive)}
              onClick={() => handleViewModeChange("grid")}
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
            >
              Grid
            </button>
            <button
              type="button"
              className={clsx(styles.viewToggleButton, viewMode === "list" && styles.viewToggleActive)}
              onClick={() => handleViewModeChange("list")}
              aria-label="List view"
              aria-pressed={viewMode === "list"}
            >
              List
            </button>
          </div>
        )}
      </div>
      {showForm && <CreateCreatorForm onCreated={handleCreated} />}
      {isLoading && items.length === 0 ? (
        <p className={listingStyles.status}>Loading...</p>
      ) : items.length === 0 ? (
        <div className={listingStyles.empty}>
          <Users size={32} aria-hidden="true" />
          <p>No creators listed yet.</p>
        </div>
      ) : (
        <>
          <div className={viewMode === "grid" ? "content-grid" : styles.listLayout}>
            {items.map((creator) => (
              <CreatorCard key={creator.id} creator={creator} viewMode={viewMode} />
            ))}
          </div>
          {nextCursor && (
            <div className={listingStyles.loadMoreWrapper}>
              <button
                type="button"
                className={listingStyles.loadMoreButton}
                onClick={loadMore}
                disabled={isLoading}
              >
                {isLoading ? "Loading..." : "Load more"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
