import type React from "react";
import { useState, useEffect } from "react";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { clsx } from "clsx/lite";
import { FileText } from "lucide-react";

import { z, regex, safeParse } from "zod/mini";

import { isValidLocalDatetime } from "@snc/shared/bandsintown-display";
import type {
  BandsintownPublicShowsResponse,
  Channel,
  ChannelListResponse,
  ContentType,
  CreatorProfileResponse,
  FeedItem,
  MerchProduct,
  SubscriptionPlan,
} from "@snc/shared";

import { SocialLinksSection } from "../../../components/social-links/social-links-section.js";
import { ContentCard } from "../../../components/content/content-card.js";
import { FilterBar } from "../../../components/content/filter-bar.js";
import { CreatorHeader } from "../../../components/creator/creator-header.js";
import { CreatorShowsSection } from "../../../components/creators/creator-shows-section.js";
import { ProductCard } from "../../../components/merch/product-card.js";
import { fetchApiServer } from "../../../lib/api-server.js";
import { useCursorPagination } from "../../../hooks/use-cursor-pagination.js";
import { useSession, fetchAuthState, GUEST_AUTH_STATE } from "../../../lib/auth.js";
import { apiGet } from "../../../lib/fetch-utils.js";
import { isFeatureEnabled } from "../../../lib/config.js";
import { buildContentListUrl } from "../../../lib/content-url.js";
import { fetchProducts } from "../../../lib/merch.js";
import { fetchPlans, fetchMySubscriptions } from "../../../lib/subscription.js";
import styles from "../creator-detail.module.css";
import sectionStyles from "../../../styles/detail-section.module.css";
import listingStyles from "../../../styles/listing-page.module.css";

// ── Route ──

const parentRoute = getRouteApi("/creators/$creatorId");

/** What the profile's loader resolves to: the public shows payload, or its empty shape. */
type CreatorShowsLoaderData = BandsintownPublicShowsResponse;

const EMPTY_SHOWS: CreatorShowsLoaderData = { shows: [], artistUrl: null, lastSyncedAt: null };

const safeHttpUrl = z.url().check(regex(/^https?:\/\//i));
const bandsintownHttpsUrl = z.url().check(regex(/^https:\/\/(?:www\.|m\.)?bandsintown\.com\//i));

/**
 * The public shows payload in `zod/mini` form. It mirrors `BandsintownPublicShowsResponseSchema` —
 * the API's own contract — because this loader is root-loaded, where the shared schema's full-zod
 * module would land in the root bundle.
 */
const creatorShowsShape = z.object({
  shows: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string(),
      // Only a real venue-local stamp is ever handed to the date formatter.
      localDatetime: z.string().check(z.refine(isValidLocalDatetime)),
      startsAt: z.iso.datetime(),
      venueName: z.string(),
      venueCity: z.string(),
      venueRegion: z.string(),
      venueCountry: z.string(),
      venueType: z.string(),
      eventUrl: z.nullable(bandsintownHttpsUrl),
      ticketUrl: z.nullable(safeHttpUrl),
      lineup: z.array(z.string()),
    }),
  ),
  artistUrl: z.nullable(bandsintownHttpsUrl),
  lastSyncedAt: z.nullable(z.iso.datetime()),
});

export const Route = createFileRoute("/creators/$creatorId/")({
  // Upcoming shows are supplementary: a failed or unavailable shows endpoint resolves to
  // the empty shape, so the profile and the parent route's head() render regardless.
  loader: async ({ params }): Promise<CreatorShowsLoaderData> => {
    try {
      const payload = await fetchApiServer({
        data: `/api/creators/${encodeURIComponent(params.creatorId)}/shows`,
      });
      const parsed = safeParse(creatorShowsShape, payload);
      return parsed.success ? parsed.data : EMPTY_SHOWS;
    } catch {
      return EMPTY_SHOWS;
    }
  },
  component: CreatorDetailPage,
});

// ── Component ──

function CreatorDetailPage(): React.ReactElement | null {
  const creator = parentRoute.useLoaderData() as CreatorProfileResponse | null;
  const { shows, artistUrl } = Route.useLoaderData();
  const creatorId = creator?.id ?? "";
  const session = useSession();
  const [activeFilter, setActiveFilter] = useState<ContentType | null>(null);
  const [creatorPlans, setCreatorPlans] = useState<SubscriptionPlan[]>([]);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [merchProducts, setMerchProducts] = useState<MerchProduct[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [liveChannel, setLiveChannel] = useState<Channel | null>(null);

  useEffect(() => {
    setLiveChannel(null);
    if (creatorId === "") return;

    let cancelled = false;
    const refreshLiveChannel = async (): Promise<void> => {
      try {
        const status = await apiGet<ChannelListResponse>("/api/streaming/status");
        if (cancelled) return;
        setLiveChannel(
          status.channels.find(
            (channel) =>
              channel.ownership === "creator" &&
              channel.creator?.id === creatorId &&
              channel.liveState === "live-creator" &&
              channel.hlsUrl !== null,
          ) ?? null,
        );
      } catch {
        if (!cancelled) setLiveChannel(null);
      }
    };

    void refreshLiveChannel();
    const interval = setInterval(() => { void refreshLiveChannel(); }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [creatorId]);

  // Fetch supplementary data in parallel (all non-critical)
  useEffect(() => {
    if (creatorId === "") return;
    let cancelled = false;

    const loadSupplementary = async () => {
      const subscriptionEnabled = isFeatureEnabled("subscription");
      const merchEnabled = isFeatureEnabled("merch");
      const [plansResult, subscriptionsResult, merchResult, authResult, membershipsResult] =
        await Promise.allSettled([
          subscriptionEnabled
            ? fetchPlans({ creatorId })
            : Promise.resolve([] as SubscriptionPlan[]),
          subscriptionEnabled && session.data
            ? fetchMySubscriptions()
            : Promise.resolve(
                [] as Awaited<ReturnType<typeof fetchMySubscriptions>>,
              ),
          merchEnabled
            ? fetchProducts({ creatorId, limit: 6 })
            : Promise.resolve({ items: [] as MerchProduct[] }),
          session.data
            ? fetchAuthState()
            : Promise.resolve(GUEST_AUTH_STATE),
          session.data
            ? apiGet<{ creators: ReadonlyArray<{ readonly id: string }> }>("/api/me/creators")
            : Promise.resolve({ creators: [] }),
        ]);

      if (cancelled) return;

      if (plansResult.status === "fulfilled") {
        setCreatorPlans(plansResult.value);
      }

      if (subscriptionsResult.status === "fulfilled") {
        const subs = subscriptionsResult.value;
        const subscribed = subs.some(
          (sub) =>
            sub.status === "active" &&
            (sub.plan.type === "platform" ||
              (sub.plan.type === "creator" &&
                sub.plan.creatorId === creatorId)),
        );
        setIsSubscribed(subscribed);
      }

      if (merchResult.status === "fulfilled") {
        setMerchProducts(merchResult.value.items);
      }

      if (authResult.status === "fulfilled") {
        const { roles } = authResult.value;
        const isMember =
          membershipsResult.status === "fulfilled" &&
          membershipsResult.value.creators.some((membership) => membership.id === creatorId);
        setCanManage(roles.includes("admin") || isMember);
      }
    };

    void loadSupplementary();

    return () => {
      cancelled = true;
    };
  }, [creatorId, session.data]);

  const { items, nextCursor, isLoading, loadMore } =
    useCursorPagination<FeedItem>({
      buildUrl: (cursor) =>
        buildContentListUrl("/api/content", {
          creatorId,
          type: activeFilter,
          cursor,
        }),
      deps: [activeFilter, creatorId],
    });

  const handleFilterChange = (filter: ContentType | null) => {
    setActiveFilter(filter);
  };

  if (creator === null) return null;

  return (
    <div className={styles.detailPage}>
      <CreatorHeader
        creator={creator}
        plans={creatorPlans}
        isSubscribed={isSubscribed}
        canManage={canManage}
      />

      {liveChannel !== null && (
        <section className={styles.liveBanner} aria-label="Live stream status">
          <div className={styles.liveBannerStatus}>
            <span className={styles.liveDot} aria-hidden="true" />
            <strong className={styles.liveBadge}>Live Now</strong>
            <span>
              {creator.displayName} is streaming live
              {liveChannel.viewerCount > 0
                ? ` · ${liveChannel.viewerCount} viewer${liveChannel.viewerCount === 1 ? "" : "s"}`
                : ""}
            </span>
          </div>
          <Link
            to="/live"
            search={{ channel: liveChannel.id }}
            className={styles.liveBannerCta}
          >
            Watch live
          </Link>
        </section>
      )}

      {/* Content Section */}
      <section className={clsx(sectionStyles.section, styles.section)}>
        <h2 className={clsx(sectionStyles.sectionHeading, styles.sectionHeading)}>Content</h2>
        <FilterBar
          activeFilter={activeFilter}
          onFilterChange={handleFilterChange}
        />
        {isLoading && items.length === 0 ? (
          <p className={listingStyles.status}>Loading...</p>
        ) : items.length === 0 ? (
          <div className={listingStyles.empty}>
            <FileText size={32} aria-hidden="true" />
            <p>No content yet.</p>
          </div>
        ) : (
          <>
            <div className="content-grid">
              {items.map((item) => (
                <ContentCard key={item.id} item={item} />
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
      </section>

      {/* Upcoming Shows — omitted entirely when the creator has none */}
      {/* The page's section headings (Content, Upcoming Shows, Links, Merch) share one face. */}
      <CreatorShowsSection
        shows={shows}
        artistUrl={artistUrl}
        headingClassName={styles.sectionHeading}
      />

      <SocialLinksSection
        socialLinks={creator.socialLinks}
        headingClassName={styles.sectionHeading}
      />

      {/* Merch Section */}
      {merchProducts.length > 0 && (
        <section className={clsx(sectionStyles.section, styles.section)}>
          <h2 className={clsx(sectionStyles.sectionHeading, styles.sectionHeading)}>Merch</h2>
          <div className="content-grid">
            {merchProducts.map((product) => (
              <ProductCard key={product.handle} product={product} />
            ))}
          </div>
          <Link
            to="/merch"
            search={{ creatorId: creator.id }}
            className={styles.viewAllLink}
          >
            View all merch
          </Link>
        </section>
      )}
    </div>
  );
}
