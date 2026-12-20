import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import { DESTINATION_NOT_CREATED_SEARCH_PARAM } from "@snc/shared";

import { ApiServerError } from "../../../../../src/lib/errors.js";

import { extractRoute } from "../../../../helpers/route-test-utils.js";
import { createRouterMock } from "../../../../helpers/router-mock.js";

// ── Hoisted Mocks ──

const {
  mockUseLoaderData,
  mockUseParams,
  mockUseSearch,
  mockFetchStreamKeys,
  mockCreateStreamKey,
  mockRevokeStreamKey,
  mockApiMutate,
  mockNavigateExternal,
} = vi.hoisted(() => ({
  mockUseLoaderData: vi.fn(),
  mockUseParams: vi.fn(),
  mockUseSearch: vi.fn(),
  mockFetchStreamKeys: vi.fn(),
  mockCreateStreamKey: vi.fn(),
  mockRevokeStreamKey: vi.fn(),
  mockApiMutate: vi.fn(),
  mockNavigateExternal: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => {
  const base = createRouterMock({
    getRouteApi: () => ({
      useLoaderData: mockUseLoaderData,
      useParams: mockUseParams,
      useRouteContext: () => ({}),
    }),
  });
  // Override createFileRoute to also attach useParams + useLoaderData + useSearch on the Route object
  base.createFileRoute = () => (routeOptions: Record<string, unknown>) => ({
    ...routeOptions,
    useLoaderData: mockUseLoaderData,
    useParams: mockUseParams,
    useSearch: mockUseSearch,
  });
  return base;
});

vi.mock("../../../../../src/lib/streaming.js", () => ({
  fetchStreamKeys: mockFetchStreamKeys,
  createStreamKey: mockCreateStreamKey,
  revokeStreamKey: mockRevokeStreamKey,
  fetchCreatorSimulcastDestinations: vi.fn().mockResolvedValue({ destinations: [] }),
  createCreatorSimulcastDestination: vi.fn(),
  updateCreatorSimulcastDestination: vi.fn(),
  deleteCreatorSimulcastDestination: vi.fn(),
}));

vi.mock("../../../../../src/lib/fetch-utils.js", () => ({
  apiMutate: mockApiMutate,
}));

vi.mock("../../../../../src/lib/url.js", () => ({
  navigateExternal: mockNavigateExternal,
}));

// ── Component Under Test ──

const { component: StreamingPage, route } = extractRoute(
  () => import("../../../../../src/routes/creators/$creatorId/manage/streaming.js"),
);

/** The route's real search validation, parsed the way the router does; `route` is populated in `beforeAll`. */
const validateSearch = (search: Record<string, unknown>): Record<string, unknown> =>
  (route.validateSearch as { parse: (input: Record<string, unknown>) => Record<string, unknown> }).parse(
    search,
  );

// ── Test Lifecycle ──

beforeEach(() => {
  mockUseParams.mockReturnValue({ creatorId: "creator-123" });
  mockUseSearch.mockReturnValue({});
  mockFetchStreamKeys.mockResolvedValue({ keys: [] });
  mockCreateStreamKey.mockReset();
  mockRevokeStreamKey.mockReset();
  mockApiMutate.mockReset();
  mockNavigateExternal.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ── Helpers ──

/** The fake keys the create endpoint hands back in these tests. */
const CREATED_KEY = { name: "New Key", rawKey: "sk_test_stream_key" };
const SECOND_KEY = { name: "Second Key", rawKey: "sk_second_raw_key_value" };
const RAW_KEY = CREATED_KEY.rawKey;
const SERVER_URL = "rtmp://stream.s-nc.tv/live";
const OBS_STREAM_KEY = `creator-creator-123?key=${RAW_KEY}`;
const MASK = "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022";

function makeKey(overrides: Record<string, unknown> = {}) {
  return {
    id: "key-1",
    name: "OBS Home",
    keyPrefix: "sk_a1b2c3d4e",
    createdAt: "2026-03-01T00:00:00.000Z",
    revokedAt: null,
    ...overrides,
  };
}

/** The text of every `<code>` element on the page, in document order. */
function codeTexts(): string[] {
  return Array.from(document.querySelectorAll("code")).map((node) => node.textContent ?? "");
}

/** A clipboard whose writes the test can read. */
function mockClipboard() {
  const mockWriteText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText: mockWriteText } });
  return mockWriteText;
}

/** Create a key as the owner and wait for the one-time banner. */
async function createKey(name: string, rawKey: string): Promise<void> {
  mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
  mockCreateStreamKey.mockResolvedValue({ ...makeKey({ name }), rawKey });
  mockFetchStreamKeys.mockResolvedValue({ keys: [] });

  render(<StreamingPage />);

  fireEvent.change(await screen.findByRole("textbox", { name: "Stream key name" }), { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: "Create Key" }));
  await screen.findByRole("button", { name: "Copy raw key" });
}

// ── Tests ──

describe("StreamingPage", () => {
  it("renders create form for owner", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });

    render(<StreamingPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Create Key" })).toBeInTheDocument();
    });
    expect(screen.getByRole("textbox", { name: "Stream key name" })).toBeInTheDocument();
    // No connect outcome in the search means no notice about a destination.
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says the destination was not created when the connect landing search names the platform", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockUseSearch.mockReturnValue({ [DESTINATION_NOT_CREATED_SEARCH_PARAM]: "youtube" });

    render(<StreamingPage />);

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent(
      "The YouTube destination was not created automatically. " +
        "Review your simulcast destinations below and add it yourself if it is missing.",
    );
  });

  it("renders create form for admin", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "viewer", isAdmin: true });

    render(<StreamingPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Create Key" })).toBeInTheDocument();
    });
  });

  it("shows permission message for non-owner", () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "editor", isAdmin: false });

    render(<StreamingPage />);

    expect(screen.getByText("Only creator owners can manage stream keys.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create Key" })).toBeNull();
    // The non-owner branch must still carry the page H1 — a headingless page
    // fails WCAG 1.3.1 (the owner branch is not the only render path).
    expect(screen.getByRole("heading", { level: 1, name: "Streaming" })).toBeInTheDocument();
  });

  it("reads the platform of a destination that was not auto-created from the search", () => {
    expect(validateSearch({ [DESTINATION_NOT_CREATED_SEARCH_PARAM]: "twitch" })).toEqual({
      [DESTINATION_NOT_CREATED_SEARCH_PARAM]: "twitch",
    });
  });

  it("reads an unknown not-created platform as absent so the page still loads", () => {
    const search = validateSearch({ [DESTINATION_NOT_CREATED_SEARCH_PARAM]: "myspace" });

    expect(search[DESTINATION_NOT_CREATED_SEARCH_PARAM]).toBeUndefined();
  });

  it("lists active keys", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockFetchStreamKeys.mockResolvedValue({
      keys: [makeKey({ name: "OBS Home" })],
    });

    render(<StreamingPage />);

    await waitFor(() => {
      expect(screen.getByText("OBS Home")).toBeInTheDocument();
    });
    expect(screen.getByText("Active Keys")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Revoke key OBS Home" })).toBeInTheDocument();
  });

  it("ends an active and a revoked key prefix with a real ellipsis, never an escape sequence", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockFetchStreamKeys.mockResolvedValue({
      keys: [
        makeKey({ id: "key-1", name: "OBS Home" }),
        makeKey({ id: "key-2", name: "Old Phone", revokedAt: "2026-03-26T00:00:00.000Z" }),
      ],
    });

    render(<StreamingPage />);

    await waitFor(() => {
      expect(screen.getByText("Revoked Keys")).toBeInTheDocument();
    });
    // One prefix per list, each ended by the ellipsis character.
    const prefix = makeKey().keyPrefix;
    expect(codeTexts()).toEqual([`${prefix}…`, `${prefix}…`]);
    expect(document.body.innerHTML).not.toContain("\\u");
  });

  // ── Streaming account connect ──
  // The connect buttons start an OAuth flow the server may not be able to offer: the API
  // answers 503 when a platform's credentials are not configured on the deployment.

  it("leaves for the platform's authorization page when the connect start succeeds", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockApiMutate.mockResolvedValue({ authorizationUrl: "https://id.twitch.tv/oauth2/authorize?state=s" });

    render(<StreamingPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Connect Twitch" }));

    await waitFor(() => {
      expect(mockNavigateExternal).toHaveBeenCalledWith(
        "https://id.twitch.tv/oauth2/authorize?state=s",
      );
    });
    expect(mockApiMutate).toHaveBeenCalledWith("/api/streaming/connect/twitch/start", {
      method: "POST",
      body: { creatorId: "creator-123" },
    });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says the platform is not configured instead of failing silently on a 503", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockApiMutate.mockRejectedValue(
      new ApiServerError("YouTube is not configured", 503, "YOUTUBE_NOT_CONFIGURED"),
    );

    render(<StreamingPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Connect YouTube" }));

    const notice = await screen.findByRole("alert");
    expect(notice).toHaveTextContent(
      "Couldn't connect to YouTube: YouTube is not configured. " +
        "You can still add the destination manually below.",
    );
    // The button is usable again rather than stuck on its connecting state.
    expect(screen.getByRole("button", { name: "Connect YouTube" })).toBeEnabled();
  });

  it("reports any other refused connect request with the API's message", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockApiMutate.mockRejectedValue(new ApiServerError("Too many requests", 429, "RATE_LIMITED"));

    render(<StreamingPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Connect Twitch" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't connect to Twitch: Too many requests.");
    expect(screen.queryByText(/add the destination manually/)).toBeNull();
  });

  it("avoids double periods when a connect error has no message or ends with a period", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockApiMutate
      .mockRejectedValueOnce(new Error(""))
      .mockRejectedValueOnce(new ApiServerError("YouTube is not configured.", 503, "YOUTUBE_NOT_CONFIGURED"));

    render(<StreamingPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Connect Twitch" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /^Couldn't connect to Twitch: Something went wrong\.$/,
    );

    fireEvent.click(screen.getByRole("button", { name: "Connect YouTube" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /^Couldn't connect to YouTube: YouTube is not configured\. You can still add the destination manually below\.$/,
    );
  });

  it("clears an earlier connect failure when the next attempt starts", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockApiMutate.mockRejectedValueOnce(new ApiServerError("Twitch is not configured", 503, "TWITCH_NOT_CONFIGURED"));
    render(<StreamingPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect Twitch" }));
    await screen.findByRole("alert");

    let resolveStart: (value: { authorizationUrl: string }) => void = () => {};
    mockApiMutate.mockReturnValueOnce(new Promise((resolve) => { resolveStart = resolve; }));
    fireEvent.click(screen.getByRole("button", { name: "Connect Twitch" }));

    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByRole("button", { name: "Connecting to Twitch…" })).toBeDisabled();
  });

  it("masks a new key by default: neither the raw key nor `?key=` reaches the DOM", async () => {
    await createKey("New Key", RAW_KEY);

    // The banner is up, with the Server value visible and the OBS field masked.
    expect(screen.getByText(SERVER_URL)).toBeInTheDocument();
    expect(screen.getByText(MASK)).toBeInTheDocument();
    for (const label of ["Copy Server URL", "Copy OBS Stream Key", "Copy raw key", "Reveal OBS stream key"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    // Text, markup, and every attribute (title, aria-label included): a screenshot or
    // screen share of the banner shows no credential.
    expect(document.body.textContent).not.toContain(RAW_KEY);
    expect(document.body.textContent).not.toContain("?key=");
    expect(document.body.innerHTML).not.toContain(RAW_KEY);
    expect(document.body.innerHTML).not.toContain("?key=");
    expect(mockCreateStreamKey).toHaveBeenCalledWith("creator-123", "New Key");
  });

  it("shows the Server value and copies exactly it, with no stream name or key", async () => {
    const mockWriteText = mockClipboard();
    await createKey("New Key", RAW_KEY);

    expect(screen.getByText(SERVER_URL)).toHaveTextContent(/^rtmp:\/\/stream\.s-nc\.tv\/live$/);
    fireEvent.click(screen.getByRole("button", { name: "Copy Server URL" }));

    await waitFor(() => {
      expect(mockWriteText).toHaveBeenCalledTimes(1);
    });
    expect(mockWriteText).toHaveBeenCalledWith(SERVER_URL);
    expect(document.body.innerHTML).not.toContain(RAW_KEY);
    expect(screen.getByText("Copied!")).toBeInTheDocument();
  });

  it("copies an OBS-compatible stream key while masked, without revealing it", async () => {
    const mockWriteText = mockClipboard();
    await createKey("New Key", RAW_KEY);

    fireEvent.click(screen.getByRole("button", { name: "Copy OBS Stream Key" }));

    await waitFor(() => {
      expect(mockWriteText).toHaveBeenCalledWith(OBS_STREAM_KEY);
    });
    // The credential stays out of the DOM, and the value OBS publishes from it is the
    // URL the on_publish callback parses the key from.
    expect(document.body.textContent).not.toContain(RAW_KEY);
    expect(document.body.innerHTML).not.toContain("?key=");
    expect(screen.getByText(MASK)).toBeInTheDocument();
    const copiedObsStreamKey = mockWriteText.mock.calls[0]?.[0] as string;
    expect(`${SERVER_URL}/${copiedObsStreamKey}`).toBe(
      `rtmp://stream.s-nc.tv/live/creator-creator-123?key=${RAW_KEY}`,
    );
  });

  it("copies only the raw key on request, without revealing it", async () => {
    const mockWriteText = mockClipboard();
    await createKey("New Key", RAW_KEY);

    fireEvent.click(screen.getByRole("button", { name: "Copy raw key" }));

    await waitFor(() => {
      expect(mockWriteText).toHaveBeenCalledWith(RAW_KEY);
    });
    expect(document.body.innerHTML).not.toContain(RAW_KEY);
    expect(screen.getByText(MASK)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reveal OBS stream key" })).toBeInTheDocument();
  });

  it("reveals the OBS stream key only on request, and hides it again", async () => {
    await createKey("New Key", RAW_KEY);

    fireEvent.click(screen.getByRole("button", { name: "Reveal OBS stream key" }));

    // The only place the key appears is the OBS stream-key field; Server never changes.
    expect(codeTexts()).toEqual([SERVER_URL, OBS_STREAM_KEY]);
    expect(screen.getByRole("button", { name: "Hide OBS stream key" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hide OBS stream key" }));

    expect(screen.queryByText(OBS_STREAM_KEY)).not.toBeInTheDocument();
    expect(screen.getByText(MASK)).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(RAW_KEY);
    expect(document.body.innerHTML).not.toContain("?key=");
  });

  it("does not reveal the key when the clipboard is unavailable", async () => {
    const mockWriteText = mockClipboard();
    mockWriteText.mockRejectedValue(new Error("Clipboard access denied"));
    await createKey("New Key", RAW_KEY);

    fireEvent.click(screen.getByRole("button", { name: "Copy OBS Stream Key" }));

    await waitFor(() => {
      expect(mockWriteText).toHaveBeenCalledWith(OBS_STREAM_KEY);
    });
    // Masked as before; the explicit reveal remains the user's call.
    expect(screen.getByText(MASK)).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(RAW_KEY);
    expect(document.body.innerHTML).not.toContain("?key=");
    expect(screen.getByRole("button", { name: "Reveal OBS stream key" })).toBeInTheDocument();
    expect(screen.queryByText("Copied!")).not.toBeInTheDocument();
  });

  it("resets the reveal state and clears the previous key when another key is created", async () => {
    await createKey("First Key", RAW_KEY);
    fireEvent.click(screen.getByRole("button", { name: "Reveal OBS stream key" }));
    expect(screen.getByText(OBS_STREAM_KEY)).toBeInTheDocument();

    mockCreateStreamKey.mockResolvedValue({ ...makeKey({ id: "key-2", name: SECOND_KEY.name }), rawKey: SECOND_KEY.rawKey });
    fireEvent.change(screen.getByRole("textbox", { name: "Stream key name" }), { target: { value: SECOND_KEY.name } });
    fireEvent.click(screen.getByRole("button", { name: "Create Key" }));

    await screen.findByText(new RegExp(`Key "${SECOND_KEY.name}" created`));
    expect(document.body.innerHTML).not.toContain(RAW_KEY);
    expect(document.body.innerHTML).not.toContain(OBS_STREAM_KEY);
    expect(screen.queryByText(`livestream?key=${SECOND_KEY.rawKey}`)).not.toBeInTheDocument();
    expect(screen.getByText(MASK)).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("?key=");
  });

  it("states next-stream simulcast timing once, with no contradicting immediate-effect copy", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });

    render(<StreamingPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Create Key" })).toBeInTheDocument();
    });

    // A creator's forward is rebuilt per publish, so a change waits for the next stream;
    // the sentence appears once (under the destinations header), not also in the intro.
    expect(screen.getAllByText(/Changes apply the next time you start streaming/)).toHaveLength(1);
    expect(screen.queryByText(/take effect immediately/)).toBeNull();
  });

  it("confirm path: revoke confirmation dialog confirms revoke and shows success", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockFetchStreamKeys.mockResolvedValue({
      keys: [makeKey({ name: "OBS Home" })],
    });
    mockRevokeStreamKey.mockResolvedValue({
      ...makeKey({ revokedAt: "2026-03-26T00:00:00.000Z" }),
    });

    render(<StreamingPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Revoke key OBS Home" })).toBeInTheDocument();
    });

    // After revoke, mock returns revoked key in the list
    mockFetchStreamKeys.mockResolvedValue({
      keys: [makeKey({ name: "OBS Home", revokedAt: "2026-03-26T00:00:00.000Z" })],
    });

    // Open the confirmation dialog
    fireEvent.click(screen.getByRole("button", { name: "Revoke key OBS Home" }));

    // Dialog should appear with key name and consequence
    await waitFor(() => {
      expect(screen.getByText(/Revoking/)).toBeInTheDocument();
    });
    expect(screen.getByText(/This cannot be undone/)).toBeInTheDocument();

    // Confirm the revoke
    fireEvent.click(screen.getByRole("button", { name: "Revoke key" }));

    await waitFor(() => {
      expect(screen.getByText(/Key "OBS Home" revoked/)).toBeInTheDocument();
    });

    expect(mockRevokeStreamKey).toHaveBeenCalledWith("creator-123", "key-1");
  });

  it("cancel path: revoke confirmation dialog cancel does not call revokeStreamKey", async () => {
    mockUseLoaderData.mockReturnValue({ creator: { id: "creator-123" }, memberRole: "owner", isAdmin: false });
    mockFetchStreamKeys.mockResolvedValue({
      keys: [makeKey({ name: "OBS Home" })],
    });

    render(<StreamingPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Revoke key OBS Home" })).toBeInTheDocument();
    });

    // Open the confirmation dialog
    fireEvent.click(screen.getByRole("button", { name: "Revoke key OBS Home" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    });

    // Cancel — dialog should close, revokeStreamKey must NOT have been called
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
    });

    expect(mockRevokeStreamKey).not.toHaveBeenCalled();
  });
});
