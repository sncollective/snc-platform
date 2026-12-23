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
import { isApiServerError } from "../../../lib/errors.js";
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

const LIVE_CHANNEL_POLL_MS = 30_000;

/** What the profile's loader resolves to: the public shows payload (or its empty shape) and the creator's live-channel state. */
interface CreatorDetailLoaderData extends BandsintownPublicShowsResponse {
  /** The creator's own channel while they are on air with a playable stream; null otherwise. */
  readonly liveChannel: Channel | null;
  /** False when the streaming service refused the status request: the browser then never polls it. */
  readonly streamingAvailable: boolean;
}

/** The live-channel half of the loader data, resolved independently of the shows. */
type CreatorLiveState = Pick<CreatorDetailLoaderData, "liveChannel" | "streamingAvailable">;

const EMPTY_SHOWS: BandsintownPublicShowsResponse = { shows: [], artistUrl: null, lastSyncedAt: null };

/** What a refused streaming status resolves to: no banner, and no browser polling. */
const STREAMING_UNAVAILABLE: CreatorLiveState = { liveChannel: null, streamingAvailable: false };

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

/**
 * The creator's own channel while it is on air with a playable stream. A creator takeover of the
 * S/NC TV broadcast is a platform channel, so it is not theirs to link; a channel listed as
 * live without an HLS URL has nothing to play yet.
 *
 * `creatorIdentifier` is the profile URL's segment, which the API resolves as either the creator's
 * UUID or their handle (`findCreatorProfile`), so the channel's creator is matched on both the
 * same way, exactly. Comparing ids alone dropped the banner on every canonical `/creators/<handle>`
 * URL, which is what the site links to.
 */
function findCreatorLiveChannel(
  channels: ReadonlyArray<Channel>,
  creatorIdentifier: string,
): Channel | null {
  if (creatorIdentifier === "") return null;
  return (
    channels.find(
      (channel) =>
        channel.ownership === "creator" &&
        (channel.creator?.id === creatorIdentifier ||
          channel.creator?.handle === creatorIdentifier) &&
        channel.liveState === "live-creator" &&
        channel.hlsUrl !== null,
    ) ?? null
  );
}

export const Route = createFileRoute("/creators/$creatorId/")({
  // Shows and live-channel state are both supplementary, and each fails soft on its own so the
  // profile and the parent route's head() render regardless. The streaming status is read here,
  // server-side, so that a deployment without streaming never sends the browser to an endpoint
  // that answers 503: the refusal marks streaming unavailable and the page skips its polling.
  loader: async ({ params }): Promise<CreatorDetailLoaderData> => {
    // The URL segment, which names the creator by UUID or by handle; the shows endpoint and the
    // live-channel lookup both resolve it the same way the profile route above them does.
    const creatorIdentifier = params.creatorId;
    const [shows, live] = await Promise.all([
      fetchApiServer({
        data: `/api/creators/${encodeURIComponent(creatorIdentifier)}/shows`,
      })
        .then((payload) => {
          const parsed = safeParse(creatorShowsShape, payload);
          return parsed.success ? parsed.data : EMPTY_SHOWS;
        })
        .catch(() => EMPTY_SHOWS),
      (fetchApiServer({ data: "/api/streaming/status" }) as Promise<ChannelListResponse>)
        .then(
          (status): CreatorLiveState => ({
            liveChannel: findCreatorLiveChannel(status.channels, creatorIdentifier),
            streamingAvailable: true,
          }),
        )
        .catch(() => STREAMING_UNAVAILABLE),
    ]);
    return { ...shows, ...live };
  },
  component: CreatorDetailPage,
});

// ── Component ──

function CreatorDetailPage(): React.ReactElement | null {
  const creator = parentRoute.useLoaderData() as CreatorProfileResponse | null;
  const { shows, artistUrl, liveChannel: initialLiveChannel, streamingAvailable } =
    Route.useLoaderData();
  const creatorId = creator?.id ?? "";
  const session = useSession();
  const [activeFilter, setActiveFilter] = useState<ContentType | null>(null);
  const [creatorPlans, setCreatorPlans] = useState<SubscriptionPlan[]>([]);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [merchProducts, setMerchProducts] = useState<MerchProduct[]>([]);
  const [canManage, setCanManage] = useState(false);

  // The banner is seeded from the loader, so it is in the server-rendered markup with no client
  // flash, and follows the creator it describes: the route component is not remounted when the
  // handle in the URL changes, so a creator switch swaps in the new loader data during this very
  // render and a stale banner never outlives the profile it belongs to by a commit.
  const [live, setLive] = useState<{ readonly creatorId: string; readonly channel: Channel | null }>(
    () => ({ creatorId, channel: initialLiveChannel }),
  );
  if (live.creatorId !== creatorId) {
    setLive({ creatorId, channel: initialLiveChannel });
  }
  const liveChannel = live.channel;

  // Only a deployment whose streaming service answered in the loader is polled. A failed poll
  // withdraws the banner, since the page can no longer vouch that the stream is up; a 503 also
  // means the service has gone away, and stops the interval for good.
  useEffect(() => {
    if (creatorId === "" || !streamingAvailable) return;

    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | undefined;
    const refreshLiveChannel = async (): Promise<void> => {
      try {
        const status = await apiGet<ChannelListResponse>("/api/streaming/status");
        if (cancelled) return;
        setLive({ creatorId, channel: findCreatorLiveChannel(status.channels, creatorId) });
      } catch (error) {
        if (cancelled) return;
        setLive({ creatorId, channel: null });
        if (isApiServerError(error) && error.statusCode === 503) {
          clearInterval(interval);
        }
      }
    };
    interval = setInterval(() => {
      void refreshLiveChannel();
    }, LIVE_CHANNEL_POLL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [creatorId, streamingAvailable]);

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
