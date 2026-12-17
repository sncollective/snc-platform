import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BandsintownConfigResponse } from "@snc/shared";

// ── Hoisted Mocks ──

const {
  mockFetchBandsintownConfig,
  mockSaveBandsintownConfig,
  mockSyncBandsintown,
  mockDisconnectBandsintown,
} = vi.hoisted(() => ({
  mockFetchBandsintownConfig: vi.fn(),
  mockSaveBandsintownConfig: vi.fn(),
  mockSyncBandsintown: vi.fn(),
  mockDisconnectBandsintown: vi.fn(),
}));

vi.mock("../../../../src/lib/bandsintown.js", async () => {
  const errors = await import("../../../../src/lib/errors.js");
  return {
    fetchBandsintownConfig: mockFetchBandsintownConfig,
    saveBandsintownConfig: mockSaveBandsintownConfig,
    syncBandsintown: mockSyncBandsintown,
    disconnectBandsintown: mockDisconnectBandsintown,
    BandsintownCooldownError: class extends errors.ApiServerError {
      readonly retryAfterSeconds: number;
      constructor(retryAfterSeconds: number, message: string) {
        super(message, 429, "RATE_LIMIT_EXCEEDED");
        this.retryAfterSeconds = retryAfterSeconds;
      }
    },
  };
});

// ── Component Under Test ──

// The mocked module's own cooldown error class, so the panel's `instanceof` check sees the same one.
import { BandsintownCooldownError } from "../../../../src/lib/bandsintown.js";
import { BandsintownSettingsPanel } from "../../../../src/components/calendar/bandsintown-settings-panel.js";

// ── Fixtures ──

const DISCONNECTED: BandsintownConfigResponse = {
  connected: false,
  artistIdentifier: null,
  artistDisplayName: null,
  artistUrl: null,
  apiKeyConfigured: false,
  platformFallbackAvailable: false,
  lastSyncedAt: null,
  lastSyncStatus: "pending",
  lastSyncError: null,
  upcomingCount: 0,
};

const CONNECTED: BandsintownConfigResponse = {
  connected: true,
  artistIdentifier: "id_15532000",
  artistDisplayName: "Animal Future",
  artistUrl: "https://www.bandsintown.com/a/15532000-animal-future",
  apiKeyConfigured: true,
  platformFallbackAvailable: false,
  lastSyncedAt: "2096-08-01T12:00:00.000Z",
  lastSyncStatus: "ok",
  lastSyncError: null,
  upcomingCount: 2,
};

const RAW_KEY = "bit_artist_api_key_9f3a";

beforeEach(() => {
  vi.clearAllMocks();
  mockFetchBandsintownConfig.mockResolvedValue(DISCONNECTED);
  mockSaveBandsintownConfig.mockResolvedValue(CONNECTED);
  mockSyncBandsintown.mockResolvedValue(CONNECTED);
  mockDisconnectBandsintown.mockResolvedValue(undefined);
});

// ── Tests ──

describe("BandsintownSettingsPanel", () => {
  it("labels every field and describes an unconnected creator without external actions", async () => {
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    expect(await screen.findByText("Not connected")).toBeInTheDocument();
    expect(screen.getByLabelText("Bandsintown artist")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Bandsintown API key")).toHaveAttribute("type", "password");
    expect(screen.getByText(/Bandsintown for Artists/)).toHaveTextContent("Settings → General → Get API Key");
    expect(screen.getByText("None")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sync now" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Disconnect" })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText("Upcoming shows").nextSibling).toHaveTextContent("0");
    expect(screen.getByText("Last synced").nextSibling).toHaveTextContent("—");
  });

  it("describes a connected creator and prefills the saved artist", async () => {
    mockFetchBandsintownConfig.mockResolvedValue(CONNECTED);

    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    expect(await screen.findByText("Connected to Animal Future")).toBeInTheDocument();
    expect(screen.getByLabelText("Bandsintown artist")).toHaveValue("id_15532000");
    expect(screen.getByLabelText("Bandsintown API key")).toHaveValue("");
    expect(screen.getByLabelText("Bandsintown API key")).toHaveAttribute(
      "placeholder",
      "A key is saved. Enter a new key to replace it.",
    );
    expect(screen.getByText("A per-artist key is saved")).toBeInTheDocument();
    expect(screen.getByText("Upcoming shows").nextSibling).toHaveTextContent("2");
    expect(screen.getByText("Last synced").nextSibling).toHaveTextContent(new Date("2096-08-01T12:00:00.000Z").toLocaleString());
    expect(screen.getByRole("button", { name: "Save and sync" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Sync now" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Disconnect" })).toBeInTheDocument();
  });

  it("shows the last sync error and the platform-fallback status", async () => {
    mockFetchBandsintownConfig.mockResolvedValue({
      ...CONNECTED,
      apiKeyConfigured: false,
      platformFallbackAvailable: true,
      lastSyncStatus: "error",
      lastSyncError: "Bandsintown is rate limiting requests; try again later",
    });

    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Last sync failed: Bandsintown is rate limiting requests; try again later",
    );
    expect(screen.getByText("Using the platform key")).toBeInTheDocument();
    expect(screen.getByText(/Leave blank to keep the saved key or use the platform key/)).toBeInTheDocument();
  });

  it("offers the clear-key control only when a key is saved and a platform fallback exists", async () => {
    mockFetchBandsintownConfig.mockResolvedValue({ ...CONNECTED, platformFallbackAvailable: true });

    const { unmount } = render(<BandsintownSettingsPanel creatorId="creator-1" />);
    expect(await screen.findByLabelText(/Clear the saved API key/)).toBeInTheDocument();
    unmount();

    mockFetchBandsintownConfig.mockResolvedValue(CONNECTED);
    render(<BandsintownSettingsPanel creatorId="creator-1" />);
    await screen.findByText("Connected to Animal Future");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("refuses a blank or whitespace artist with an alert and sends nothing", async () => {
    const user = userEvent.setup();
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    await user.click(await screen.findByRole("button", { name: "Connect" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a Bandsintown artist URL");

    await user.type(screen.getByLabelText("Bandsintown artist"), "   ");
    await user.click(screen.getByRole("button", { name: "Connect" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a Bandsintown artist URL");
    expect(screen.getByRole("alert")).not.toHaveTextContent("undefined");
    expect(mockSaveBandsintownConfig).not.toHaveBeenCalled();
  });

  it("saves the artist and key, then clears the key field and reports the synced shows", async () => {
    const user = userEvent.setup();
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    const artist = await screen.findByLabelText("Bandsintown artist");
    await user.type(artist, "  https://www.bandsintown.com/a/15532000-animal-future ");
    await user.type(screen.getByLabelText("Bandsintown API key"), RAW_KEY);
    await user.click(screen.getByRole("button", { name: "Connect" }));

    await waitFor(() => {
      expect(mockSaveBandsintownConfig).toHaveBeenCalledWith("creator-1", {
        artistIdentifier: "https://www.bandsintown.com/a/15532000-animal-future",
        apiKey: RAW_KEY,
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Connected to Animal Future. 2 upcoming shows synced.");
    expect(screen.getByLabelText("Bandsintown API key")).toHaveValue("");
    expect(screen.getByText("A per-artist key is saved")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(RAW_KEY);
    expect(screen.getByLabelText("Bandsintown artist")).toHaveValue("id_15532000");
  });

  it("omits the key when none is typed, so the server keeps the stored one", async () => {
    const user = userEvent.setup();
    mockFetchBandsintownConfig.mockResolvedValue(CONNECTED);
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    await screen.findByText("Connected to Animal Future");
    await user.type(screen.getByLabelText("Bandsintown artist"), "x");
    await user.click(screen.getByRole("button", { name: "Save and sync" }));

    await waitFor(() => expect(mockSaveBandsintownConfig).toHaveBeenCalledOnce());
    const body = mockSaveBandsintownConfig.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(body).toEqual({ artistIdentifier: "id_15532000x" });
    expect("apiKey" in body).toBe(false);
  });

  it("sends apiKey null when the clear-key control is ticked", async () => {
    const user = userEvent.setup();
    mockFetchBandsintownConfig.mockResolvedValue({ ...CONNECTED, platformFallbackAvailable: true });
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    await screen.findByText("Connected to Animal Future");
    await user.click(screen.getByLabelText(/Clear the saved API key/));
    await user.click(screen.getByRole("button", { name: "Save and sync" }));

    await waitFor(() => expect(mockSaveBandsintownConfig).toHaveBeenCalledWith("creator-1", { artistIdentifier: "id_15532000", apiKey: null }));
  });

  it("surfaces a rejected save as an alert without echoing the key", async () => {
    const user = userEvent.setup();
    mockSaveBandsintownConfig.mockRejectedValue(new Error("Bandsintown does not know this artist"));
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    await screen.findByText("Not connected");
    await user.type(screen.getByLabelText("Bandsintown artist"), "Nobody");
    await user.type(screen.getByLabelText("Bandsintown API key"), RAW_KEY);
    await user.click(screen.getByRole("button", { name: "Connect" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Bandsintown does not know this artist");
    expect(document.body.textContent).not.toContain(RAW_KEY);
  });

  it("reports a cooldown on Sync now as status, naming the seconds from Retry-After", async () => {
    const user = userEvent.setup();
    mockFetchBandsintownConfig.mockResolvedValue(CONNECTED);
    mockSyncBandsintown.mockRejectedValue(new BandsintownCooldownError(42, "Bandsintown sync is cooling down; retry in 42 seconds"));
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    await screen.findByText("Connected to Animal Future");
    await user.click(screen.getByRole("button", { name: "Sync now" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Sync is cooling down. Try again in 42 seconds.");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reports a successful sync and a failed sync", async () => {
    const user = userEvent.setup();
    mockFetchBandsintownConfig.mockResolvedValue(CONNECTED);
    mockSyncBandsintown.mockResolvedValueOnce({ ...CONNECTED, upcomingCount: 1 });
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    await screen.findByText("Connected to Animal Future");
    await user.click(screen.getByRole("button", { name: "Sync now" }));
    expect(await screen.findByRole("status")).toHaveTextContent("1 upcoming show synced.");
    expect(screen.getByText("Upcoming shows").nextSibling).toHaveTextContent("1");

    mockSyncBandsintown.mockRejectedValueOnce(new Error("Bandsintown is unavailable"));
    await user.click(screen.getByRole("button", { name: "Sync now" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Bandsintown is unavailable");
  });

  it("disconnects, reloads the connection and reports it", async () => {
    const user = userEvent.setup();
    mockFetchBandsintownConfig.mockResolvedValueOnce(CONNECTED).mockResolvedValue(DISCONNECTED);
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    await screen.findByText("Connected to Animal Future");
    await user.click(screen.getByRole("button", { name: "Disconnect" }));

    expect(mockDisconnectBandsintown).toHaveBeenCalledWith("creator-1");
    expect(await screen.findByRole("status")).toHaveTextContent("Disconnected from Bandsintown. Cached shows were removed.");
    expect(screen.getByText("Not connected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
  });

  it("shows a load failure as an alert and retries on request", async () => {
    const user = userEvent.setup();
    mockFetchBandsintownConfig.mockRejectedValueOnce(new Error("Forbidden"));
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Forbidden");
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Not connected")).toBeInTheDocument();
    expect(mockFetchBandsintownConfig).toHaveBeenCalledTimes(2);
  });

  it("disables every action while one is in flight", async () => {
    const user = userEvent.setup();
    mockFetchBandsintownConfig.mockResolvedValue(CONNECTED);
    let release: (value: BandsintownConfigResponse) => void = () => {};
    mockSyncBandsintown.mockImplementation(() => new Promise<BandsintownConfigResponse>((resolve) => { release = resolve; }));
    render(<BandsintownSettingsPanel creatorId="creator-1" />);

    await screen.findByText("Connected to Animal Future");
    await user.click(screen.getByRole("button", { name: "Sync now" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Syncing…" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Save and sync" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Disconnect" })).toBeDisabled();
    expect(screen.getByLabelText("Bandsintown artist")).toBeDisabled();

    release(CONNECTED);
    await waitFor(() => expect(screen.getByRole("button", { name: "Sync now" })).toBeEnabled());
  });
});
