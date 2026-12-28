import type React from "react";

import "@vidstack/react/player/styles/base.css";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import "@vidstack/react/player/styles/default/layouts/audio.css";

import { isHLSProvider, MediaPlayer, MediaProvider, Track } from "@vidstack/react";
import type { PlayerSrc } from "@vidstack/react";
import { DefaultAudioLayout, DefaultVideoLayout, defaultLayoutIcons } from "@vidstack/react/player/layouts/default";
import type { DefaultVideoLayoutProps } from "@vidstack/react/player/layouts/default";

import type { MediaMetadata } from "../../contexts/global-player-context.js";
import { configureFirstPartyHls } from "../../lib/vidstack-hls.js";
import { formatCaptionLabel } from "../../lib/captions.js";

// ── Public Types ──

export interface GlobalPlayerInnerProps {
  readonly media: MediaMetadata;
  /** Start as soon as the source can play: a user-initiated play, and always for live. */
  readonly autoPlay: boolean;
  /** Withdraw Vidstack's LIVE badge: scheduled playout is a live stream but not a creator broadcast. */
  readonly hideLiveBadge: boolean;
  readonly onCanPlay: () => void;
  readonly onError: () => void;
}

// ── Public API ──

/**
 * The Vidstack subtree of the global player: the one module that imports `@vidstack/react` and its
 * four stylesheets. It is reached only through `React.lazy` from the global player guard, so neither
 * the JS nor the CSS is downloaded until media actually plays. The skeleton, error overlay, collapsed
 * actions and the live chrome layer stay with the guard, outside this chunk.
 */
export function GlobalPlayerInner({
  media,
  autoPlay,
  hideLiveBadge,
  onCanPlay,
  onError,
}: GlobalPlayerInnerProps): React.ReactElement {
  const isAudio = media.contentType === "audio";
  const isLive = media.streamType === "live";
  // A live HLS stream has no timeline to seek.
  const videoSlots: DefaultVideoLayoutProps["slots"] = isLive
    ? { timeSlider: null, ...(hideLiveBadge && { liveButton: null }) }
    : undefined;

  return (
    // Keyed on the item: a channel switch re-mounts the player cleanly for the new source while the
    // guard's lazy slot (and its resolved chunk) stays mounted, so the switch never re-suspends.
    <MediaPlayer
      key={media.id}
      src={media.source as PlayerSrc}
      autoPlay={autoPlay || isLive}
      title={media.title}
      artist={media.artist}
      crossOrigin=""
      {...(media.posterUrl !== null && !isAudio ? { poster: media.posterUrl } : {})}
      {...(isLive ? { streamType: "live" as const, muted: true } : {})}
      {...(isAudio ? { viewType: "audio" as const } : { aspectRatio: "16/9" })}
      onCanPlay={onCanPlay}
      onError={onError}
      onProviderChange={(provider) => configureFirstPartyHls(provider, isHLSProvider)}
    >
      <MediaProvider>
        {!isAudio && media.captionsUrl ? (
          <Track
            src={media.captionsUrl}
            kind="captions"
            label={formatCaptionLabel(media.captionsLanguage)}
            lang={media.captionsLanguage ?? "en"}
            default={false}
          />
        ) : null}
      </MediaProvider>
      {isAudio ? (
        <DefaultAudioLayout icons={defaultLayoutIcons} />
      ) : (
        <DefaultVideoLayout
          icons={defaultLayoutIcons}
          {...(videoSlots !== undefined ? { slots: videoSlots } : {})}
        />
      )}
    </MediaPlayer>
  );
}
