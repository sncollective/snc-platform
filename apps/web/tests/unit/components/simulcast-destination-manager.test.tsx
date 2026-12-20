import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Mock } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type {
  SimulcastDestination,
  CreateSimulcastDestination,
  UpdateSimulcastDestination,
} from "@snc/shared";

import { ApiServerError } from "../../../src/lib/errors.js";

// ── Toast mock (hoisted so vi.mock factory can reference it) ──
const { mockToasterSuccess } = vi.hoisted(() => ({
  mockToasterSuccess: vi.fn(),
}));

vi.mock("../../../src/components/ui/toast.js", () => ({
  toaster: {
    success: mockToasterSuccess,
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

// ── Component Under Test ──

import { SimulcastDestinationManager } from "../../../src/components/simulcast/simulcast-destination-manager.js";

// ── Helpers ──

function makeDest(overrides: Partial<SimulcastDestination> = {}): SimulcastDestination {
  return {
    id: "dest-1",
    platform: "twitch",
    label: "My Twitch",
    rtmpUrl: "rtmp://live.twitch.tv/app",
    streamKeyPrefix: "sk_abc",
    isActive: true,
    creatorId: "creator-1",
    createdAt: "2026-03-01T00:00:00.000Z",
    updatedAt: "2026-03-01T00:00:00.000Z",
    ...overrides,
  };
}

// ── Test Lifecycle ──

type FetchDestinations = () => Promise<{ destinations: SimulcastDestination[] }>;
type CreateDestination = (input: CreateSimulcastDestination) => Promise<unknown>;
type UpdateDestination = (id: string, input: UpdateSimulcastDestination) => Promise<unknown>;
type DeleteDestination = (id: string) => Promise<unknown>;

let mockFetchDestinations: Mock<FetchDestinations>;
let mockCreateDestination: Mock<CreateDestination>;
let mockUpdateDestination: Mock<UpdateDestination>;
let mockDeleteDestination: Mock<DeleteDestination>;

beforeEach(() => {
  mockFetchDestinations = vi.fn<FetchDestinations>().mockResolvedValue({ destinations: [] });
  mockCreateDestination = vi.fn<CreateDestination>().mockResolvedValue({});
  mockUpdateDestination = vi.fn<UpdateDestination>().mockResolvedValue({});
  mockDeleteDestination = vi.fn<DeleteDestination>().mockResolvedValue({});
  mockToasterSuccess.mockClear();
});

// ── Tests ──

describe("SimulcastDestinationManager – RTMP URL validation", () => {
  it("shows inline error and does not call createDestination when an https:// URL is submitted", async () => {
    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add Destination" })).toBeInTheDocument();
    });

    // Open the add form
    fireEvent.click(screen.getByRole("button", { name: "Add Destination" }));

    // Fill in required fields — label and stream key
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "My Channel" } });
    fireEvent.change(screen.getByLabelText("Stream Key"), { target: { value: "sk_valid" } });

    // Clear the prefilled rtmpUrl and enter an https:// URL
    const rtmpInput = screen.getByLabelText("RTMP URL");
    fireEvent.change(rtmpInput, { target: { value: "https://example.com/stream" } });

    // Submit the form
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    // Inline error should appear
    await waitFor(() => {
      expect(screen.getByText("Must be an rtmp:// or rtmps:// URL")).toBeInTheDocument();
    });

    // API should NOT have been called
    expect(mockCreateDestination).not.toHaveBeenCalled();
  });

  it("clears inline error when the URL field changes", async () => {
    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add Destination" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Add Destination" }));
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "Test" } });
    fireEvent.change(screen.getByLabelText("Stream Key"), { target: { value: "sk_valid" } });

    const rtmpInput = screen.getByLabelText("RTMP URL");
    fireEvent.change(rtmpInput, { target: { value: "https://bad.example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByText("Must be an rtmp:// or rtmps:// URL")).toBeInTheDocument();
    });

    // Editing the field clears the error
    fireEvent.change(rtmpInput, { target: { value: "rtmp://live.twitch.tv/app" } });
    expect(screen.queryByText("Must be an rtmp:// or rtmps:// URL")).not.toBeInTheDocument();
  });

  it("calls createDestination when a valid rtmp:// URL is submitted", async () => {
    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add Destination" })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Add Destination" }));
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "My Twitch" } });
    fireEvent.change(screen.getByLabelText("Stream Key"), { target: { value: "sk_twitch_key" } });

    // Platform "twitch" pre-fills rtmpUrl; that prefix is already rtmp://
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(mockCreateDestination).toHaveBeenCalledWith(
        expect.objectContaining({ rtmpUrl: expect.stringMatching(/^rtmps?:\/\//) }),
      );
    });

    expect(screen.queryByText("Must be an rtmp:// or rtmps:// URL")).not.toBeInTheDocument();
  });

  it("renders list of destinations", async () => {
    mockFetchDestinations.mockResolvedValue({ destinations: [makeDest()] });

    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
        variant="list"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("My Twitch")).toBeInTheDocument();
    });
  });
});

describe("SimulcastDestinationManager – address guard", () => {
  // The API refuses a private, loopback or off-ingest-domain RTMP URL with a generic
  // "Request validation failed". The form runs the same syntactic guard first, so the
  // refusal names the field and the reason; the API still decides (it resolves the host).

  async function openAddForm(platform = "custom") {
    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add Destination" })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Add Destination" }));
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: platform } });
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "My Channel" } });
    fireEvent.change(screen.getByLabelText("Stream Key"), { target: { value: "sk_valid" } });
  }

  it.each([
    "rtmp://127.0.0.1/live/bad",
    "rtmp://localhost/live/bad",
    "rtmp://169.254.169.254/live/bad",
    "rtmp://10.0.0.1:1935/live",
  ])("refuses the private address %s at the RTMP URL field with its reason, without calling the API", async (rtmpUrl) => {
    await openAddForm();
    const rtmpInput = screen.getByLabelText("RTMP URL");
    fireEvent.change(rtmpInput, { target: { value: rtmpUrl } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const error = screen.getByText("RTMP destination must use a public host and port 1935 or 443");
    expect(rtmpInput).toHaveAccessibleDescription("RTMP destination must use a public host and port 1935 or 443");
    expect(error).toBeInTheDocument();
    expect(screen.queryByText("Request validation failed")).toBeNull();
    expect(mockCreateDestination).not.toHaveBeenCalled();
  });

  it("refuses a built-in platform pointed off its ingest domain, naming the domain rule", async () => {
    await openAddForm("twitch");
    fireEvent.change(screen.getByLabelText("RTMP URL"), { target: { value: "rtmp://rtmp.example.com/live" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      screen.getByText("Built-in simulcast platforms must use their approved RTMP ingest domain"),
    ).toBeInTheDocument();
    expect(mockCreateDestination).not.toHaveBeenCalled();

    // Switching platforms resets the URL prefix and clears the stale RTMP URL error.
    fireEvent.change(screen.getByLabelText("Platform"), { target: { value: "youtube" } });
    expect(
      screen.queryByText("Built-in simulcast platforms must use their approved RTMP ingest domain"),
    ).not.toBeInTheDocument();
  });

  it("still states the scheme rule first for a non-RTMP URL", async () => {
    await openAddForm();
    fireEvent.change(screen.getByLabelText("RTMP URL"), { target: { value: "https://live.twitch.tv/app" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("Must be an rtmp:// or rtmps:// URL")).toBeInTheDocument();
  });

  it("submits a syntactically public URL and shows the server's refusal when the host resolves privately", async () => {
    await openAddForm();
    mockCreateDestination.mockRejectedValueOnce(
      new ApiServerError("RTMP destination host must resolve to a public address", 400, "VALIDATION_ERROR"),
    );
    fireEvent.change(screen.getByLabelText("RTMP URL"), { target: { value: "rtmp://streams.internal.example/live" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "RTMP destination host must resolve to a public address",
      );
    });
    expect(mockCreateDestination).toHaveBeenCalledWith(
      expect.objectContaining({ rtmpUrl: "rtmp://streams.internal.example/live" }),
    );
  });
});

describe("SimulcastDestinationManager – timing note", () => {
  const manager = (changesTakeEffect?: "next-stream" | "immediately") => (
    <SimulcastDestinationManager
      fetchDestinations={mockFetchDestinations}
      createDestination={mockCreateDestination}
      updateDestination={mockUpdateDestination}
      deleteDestination={mockDeleteDestination}
      {...(changesTakeEffect !== undefined ? { changesTakeEffect } : {})}
    />
  );

  it("states the timing the page selects, and nothing when the page states it itself", async () => {
    const { rerender } = render(manager("immediately"));
    expect(await screen.findByText(/take effect immediately on the live stream/)).toBeInTheDocument();

    rerender(manager("next-stream"));
    expect(screen.getByText(/Changes apply the next time you start streaming/)).toBeInTheDocument();
    expect(screen.queryByText(/take effect immediately/)).toBeNull();

    rerender(manager());
    expect(screen.queryByText(/Changes (apply|to active destinations)/)).toBeNull();
  });
});

describe("SimulcastDestinationManager – listing", () => {
  const FIXED_MASK = "\u2022".repeat(8);

  it("shows the RTMP URL on the card alongside label, stream key and status", async () => {
    mockFetchDestinations.mockResolvedValue({ destinations: [makeDest()] });
    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    const cards = await screen.findByRole("list", { name: "Simulcast destinations" });
    const card = within(cards).getByRole("listitem", { name: "My Twitch" });
    expect(within(card).getByText("RTMP URL")).toBeInTheDocument();
    expect(within(card).getByText("rtmp://live.twitch.tv/app")).toBeInTheDocument();
    expect(within(card).getByText(`${FIXED_MASK}sk_abc`)).toBeInTheDocument();
  });

  it("renders its loading state with a real ellipsis", () => {
    mockFetchDestinations.mockReturnValue(new Promise(() => {}));
    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("\\u2026");
  });
});

describe("SimulcastDestinationManager – delete flow", () => {
  // ResponsiveTable renders both table and card views in the DOM simultaneously
  // in auto mode (CSS container query hides one). Each row's actions appear in
  // both views, so queries use getAllByRole and target the first match.

  it("clicking Delete opens the confirm dialog without calling deleteDestination", async () => {
    const user = userEvent.setup();
    mockFetchDestinations.mockResolvedValue({ destinations: [makeDest()] });

    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Delete" })[0]).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole("button", { name: "Delete" })[0]!);

    // Dialog should appear
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText(/Delete destination\?/i)).toBeInTheDocument();

    // API not called yet
    expect(mockDeleteDestination).not.toHaveBeenCalled();
  });

  it("confirming the dialog calls deleteDestination with the right id and reloads", async () => {
    const user = userEvent.setup();
    mockFetchDestinations.mockResolvedValue({ destinations: [makeDest({ id: "dest-99" })] });

    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Delete" })[0]).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole("button", { name: "Delete" })[0]!);

    await waitFor(() => {
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Delete destination" }));

    await waitFor(() => {
      expect(mockDeleteDestination).toHaveBeenCalledWith("dest-99");
    });

    // Reloads the list after delete
    expect(mockFetchDestinations).toHaveBeenCalledTimes(2);
  });

  it("cancelling the dialog closes it without calling deleteDestination", async () => {
    const user = userEvent.setup();
    mockFetchDestinations.mockResolvedValue({ destinations: [makeDest()] });

    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Delete" })[0]).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole("button", { name: "Delete" })[0]!);

    await waitFor(() => {
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });

    expect(mockDeleteDestination).not.toHaveBeenCalled();
  });
});

describe("SimulcastDestinationManager – toggle active feedback", () => {
  // ResponsiveTable renders both table and card views in the DOM simultaneously
  // in auto mode (CSS container query hides one). Each row's actions appear in
  // both views, so queries use getAllByRole and target the first match.

  it("shows 'Destination deactivated' toast when toggling an active destination off", async () => {
    const user = userEvent.setup();
    // dest is active; toggle → deactivate
    mockFetchDestinations.mockResolvedValue({ destinations: [makeDest({ isActive: true })] });

    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Deactivate" })[0]).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole("button", { name: "Deactivate" })[0]!);

    await waitFor(() => {
      expect(mockToasterSuccess).toHaveBeenCalledWith({ title: "Destination deactivated" });
    });
  });

  it("shows 'Destination activated' toast when toggling an inactive destination on", async () => {
    const user = userEvent.setup();
    // dest is inactive; toggle → activate
    mockFetchDestinations.mockResolvedValue({ destinations: [makeDest({ isActive: false })] });

    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Activate" })[0]).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole("button", { name: "Activate" })[0]!);

    await waitFor(() => {
      expect(mockToasterSuccess).toHaveBeenCalledWith({ title: "Destination activated" });
    });
  });

  it("does not show a toast when the toggle fails", async () => {
    const user = userEvent.setup();
    mockFetchDestinations.mockResolvedValue({ destinations: [makeDest({ isActive: true })] });
    mockUpdateDestination.mockRejectedValue(new Error("Network error"));

    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
      />,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: "Deactivate" })[0]).toBeInTheDocument();
    });

    await user.click(screen.getAllByRole("button", { name: "Deactivate" })[0]!);

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });

    expect(mockToasterSuccess).not.toHaveBeenCalled();
  });
});

describe("SimulcastDestinationManager – stream key display", () => {
  // The manager never receives a third-party key, only the prefix the API derives.
  // What it must get right is showing that prefix after a fixed mask, and treating
  // an empty prefix (a short key, or one the API could not read) as an ordinary row.

  const FIXED_MASK = "\u2022".repeat(8);

  const renderCards = async (destinations: SimulcastDestination[]) => {
    mockFetchDestinations.mockResolvedValue({ destinations });
    render(
      <SimulcastDestinationManager
        fetchDestinations={mockFetchDestinations}
        createDestination={mockCreateDestination}
        updateDestination={mockUpdateDestination}
        deleteDestination={mockDeleteDestination}
        variant="list"
      />,
    );
    return within(await screen.findByRole("list", { name: "Simulcast destinations" }));
  };

  it("renders a supplied prefix after the fixed mask, and nothing else", async () => {
    const cards = await renderCards([makeDest({ streamKeyPrefix: "live_sk_r" })]);

    const card = within(cards.getByRole("listitem", { name: "My Twitch" }));
    expect(card.getByText("Stream Key")).toBeInTheDocument();
    expect(card.getByText(`${FIXED_MASK}live_sk_r`)).toBeInTheDocument();
  });

  it("renders an empty prefix as the fixed mask alone, with no `undefined`", async () => {
    const cards = await renderCards([makeDest({ streamKeyPrefix: "" })]);

    const card = within(cards.getByRole("listitem", { name: "My Twitch" }));
    expect(card.getByText(FIXED_MASK)).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("undefined");
  });

  it("keeps a row with an empty prefix rendered beside a healthy row, with every action usable", async () => {
    const user = userEvent.setup();
    const cards = await renderCards([
      makeDest({ id: "dest-broken", label: "Broken", streamKeyPrefix: "" }),
      makeDest({ id: "dest-healthy", label: "Healthy", streamKeyPrefix: "live_sk_r" }),
    ]);
    const broken = within(cards.getByRole("listitem", { name: "Broken" }));
    const healthy = within(cards.getByRole("listitem", { name: "Healthy" }));
    expect(broken.getByText(FIXED_MASK)).toBeInTheDocument();
    expect(healthy.getByText(`${FIXED_MASK}live_sk_r`)).toBeInTheDocument();

    await user.click(broken.getByRole("button", { name: "Deactivate" }));
    await waitFor(() => {
      expect(mockUpdateDestination).toHaveBeenCalledWith("dest-broken", { isActive: false });
    });

    await user.click(broken.getByRole("button", { name: "Edit" }));
    const form = within(screen.getByRole("form", { name: "Edit Destination" }));
    // Edit stays write-only: the stored key is never placed in the form.
    expect(form.getByLabelText("Stream Key (leave blank to keep existing)")).toHaveValue("");

    await user.click(broken.getByRole("button", { name: "Delete" }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete destination" }));
    await waitFor(() => {
      expect(mockDeleteDestination).toHaveBeenCalledWith("dest-broken");
    });
  });
});
