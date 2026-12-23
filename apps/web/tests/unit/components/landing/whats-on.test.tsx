import { describe, it, expect, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import type { Channel, ChannelListResponse } from "@snc/shared";

import { createRouterMock } from "../../../helpers/router-mock.js";

// ── Hoisted Mocks ──

vi.mock("@tanstack/react-router", () => createRouterMock());

// ── Import component under test (after mocks) ──

import { WhatsOn } from "../../../../src/components/landing/whats-on.js";

// ── Fixtures ──

function makeMockChannel(overrides?: Partial<Channel>): Channel {
  return {
    id: "channel-1",
    name: "Test Channel",
    ownership: "platform",
    role: "playout",
    thumbnailUrl: null,
    hlsUrl: null,
    viewerCount: 0,
    creator: null,
    startedAt: null,
    nowPlaying: null,
    liveState: "offline",
    ...overrides,
  };
}

function makeMockChannelList(channels: Channel[]): ChannelListResponse {
  return {
    channels,
    defaultChannelId: channels[0]?.id ?? null,
  };
}

// ── Tests ──

describe("WhatsOn", () => {
  it("renders channel cards when channels provided", () => {
    const channels = makeMockChannelList([
      makeMockChannel({ id: "ch-1", name: "Channel One" }),
      makeMockChannel({ id: "ch-2", name: "Channel Two" }),
    ]);

    render(<WhatsOn channels={channels} />);

    expect(screen.getByText("Channel One")).toBeInTheDocument();
    expect(screen.getByText("Channel Two")).toBeInTheDocument();
    // Variant D (principal 2026-08-14): section titles return to spine ink — no voice
    // accent scope on the WhatsOn section; voice survives as item punctuation only.
    expect(
      screen.getByRole("heading", { name: "What's On" }).closest("section")?.getAttribute("style"),
    ).toBeNull();
  });

  it("marks the strip with its channel count for the grid's single-channel cap", () => {
    const lone = makeMockChannelList([makeMockChannel({ id: "ch-1", name: "Channel One" })]);
    const { rerender } = render(<WhatsOn channels={lone} />);

    const strip = screen.getByRole("region", { name: "Streaming channels" });
    expect(strip).toHaveAttribute("data-count", "1");
    expect(within(strip).getAllByRole("link")).toHaveLength(1);

    rerender(
      <WhatsOn
        channels={makeMockChannelList([
          makeMockChannel({ id: "ch-1", name: "Channel One" }),
          makeMockChannel({ id: "ch-2", name: "Channel Two" }),
          makeMockChannel({ id: "ch-3", name: "Channel Three" }),
        ])}
      />,
    );
    expect(screen.getByRole("region", { name: "Streaming channels" })).toHaveAttribute(
      "data-count",
      "3",
    );
  });

  it("renders nothing when no channel exists", () => {
    // A landing section with nothing to show is omitted, not left as an empty box.
    const { container } = render(<WhatsOn channels={{ channels: [], defaultChannelId: null }} />);

    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("heading", { name: "What's On" })).toBeNull();
  });
});
