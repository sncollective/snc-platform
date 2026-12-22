import type React from "react";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import type { FeedItem, SubscriptionPlan } from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { ContentDetail } from "../../components/content/content-detail.js";
import { fetchApiServer } from "../../lib/api-server.js";
import { fetchLockedContentPlans, resolveCanManage } from "../../lib/content-loader.js";
import { isApiServerError } from "../../lib/errors.js";
import { resolveRouteAuthState } from "../../lib/route-auth.js";
import { buildContentJsonLd } from "../../lib/json-ld.js";

// ── Route Types ──

export interface ContentDetailLoaderData {
  readonly item: FeedItem | null;
  readonly plans: readonly SubscriptionPlan[];
  readonly canManage: boolean;
}

// ── Route ──

export const Route = createFileRoute("/content/$contentId")({
  errorComponent: RouteErrorBoundary,
  loader: async ({ params, context }): Promise<ContentDetailLoaderData> => {
    let item: FeedItem;
    try {
      item = (await fetchApiServer({
        data: `/api/content/${encodeURIComponent(params.contentId)}`,
      })) as FeedItem;
    } catch (error) {
      // The API answers 404 for an unknown id and 400 for a non-UUID id. Neither can be
      // public content, so both render the not-found page rather than a 500.
      if (
        isApiServerError(error) &&
        (error.statusCode === 404 || error.statusCode === 400)
      ) {
        throw notFound();
      }
      throw error;
    }

    // Block drafts from public access
    if (!item.publishedAt) {
      throw notFound();
    }

    if (item.creatorHandle && item.slug) {
      throw redirect({
        to: "/content/$creatorSlug/$contentSlug",
        params: { creatorSlug: item.creatorHandle, contentSlug: item.slug },
        statusCode: 301,
      });
    }

    const [plans, authState] = await Promise.all([
      fetchLockedContentPlans(item),
      resolveRouteAuthState(context),
    ]);
    const canManage = await resolveCanManage(item.creatorId, authState);

    return { item, plans, canManage };
  },
  head: ({ loaderData }) => {
    if (!loaderData?.item) return {};
    const { item } = loaderData;
    const siteUrl = import.meta.env.VITE_SITE_URL ?? "";
    const canonicalPath = item.creatorHandle && item.slug
      ? `/content/${item.creatorHandle}/${item.slug}`
      : `/content/${item.id}`;
    const canonicalUrl = `${siteUrl}${canonicalPath}`;
    return {
      meta: [
        { title: `${item.title} — S/NC` },
        { name: "description", content: item.description ?? "" },
        { property: "og:title", content: item.title },
        { property: "og:description", content: item.description ?? "" },
        { property: "og:type", content: "article" },
        { property: "og:url", content: canonicalUrl },
        ...(item.thumbnailUrl
          ? [{ property: "og:image", content: `${siteUrl}${item.thumbnailUrl}` }]
          : []),
      ],
      links: [
        { rel: "canonical", href: canonicalUrl },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(buildContentJsonLd(item, siteUrl)),
        },
      ],
    };
  },
  component: ContentDetailPage,
});

// ── Component ──

function ContentDetailPage(): React.ReactElement {
  const { item, plans, canManage } = Route.useLoaderData();
  if (item === null) return <></>;
  return <ContentDetail item={item} plans={plans} canManage={canManage} />;
}
