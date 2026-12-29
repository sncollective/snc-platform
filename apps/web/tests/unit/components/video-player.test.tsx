import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { mockTrack, mockUseVidstackModules } = vi.hoisted(() => ({
  mockTrack: vi.fn(() => null),
  mockUseVidstackModules: vi.fn(),
}));

vi.mock("../../../src/hooks/use-vidstack-modules.js", () => ({
  useVidstackModules: mockUseVidstackModules,
}));

vi.mock("../../../src/lib/vidstack-hls.js", () => ({
  configureFirstPartyHls: vi.fn(),
}));

import { VideoPlayer } from "../../../src/components/media/video-player.js";

const MediaPlayer = ({ children, crossOrigin }: {
  readonly children?: React.ReactNode;
  readonly crossOrigin?: string;
}) => (
  <div data-testid="media-player" data-cross-origin={crossOrigin}>{children}</div>
);
const MediaProvider = ({ children }: { readonly children?: React.ReactNode }) => (
  <div data-testid="media-provider">{children}</div>
);

mockUseVidstackModules.mockReturnValue({
  core: {
    isHLSProvider: vi.fn(),
    MediaPlayer,
    MediaProvider,
    Track: mockTrack,
  },
  layouts: {
    DefaultVideoLayout: () => <div data-testid="video-layout" />,
    defaultLayoutIcons: {},
  },
});

describe("VideoPlayer", () => {
  it("renders a captions track with its language and a readable label", () => {
    render(
      <VideoPlayer
        src="/video.mp4"
        captionsUrl="/api/content/video-1/captions?v=1"
        captionsLanguage="es-MX"
      />,
    );

    expect(mockTrack).toHaveBeenCalledWith(
      expect.objectContaining({
        src: "/api/content/video-1/captions?v=1",
        kind: "captions",
        label: "Spanish",
        lang: "es-MX",
        default: false,
      }),
      undefined,
    );
    expect(screen.getByTestId("media-provider")).toBeInTheDocument();
  });

  it("uses anonymous CORS for isolated-origin media, never credentialed CORS", () => {
    render(<VideoPlayer src="/video.mp4" />);

    expect(screen.getByTestId("media-player")).toHaveAttribute("data-cross-origin", "");
    expect(screen.getByTestId("media-player")).not.toHaveAttribute("data-cross-origin", "use-credentials");
  });

  it("omits the track when no captions URL is provided", () => {
    mockTrack.mockClear();
    render(<VideoPlayer src="/video.mp4" />);
    expect(mockTrack).not.toHaveBeenCalled();
  });
});
