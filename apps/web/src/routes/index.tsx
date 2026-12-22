import { createFileRoute } from "@tanstack/react-router";
import { useNavigate } from "@tanstack/react-router";
import type React from "react";
import { useState, useCallback } from "react";
import type {
  CreatorListResponse,
  FeedResponse,
  FounderConfigResponse,
  SubscriptionPlan,
  ChannelListResponse,
  UpcomingEventsResponse,
  UpcomingEvent,
} from "@snc/shared";
import { FounderConfigResponseSchema } from "@snc/shared";

import { RouteErrorBoundary } from "../components/error/route-error-boundary.js";
import { fetchApiServer } from "../lib/api-server.js";
import { isFeatureEnabled, isMinimalLaunchMode } from "../lib/config.js";
import { DISABLED_FOUNDER_CONFIG } from "../lib/founder.js";
import { ssrLogger } from "../lib/logger.js";
import { apiMutate } from "../lib/fetch-utils.js";
import { usePlatformAuth } from "../hooks/use-platform-auth.js";
import { LaunchLanding } from "../components/landing/launch-landing.js";
import { LAUNCH_LANDING_COPY } from "../components/landing/launch-landing-copy.js";
import { HeroSection } from "../components/landing/hero-section.js";
import { WhatsOn } from "../components/landing/whats-on.js";
import { RECENT_CONTENT_LIMIT, RecentContent } from "../components/landing/recent-content.js";
import { ComingUp } from "../components/landing/coming-up.js";
import { FeaturedCreators } from "../components/landing/featured-creators.js";
import { LandingPricing } from "../components/landing/landing-pricing.js";

export interface LandingData {
  creators: CreatorListResponse["items"];
  recentContent: FeedResponse["items"];
  plans: SubscriptionPlan[];
  /** Runtime Founder checkout config; `enabled: false` when the flag or the switch is off, or the fetch failed. */
  founderConfig: FounderConfigResponse;
  channels: ChannelListResponse;
  upcomingEvents: UpcomingEventsResponse["items"];
}

// ── Private Constants ──

const TITLE = "S/NC - Signal to Noise Collective";

/** The full platform's search and share description. */
const FULL_DESCRIPTION =
  "A platform cooperative offering media services to creators and connecting artists to fans.";

const siteUrl = (import.meta.env.VITE_SITE_URL ?? "https://s-nc.org").replace(/\/$/, "");
const launchOgImageUrl = `${siteUrl}/og/launch.png`;

/** What the loader returns when the launch landing has nothing to fetch for. */
const EMPTY_LANDING_DATA: LandingData = {
  creators: [],
  recentContent: [],
  plans: [],
  founderConfig: DISABLED_FOUNDER_CONFIG,
  channels: { channels: [], defaultChannelId: null },
  upcomingEvents: [],
};

/** The minimal launch landing's metadata: no claim about a cooperative legal entity. */
const launchHead = () => ({
  meta: [
    { title: TITLE },
    { name: "description", content: LAUNCH_LANDING_COPY.page.description },
    { property: "og:title", content: TITLE },
    { property: "og:description", content: LAUNCH_LANDING_COPY.page.description },
    { property: "og:type", content: "website" },
    { property: "og:url", content: `${siteUrl}/` },
    { property: "og:image", content: launchOgImageUrl },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: TITLE },
    { name: "twitter:description", content: LAUNCH_LANDING_COPY.page.description },
    { name: "twitter:image", content: launchOgImageUrl },
  ],
  links: [{ rel: "canonical", href: "https://s-nc.org/" }],
});

const fullHead = () => ({
  meta: [
    { title: TITLE },
    { name: "description", content: FULL_DESCRIPTION },
    { property: "og:title", content: TITLE },
    { property: "og:description", content: FULL_DESCRIPTION },
    { property: "og:type", content: "website" },
  ],
  links: [{ rel: "canonical", href: "https://s-nc.org/" }],
});

export const Route = createFileRoute("/")({
  errorComponent: RouteErrorBoundary,
  loader: async (): Promise<LandingData> => {
    // The launch landing renders none of the full platform's sections, so it fetches none of their data.
    if (isMinimalLaunchMode()) return EMPTY_LANDING_DATA;

    const [creators, recentContent, plans, founderConfig, channels, upcomingEvents] =
      await Promise.all([
      (
        fetchApiServer({
          data: "/api/creators?limit=8",
        }) as Promise<CreatorListResponse>
      )
        .then((r) => r.items)
        .catch((e: unknown) => {
          ssrLogger.warn({ error: e instanceof Error ? e.message : String(e) }, "Failed to load featured creators");
          return [] as CreatorListResponse["items"];
        }),
      (
        fetchApiServer({
          data: `/api/content?limit=${RECENT_CONTENT_LIMIT}`,
        }) as Promise<FeedResponse>
      )
        .then((r) => r.items)
        .catch((e: unknown) => {
          ssrLogger.warn({ error: e instanceof Error ? e.message : String(e) }, "Failed to load recent content");
          return [] as FeedResponse["items"];
        }),
      isFeatureEnabled("subscription")
        ? (
            fetchApiServer({
              data: "/api/subscriptions/plans?type=platform",
            }) as Promise<{ plans: SubscriptionPlan[] }>
          )
            .then((r) => r.plans)
            .catch((e: unknown) => {
              ssrLogger.warn({ error: e instanceof Error ? e.message : String(e) }, "Failed to load pricing plans");
              return [] as SubscriptionPlan[];
            })
        : ([] as SubscriptionPlan[]),
      // Founder checkout config (always mounted on the API). Off reads as `enabled: false`.
      isFeatureEnabled("subscription")
        ? (fetchApiServer({ data: "/api/subscriptions/founder/config" }) as Promise<unknown>)
            .then((raw) => {
              const parsed = FounderConfigResponseSchema.safeParse(raw);
              return parsed.success ? parsed.data : DISABLED_FOUNDER_CONFIG;
            })
            .catch((e: unknown) => {
              ssrLogger.warn(
                { error: e instanceof Error ? e.message : String(e) },
                "Failed to load Founder config",
              );
              return DISABLED_FOUNDER_CONFIG;
            })
        : DISABLED_FOUNDER_CONFIG,
      // Streaming status (no auth needed)
      (fetchApiServer({ data: "/api/streaming/status" }) as Promise<ChannelListResponse>)
        .catch((e: unknown) => {
          ssrLogger.warn({ error: e instanceof Error ? e.message : String(e) }, "Failed to load streaming status");
          return { channels: [], defaultChannelId: null } as ChannelListResponse;
        }),
      // Upcoming events (no auth needed)
      (fetchApiServer({ data: "/api/events/upcoming?limit=5" }) as Promise<UpcomingEventsResponse>)
        .then((r) => r.items)
        .catch((e: unknown) => {
          ssrLogger.warn({ error: e instanceof Error ? e.message : String(e) }, "Failed to load upcoming events");
          return [] as UpcomingEventsResponse["items"];
        }),
    ]);
    return { creators, recentContent, plans, founderConfig, channels, upcomingEvents };
  },
  head: () => (isMinimalLaunchMode() ? launchHead() : fullHead()),
  component: LandingPage,
});

// ── Components ──

/** The launch mode is fixed at build time, so this page is one of two landings. */
function LandingPage(): React.ReactElement {
  return isMinimalLaunchMode() ? <LaunchLanding /> : <FullLandingPage />;
}

function FullLandingPage(): React.ReactElement {
  const data = Route.useLoaderData();
  const navigate = useNavigate();
  const { isAuthenticated } = usePlatformAuth();

  const [events, setEvents] = useState<UpcomingEvent[]>(data.upcomingEvents);
  const [remindingEventId, setRemindingEventId] = useState<string | null>(null);

  const handleToggleRemind = useCallback(
    async (eventId: string) => {
      if (!isAuthenticated) {
        void navigate({ to: "/login" });
        return;
      }

      const prev = events;
      setRemindingEventId(eventId);

      // Optimistic update
      setEvents((current) =>
        current.map((e) => (e.id === eventId ? { ...e, reminded: !e.reminded } : e)),
      );

      try {
        const result = await apiMutate<{ reminded: boolean }>(
          `/api/events/${eventId}/remind`,
          { method: "POST" },
        );
        // Reconcile with server response
        setEvents((current) =>
          current.map((e) => (e.id === eventId ? { ...e, reminded: result.reminded } : e)),
        );
      } catch {
        // Revert optimistic update on error
        setEvents(prev);
      } finally {
        setRemindingEventId(null);
      }
    },
    [isAuthenticated, events, navigate],
  );

  return (
    <>
      <HeroSection plans={data.plans} founderConfig={data.founderConfig} />
      <WhatsOn channels={data.channels} />
      <RecentContent items={data.recentContent} />
      <ComingUp
        events={events}
        onToggleRemind={(eventId) => void handleToggleRemind(eventId)}
        remindingEventId={remindingEventId}
      />
      <FeaturedCreators creators={data.creators} />
      {isFeatureEnabled("subscription") && (
        <LandingPricing plans={data.plans} founderConfig={data.founderConfig} />
      )}
    </>
  );
}
