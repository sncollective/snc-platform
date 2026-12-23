import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { makeMockCreatorListItem } from "../../helpers/creator-fixtures.js";
import { makeMockFeedItem } from "../../helpers/content-fixtures.js";
import { makeMockPlan, makeMockUserSubscription } from "../../helpers/subscription-fixtures.js";
import { makeMockMerchProduct } from "../../helpers/merch-fixtures.js";
import { createRouterMock } from "../../helpers/router-mock.js";
import { createAuthMock } from "../../helpers/auth-mock.js";
import { createFormatMock } from "../../helpers/format-mock.js";
import { extractRoute } from "../../helpers/route-test-utils.js";

// ── Hoisted Mocks ──

const {
  mockUseLoaderData,
  mockPageLoader,
  mockFetchApiServer,
  mockFormatRelativeDate,
  mockUseSession,
  mockFetchPlans,
  mockFetchMySubscriptions,
  mockFetchProducts,
  mockFetchAuthState,
  mockApiGet,
  mockIsFeatureEnabled,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockPageLoader: vi.fn(),
  mockFetchApiServer: vi.fn(),
  mockFormatRelativeDate: vi.fn(),
  mockUseSession: vi.fn(),
  mockFetchPlans: vi.fn(),
  mockFetchMySubscriptions: vi.fn(),
  mockFetchProducts: vi.fn(),
  mockFetchAuthState: vi.fn(),
  mockApiGet: vi.fn(),
  mockIsFeatureEnabled: vi.fn(),
}));

// The parent `$creatorId` route supplies the profile; this route's own loader supplies shows.
vi.mock("@tanstack/react-router", () =>
  createRouterMock({
    useLoaderData: mockPageLoader,
    getRouteApi: () => ({ useLoaderData: mockUseLoaderData }),
    useNavigate: () => vi.fn(),
  }),
);

vi.mock("../../../src/lib/api-server.js", () => ({
  fetchApiServer: mockFetchApiServer,
}));

vi.mock("../../../src/lib/format.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../src/lib/format.js")>();
  return createFormatMock({ formatRelativeDate: mockFormatRelativeDate }, actual);
});

vi.mock("../../../src/lib/auth.js", () => ({
  ...createAuthMock({ useSession: mockUseSession }),
  fetchAuthState: mockFetchAuthState,
  GUEST_AUTH_STATE: { user: null, roles: [], isPatron: false },
}));

vi.mock("../../../src/lib/subscription.js", () => ({
  fetchPlans: mockFetchPlans,
  fetchMySubscriptions: mockFetchMySubscriptions,
}));

vi.mock("../../../src/lib/merch.js", () => ({
  fetchProducts: mockFetchProducts,
}));

vi.mock("../../../src/lib/config.js", () => ({
  DEMO_MODE: false,
  features: {},
  socialProviders: { google: false, apple: false, twitch: false, mastodon: false },
  isFeatureEnabled: mockIsFeatureEnabled,
}));

vi.mock("../../../src/lib/fetch-utils.js", () => ({
  apiGet: mockApiGet,
  apiMutate: vi.fn().mockResolvedValue(undefined),
  extractErrorMessage: vi.fn().mockResolvedValue("Error"),
  throwIfNotOk: vi.fn(),
}));

// ── Component Under Test ──

const { component: CreatorDetailPage, route: creatorDetailRoute } = extractRoute(
  () => import("../../../src/routes/creators/$creatorId/index.js"),
);

const NO_SHOWS = { shows: [], artistUrl: null, lastSyncedAt: null };

const LIVE_CHANNEL = {
  id: "channel-live-1",
  name: "Alice Live",
  ownership: "creator",
  role: "live-ingest",
  thumbnailUrl: null,
  hlsUrl: "https://srs.test/creator-creator-1.m3u8",
  viewerCount: 3,
  creator: {
    id: "creator-1",
    displayName: "Alice Music",
    handle: "alice",
    avatarUrl: null,
    avatar: null,
  },
  startedAt: "2026-01-01T00:00:00.000Z",
  nowPlaying: null,
  liveState: "live-creator",
} as const;

// ── Test Lifecycle ──

beforeEach(() => {
  vi.clearAllMocks();
  mockIsFeatureEnabled.mockReturnValue(true);
  mockPageLoader.mockReturnValue(NO_SHOWS);
  mockFormatRelativeDate.mockReturnValue("2h ago");
  mockUseSession.mockReturnValue({ data: { user: { id: "user-1" } } });
  mockFetchPlans.mockResolvedValue([]);
  mockFetchMySubscriptions.mockResolvedValue([]);
  mockFetchProducts.mockResolvedValue({ items: [], nextCursor: null });
  mockFetchAuthState.mockResolvedValue({ user: { id: "user-1" }, roles: [], isPatron: false });
  mockApiGet.mockImplementation((endpoint: string) => {
    if (endpoint === "/api/me/creators") return Promise.resolve({ creators: [] });
    if (endpoint === "/api/streaming/status") {
      return Promise.resolve({ channels: [], defaultChannelId: null });
    }
    return Promise.resolve({ isFollowing: false, followerCount: 0 });
  });
  mockUseLoaderData.mockReturnValue(
    makeMockCreatorListItem({
      id: "creator-1",
      displayName: "Alice Music",
      bio: "I make ambient music and soundscapes.",
      bannerUrl: "/api/creators/creator-1/banner",
      avatarUrl: "/api/creators/creator-1/avatar",
      contentCount: 5,
    }),
  );

  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            items: [
              makeMockFeedItem({
                id: "c1",
                title: "Track One",
                creatorId: "creator-1",
                creatorName: "Alice Music",
                type: "audio",
              }),
              makeMockFeedItem({
                id: "c2",
                title: "Video Post",
                creatorId: "creator-1",
                creatorName: "Alice Music",
                type: "video",
              }),
            ],
            nextCursor: null,
          }),
          { status: 200 },
        ),
      ),
    ),
  );
});

// ── Tests ──

describe("CreatorDetailPage", () => {
  it("shows an accessible Live Now banner and channel-specific watch CTA", async () => {
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === "/api/streaming/status") {
        return Promise.resolve({ channels: [LIVE_CHANNEL], defaultChannelId: LIVE_CHANNEL.id });
      }
      if (endpoint === "/api/me/creators") return Promise.resolve({ creators: [] });
      return Promise.resolve({ isFollowing: false, followerCount: 0 });
    });

    render(<CreatorDetailPage />);

    const banner = await screen.findByRole("region", { name: "Live stream status" });
    expect(banner).toHaveTextContent("Live Now");
    expect(banner).toHaveTextContent("Alice Music is streaming live · 3 viewers");
    expect(screen.getByRole("link", { name: "Watch live" })).toHaveAttribute(
      "href",
      "/live?channel=channel-live-1",
    );
  });

  it.each([
    ["offline", "offline"],
    ["scheduled playout", "scheduled-playout"],
    ["missing HLS", "live-creator"],
  ] as const)("hides the live banner for %s", async (_name, liveState) => {
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === "/api/streaming/status") {
        return Promise.resolve({
          channels: [{
            ...LIVE_CHANNEL,
            liveState,
            hlsUrl: liveState === "live-creator" ? null : LIVE_CHANNEL.hlsUrl,
          }],
          defaultChannelId: null,
        });
      }
      if (endpoint === "/api/me/creators") return Promise.resolve({ creators: [] });
      return Promise.resolve({ isFollowing: false, followerCount: 0 });
    });

    render(<CreatorDetailPage />);

    await waitFor(() => expect(mockApiGet).toHaveBeenCalledWith("/api/streaming/status"));
    expect(screen.queryByRole("region", { name: "Live stream status" })).toBeNull();
  });

  it("fails soft when streaming status is unavailable", async () => {
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === "/api/streaming/status") return Promise.reject(new Error("Unavailable"));
      if (endpoint === "/api/me/creators") return Promise.resolve({ creators: [] });
      return Promise.resolve({ isFollowing: false, followerCount: 0 });
    });

    render(<CreatorDetailPage />);

    await waitFor(() => expect(mockApiGet).toHaveBeenCalledWith("/api/streaming/status"));
    expect(screen.queryByRole("region", { name: "Live stream status" })).toBeNull();
  });

  it("resets a stale live banner immediately when the creator changes", async () => {
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === "/api/streaming/status") {
        return Promise.resolve({ channels: [LIVE_CHANNEL], defaultChannelId: LIVE_CHANNEL.id });
      }
      if (endpoint === "/api/me/creators") return Promise.resolve({ creators: [] });
      return Promise.resolve({ isFollowing: false, followerCount: 0 });
    });
    const view = render(<CreatorDetailPage />);
    await screen.findByRole("region", { name: "Live stream status" });

    mockUseLoaderData.mockReturnValue(makeMockCreatorListItem({
      id: "creator-2",
      displayName: "Other Creator",
    }));
    mockApiGet.mockImplementation((endpoint: string) => {
      if (endpoint === "/api/streaming/status") return new Promise(() => {});
      if (endpoint === "/api/me/creators") return Promise.resolve({ creators: [] });
      return Promise.resolve({ isFollowing: false, followerCount: 0 });
    });
    view.rerender(<CreatorDetailPage />);

    expect(screen.queryByRole("region", { name: "Live stream status" })).toBeNull();
  });

  it("renders creator header with display name", async () => {
    render(<CreatorDetailPage />);

    expect(
      screen.getByRole("heading", { level: 1, name: "Alice Music" }),
    ).toBeInTheDocument();
  });

  it("renders creator bio", async () => {
    render(<CreatorDetailPage />);

    expect(
      screen.getByText("I make ambient music and soundscapes."),
    ).toBeInTheDocument();
  });

  it("renders banner image", async () => {
    render(<CreatorDetailPage />);

    const banner = screen.getByRole("img", { name: "Alice Music banner" });
    expect(banner).toBeInTheDocument();
  });

  it("renders avatar image", async () => {
    render(<CreatorDetailPage />);

    const avatar = screen.getByRole("img", { name: "Alice Music avatar" });
    expect(avatar).toBeInTheDocument();
  });

  it("renders content section with filter bar", async () => {
    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "All" }),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Video" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Audio" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Written" }),
    ).toBeInTheDocument();
  });

  it("renders content cards after loading", async () => {
    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Track One")).toBeInTheDocument();
    });
    expect(screen.getByText("Video Post")).toBeInTheDocument();
  });

  it("fetches content with creatorId parameter", async () => {
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ items: [], nextCursor: null }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal("fetch", mockFetch);

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    const url = mockFetch.mock.calls[0]![0] as string;
    expect(url).toContain("/api/content");
    expect(url).toContain("creatorId=creator-1");
    expect(url).toContain("limit=12");
  });

  it("fetches filtered content when a filter is clicked", async () => {
    const user = userEvent.setup();
    const mockFetch = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            items: [
              makeMockFeedItem({
                id: "v1",
                type: "video",
                title: "Filtered Video",
              }),
            ],
            nextCursor: null,
          }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal("fetch", mockFetch);

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole("button", { name: "Video" }));

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    const secondCallUrl = mockFetch.mock.calls[1]![0] as string;
    expect(secondCallUrl).toContain("type=video");
    expect(secondCallUrl).toContain("creatorId=creator-1");
  });

  it("shows 'Load more' button when nextCursor is present", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              items: [makeMockFeedItem({ id: "c1" })],
              nextCursor: "eyJjdXJzb3IiOiAiYWJjIn0",
            }),
            { status: 200 },
          ),
        ),
      ),
    );

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Load more" }),
      ).toBeInTheDocument();
    });
  });

  it("hides 'Load more' button when nextCursor is null", async () => {
    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Track One")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("renders social links section when creator has links", async () => {
    mockUseLoaderData.mockReturnValue(
      makeMockCreatorListItem({
        id: "creator-1",
        displayName: "Alice Music",
        socialLinks: [
          { platform: "bandcamp", url: "https://alice.bandcamp.com" },
          { platform: "spotify", url: "https://open.spotify.com/artist/alice" },
        ],
      }),
    );

    render(<CreatorDetailPage />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Links" }),
    ).toBeInTheDocument();
    const links = screen.getAllByRole("link");
    const socialLinks = links.filter(
      (l) =>
        l.getAttribute("href") === "https://alice.bandcamp.com" ||
        l.getAttribute("href") === "https://open.spotify.com/artist/alice",
    );
    expect(socialLinks).toHaveLength(2);
  });

  it("hides social links section when creator has no links", async () => {
    mockUseLoaderData.mockReturnValue(
      makeMockCreatorListItem({
        id: "creator-1",
        displayName: "Alice Music",
        socialLinks: [],
      }),
    );

    render(<CreatorDetailPage />);

    // Content heading renders but Links heading does not
    await waitFor(() => {
      expect(screen.getByText("Content")).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("heading", { level: 2, name: "Links" }),
    ).toBeNull();
  });

  it("does not render 'Coming soon' placeholder", async () => {
    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Content")).toBeInTheDocument();
    });
    expect(screen.queryByText("Coming soon")).toBeNull();
  });

  it("shows merch section when creator has products", async () => {
    mockFetchProducts.mockResolvedValue({
      items: [
        makeMockMerchProduct({ handle: "tshirt-1", title: "Cool T-Shirt" }),
        makeMockMerchProduct({ handle: "hoodie-1", title: "Warm Hoodie" }),
      ],
      nextCursor: null,
    });

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Cool T-Shirt")).toBeInTheDocument();
    });
    expect(screen.getByText("Warm Hoodie")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Merch" }),
    ).toBeInTheDocument();
  });

  it("hides merch section when creator has no products", async () => {
    mockFetchProducts.mockResolvedValue({ items: [], nextCursor: null });

    render(<CreatorDetailPage />);

    // Wait for component to settle (content section loads)
    await waitFor(() => {
      expect(screen.getByText("Content")).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("heading", { level: 2, name: "Merch" }),
    ).toBeNull();
  });

  it("hides merch section on fetch failure", async () => {
    mockFetchProducts.mockRejectedValue(new Error("Network error"));

    render(<CreatorDetailPage />);

    // Wait for component to settle
    await waitFor(() => {
      expect(screen.getByText("Content")).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("heading", { level: 2, name: "Merch" }),
    ).toBeNull();
  });

  it("fetches merch products with creatorId and limit 6", async () => {
    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(mockFetchProducts).toHaveBeenCalledWith({
        creatorId: "creator-1",
        limit: 6,
      });
    });
  });

  it("renders 'View all merch' link to merch page with creatorId", async () => {
    mockFetchProducts.mockResolvedValue({
      items: [
        makeMockMerchProduct({ handle: "tshirt-1", title: "Cool T-Shirt" }),
      ],
      nextCursor: null,
    });

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("Cool T-Shirt")).toBeInTheDocument();
    });

    const viewAllLink = screen.getByText("View all merch");
    expect(viewAllLink).toBeInTheDocument();
    expect(viewAllLink.closest("a")).toHaveAttribute(
      "href",
      "/merch?creatorId=creator-1",
    );
  });

  it("shows empty state when creator has no content", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ items: [], nextCursor: null }),
            { status: 200 },
          ),
        ),
      ),
    );

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByText("No content yet.")).toBeInTheDocument();
    });
  });

  // ── New tests: subscription integration ──

  it("fetches creator plans on mount", async () => {
    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(mockFetchPlans).toHaveBeenCalledWith({ creatorId: "creator-1" });
    });
  });

  it("fetches user subscriptions when authenticated", async () => {
    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(mockFetchMySubscriptions).toHaveBeenCalled();
    });
  });

  it("does not fetch subscriptions when not authenticated", async () => {
    mockUseSession.mockReturnValue({ data: null });
    render(<CreatorDetailPage />);

    // Wait for plans to load (confirming component rendered)
    await waitFor(() => {
      expect(mockFetchPlans).toHaveBeenCalled();
    });
    expect(mockFetchMySubscriptions).not.toHaveBeenCalled();
  });

  it("passes plans and isSubscribed to CreatorHeader", async () => {
    const testPlan = makeMockPlan({
      id: "plan-creator-1",
      type: "creator",
      creatorId: "creator-1",
    });
    mockFetchPlans.mockResolvedValue([testPlan]);
    mockFetchMySubscriptions.mockResolvedValue([
      makeMockUserSubscription({
        status: "active",
        plan: { ...testPlan },
      }),
    ]);

    render(<CreatorDetailPage />);

    // When subscribed, the "Subscribed" badge should appear
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /subscribed/i })).toBeInTheDocument();
    });
  });

  it("shows subscribe button when plans exist and user is not subscribed", async () => {
    mockFetchPlans.mockResolvedValue([
      makeMockPlan({ type: "creator", creatorId: "creator-1" }),
    ]);
    mockFetchMySubscriptions.mockResolvedValue([]);

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /subscribe/i })).toBeInTheDocument();
    });
  });

  it("hides subscribe button when creator has no plans", async () => {
    mockFetchPlans.mockResolvedValue([]);

    render(<CreatorDetailPage />);

    // Wait for component to settle
    await waitFor(() => {
      expect(screen.getByText("Content")).toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /subscribe/i })).toBeNull();
  });

  it("shows Manage to a creator member with no organisation role", async () => {
    mockApiGet.mockImplementation((endpoint: string) =>
      Promise.resolve(
        endpoint === "/api/me/creators"
          ? { creators: [{ id: "creator-1" }] }
          : { isFollowing: false, followerCount: 0 },
      ),
    );

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Manage" })).toBeInTheDocument();
    });
    expect(mockApiGet).toHaveBeenCalledWith("/api/me/creators");
  });

  it("shows Manage to an organisation admin who is not a creator member", async () => {
    mockFetchAuthState.mockResolvedValue({
      user: { id: "user-1" },
      roles: ["admin"],
      isPatron: false,
    });

    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Manage" })).toBeInTheDocument();
    });
  });

  it("hides Manage from a non-member with a non-admin organisation role", async () => {
    mockFetchAuthState.mockResolvedValue({
      user: { id: "user-1" },
      roles: ["stakeholder"],
      isPatron: false,
    });
    mockFetchPlans.mockResolvedValue([
      makeMockPlan({ type: "creator", creatorId: "creator-1" }),
    ]);

    render(<CreatorDetailPage />);

    await screen.findByRole("button", { name: /subscribe/i });
    expect(screen.queryByRole("link", { name: "Manage" })).toBeNull();
    expect(mockApiGet).toHaveBeenCalledWith("/api/me/creators");
  });

  it("hides Manage from a logged-out visitor without fetching memberships", async () => {
    mockUseSession.mockReturnValue({ data: null });
    mockFetchPlans.mockResolvedValue([
      makeMockPlan({ type: "creator", creatorId: "creator-1" }),
    ]);

    render(<CreatorDetailPage />);

    await screen.findByRole("link", { name: /subscribe/i });
    expect(mockApiGet).not.toHaveBeenCalledWith("/api/me/creators");
    expect(screen.queryByRole("link", { name: "Manage" })).toBeNull();
  });


  // ── Upcoming shows from Bandsintown ──

  it("renders upcoming shows between Content and Links with venue-local dates and safe links", () => {
    mockUseLoaderData.mockReturnValue(
      makeMockCreatorListItem({
        id: "creator-1",
        displayName: "Alice Music",
        socialLinks: [{ platform: "bandcamp", url: "https://alice.bandcamp.com" }],
      }),
    );
    mockPageLoader.mockReturnValue({
      shows: [
        {
          id: "show-1",
          title: "Live at the Mishawaka",
          description: "",
          localDatetime: "2096-08-15T22:00:00",
          startsAt: "2096-08-15T22:00:00.000Z",
          venueName: "The Mishawaka",
          venueCity: "Bellvue",
          venueRegion: "CO",
          venueCountry: "United States",
          venueType: "Venue",
          eventUrl: "https://www.bandsintown.com/e/139838659",
          ticketUrl: "https://tickets.example/139838659",
          lineup: [],
        },
        {
          id: "show-2",
          title: "Acoustic set",
          description: "",
          localDatetime: "2096-09-02T19:00:00",
          startsAt: "2096-09-02T19:00:00.000Z",
          venueName: "The Aggie",
          venueCity: "Fort Collins",
          venueRegion: "CO",
          venueCountry: "United States",
          venueType: "Venue",
          eventUrl: "https://www.bandsintown.com/e/2",
          ticketUrl: null,
          lineup: [],
        },
      ],
      artistUrl: "https://www.bandsintown.com/a/15532000-animal-future",
      lastSyncedAt: "2096-08-01T12:00:00.000Z",
    });

    render(<CreatorDetailPage />);

    const heading = screen.getByRole("heading", { level: 2, name: "Upcoming Shows" });
    const content = screen.getByRole("heading", { level: 2, name: "Content" });
    const links = screen.getByRole("heading", { level: 2, name: "Links" });
    expect(content.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(heading.compareDocumentPosition(links) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    // The venue-local date is rendered as-is: August 15 even though `startsAt` says otherwise in a browser east of UTC.
    expect(screen.getByText("Aug 15, 2096")).toHaveAttribute("dateTime", "2096-08-15T22:00:00");
    expect(screen.getByText("Sep 2, 2096")).toBeInTheDocument();
    expect(screen.getByText("Bellvue, CO, United States")).toBeInTheDocument();

    const tickets = screen.getByRole("link", { name: "Tickets for Live at the Mishawaka (opens in new tab)" });
    expect(tickets).toHaveAttribute("href", "https://tickets.example/139838659");
    expect(tickets).toHaveAttribute("rel", "noopener noreferrer");
    const rsvp = screen.getByRole("link", { name: "RSVP for Acoustic set (opens in new tab)" });
    expect(rsvp).toHaveAttribute("href", "https://www.bandsintown.com/e/2");

    const attribution = screen.getByRole("link", { name: "More on Bandsintown ↗" });
    expect(attribution).toHaveAttribute("href", "https://www.bandsintown.com/a/15532000-animal-future");
    expect(attribution).toHaveAttribute("target", "_blank");
  });

  it("omits the shows section and attribution when the creator has no upcoming shows", async () => {
    render(<CreatorDetailPage />);

    await waitFor(() => screen.getByText("Content"));
    expect(screen.queryByRole("heading", { level: 2, name: "Upcoming Shows" })).toBeNull();
    expect(screen.queryByRole("link", { name: "More on Bandsintown ↗" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Alice Music" })).toBeInTheDocument();
  });

  it("still renders the profile when the shows loader resolved to the empty shape", async () => {
    mockPageLoader.mockReturnValue(NO_SHOWS);

    render(<CreatorDetailPage />);

    await waitFor(() => screen.getByText("Track One"));
    expect(screen.getByRole("heading", { level: 1, name: "Alice Music" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2, name: "Upcoming Shows" })).toBeNull();
  });
});

// ── Loader ──

type ShowsLoader = (ctx: { params: { creatorId: string } }) => Promise<{
  shows: readonly unknown[];
  artistUrl: string | null;
  lastSyncedAt: string | null;
}>;

describe("CreatorDetailPage shows loader", () => {
  it("fetches the public shows endpoint for the creator and returns its payload", async () => {
    const payload = {
      shows: [{ id: "s1", title: "Show", description: "", localDatetime: "2096-08-15T22:00:00", startsAt: "2096-08-15T22:00:00.000Z", venueName: "V", venueCity: "", venueRegion: "", venueCountry: "", venueType: "Venue", eventUrl: null, ticketUrl: null, lineup: [] }],
      artistUrl: "https://www.bandsintown.com/a/1",
      lastSyncedAt: "2096-08-01T12:00:00.000Z",
    };
    mockFetchApiServer.mockResolvedValue(payload);

    const data = await (creatorDetailRoute.loader as ShowsLoader)({ params: { creatorId: "creator-1" } });

    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/creators/creator-1/shows" });
    expect(data).toEqual(payload);
  });

  it("encodes the creator identifier in the endpoint path", async () => {
    mockFetchApiServer.mockResolvedValue(NO_SHOWS);

    await (creatorDetailRoute.loader as ShowsLoader)({ params: { creatorId: "animal/future" } });

    expect(mockFetchApiServer).toHaveBeenCalledWith({ data: "/api/creators/animal%2Ffuture/shows" });
  });

  it("degrades to the empty shape when the shows endpoint fails or returns a malformed payload", async () => {
    mockFetchApiServer.mockRejectedValueOnce(new Error("Service unavailable"));
    expect(await (creatorDetailRoute.loader as ShowsLoader)({ params: { creatorId: "creator-1" } })).toEqual(NO_SHOWS);

    mockFetchApiServer.mockResolvedValueOnce({ shows: "not-a-list" });
    expect(await (creatorDetailRoute.loader as ShowsLoader)({ params: { creatorId: "creator-1" } })).toEqual(NO_SHOWS);

    // The loader's zod/mini mirror refuses what the shared schema refuses: an impossible
    // venue-local date, a non-Bandsintown event page, and an unsafe ticket link scheme.
    const show = { id: "s1", title: "Show", description: "", localDatetime: "2096-08-15T22:00:00", startsAt: "2096-08-15T22:00:00.000Z", venueName: "V", venueCity: "", venueRegion: "", venueCountry: "", venueType: "Venue", eventUrl: null, ticketUrl: null, lineup: [] };
    for (const malformed of [
      { shows: [{ ...show, localDatetime: "2096-02-30T22:00:00" }], artistUrl: null, lastSyncedAt: null },
      { shows: [{ ...show, eventUrl: "https://example.com/not-bandsintown" }], artistUrl: null, lastSyncedAt: null },
      { shows: [{ ...show, ticketUrl: "javascript:alert(1)" }], artistUrl: null, lastSyncedAt: null },
      { shows: [], artistUrl: null, lastSyncedAt: "yesterday" },
    ]) {
      mockFetchApiServer.mockResolvedValueOnce(malformed);
      expect(await (creatorDetailRoute.loader as ShowsLoader)({ params: { creatorId: "creator-1" } })).toEqual(NO_SHOWS);
    }

    mockFetchApiServer.mockResolvedValueOnce({ shows: [{ id: "s1", localDatetime: "2026-13-45T99:99:99" }], artistUrl: null, lastSyncedAt: null });
    expect(await (creatorDetailRoute.loader as ShowsLoader)({ params: { creatorId: "creator-1" } })).toEqual(NO_SHOWS);
  });

  it("does not change how the page is titled: the route adds no head of its own", () => {
    expect("head" in creatorDetailRoute).toBe(false);
  });

  it("skips merch and subscription API calls when those feature flags are disabled", async () => {
    mockIsFeatureEnabled.mockReturnValue(false);
    render(<CreatorDetailPage />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    });
    expect(mockFetchProducts).not.toHaveBeenCalled();
    expect(mockFetchPlans).not.toHaveBeenCalled();
    expect(mockFetchMySubscriptions).not.toHaveBeenCalled();
  });
});
