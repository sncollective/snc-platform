import type React from "react";
import { useEffect, useRef, useState } from "react";

import "@vidstack/react/player/styles/base.css";
import "@vidstack/react/player/styles/default/theme.css";
import "@vidstack/react/player/styles/default/layouts/video.css";
import "@vidstack/react/player/styles/default/layouts/audio.css";

import { useNavigate } from "@tanstack/react-router";
import type { PlayerSrc } from "@vidstack/react";
import type { ChannelListResponse } from "@snc/shared";

import { clsx } from "clsx/lite";

import { useGlobalPlayer } from "../../contexts/global-player-context.js";
import { useVidstackModules } from "../../hooks/use-vidstack-modules.js";
import { apiGet } from "../../lib/fetch-utils.js";
import type { RouteVoiceAttributes } from "../../lib/route-voice/route-voice.js";

import styles from "./global-player.module.css";

const LIVE_STATUS_POLL_MS = 10_000;
const LIVE_STATUS_MISS_THRESHOLD = 3;

/** Local playback state for the skeleton / error overlay lifecycle. */
type PlayerStatus = "loading" | "ready" | "error";

// ── Public Types ──

export interface GlobalPlayerProps {
  /**
   * Route identity for a player the root layout seats inside a route's content grid (the live
    * layout): the route-resolved aliases, the frame radius included, then follow that route's
    * voice, as the outlet beside it does.
   */
  readonly routeVoiceAttributes?: RouteVoiceAttributes;
}

// ── Public API ──

/**
 * Single persistent media player rendered in the root layout. CSS controls expanded/collapsed/hidden
 * presentation. The collapsed player's "Go to content" link is a router navigation, so following it
 * keeps the player (and playback) alive instead of reloading the document.
 */
export function GlobalPlayer({ routeVoiceAttributes }: GlobalPlayerProps): React.ReactElement | null {
  const { state, presentation, actions, setPlayerChrome } = useGlobalPlayer();
  const navigate = useNavigate();
  const modules = useVidstackModules();

  // PlayerStatus drives the skeleton and error overlays (non-audio only).
  const [status, setStatus] = useState<PlayerStatus>("loading");
  // Bumping retryKey remounts MediaPlayer without changing the media item.
  const [retryKey, setRetryKey] = useState(0);

  // Set mini player height CSS variable for collapsed modes
  useEffect(() => {
    if (presentation === "collapsed") {
      const height = state.media?.contentType === "audio" ? "64px" : "0px";
      document.body.style.setProperty("--mini-player-height", height);
    } else {
      document.body.style.removeProperty("--mini-player-height");
    }
    return () => {
      document.body.style.removeProperty("--mini-player-height");
    };
  }, [presentation, state.media?.contentType]);

  // A collapsed live player owns its background cleanup because /live is not
  // mounted to do it. Expanded playback deliberately has no poller: live.tsx
  // owns the time-gated offline hysteresis there, avoiding competing counters.
  const mediaId = state.media?.id ?? null;
  const isLiveChannel = state.media?.contentType === "live";
  const missCountRef = useRef(0);
  useEffect(() => {
    if (presentation !== "collapsed" || !isLiveChannel || mediaId === null) return;
    missCountRef.current = 0;
    let cancelled = false;
    const tick = async () => {
      try {
        const status = await apiGet<ChannelListResponse>("/api/streaming/status");
        if (cancelled) return;
        const present = status.channels.some(
          (c) => c.id === mediaId && c.liveState !== "offline",
        );
        if (present) {
          missCountRef.current = 0;
        } else if (++missCountRef.current >= LIVE_STATUS_MISS_THRESHOLD) {
          actions.clear();
        }
      } catch {
        // Transient failure — keep playing; next tick retries.
      }
    };
    const id = window.setInterval(tick, LIVE_STATUS_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [mediaId, isLiveChannel, presentation, actions]);

  // Reset to loading whenever the media item changes (channel switch, new content).
  useEffect(() => {
    setStatus("loading");
  }, [mediaId]);

  if (!state.media) return null;

  const { media } = state;
  const isAudio = media.contentType === "audio";
  const isLive = media.streamType === "live";
  // A live HLS stream has no timeline to seek. The red LIVE badge is a creator-broadcast
  // claim the live page withdraws for scheduled playout, so it is dropped on that signal.
  const liveSlots = isLive
    ? { timeSlider: null, ...(state.liveBadgeHidden && { liveButton: null }) }
    : null;

  const containerClass = (() => {
    if (presentation === "hidden") return styles.hidden;
    if (presentation === "expanded") return styles.expanded;
    if (isAudio) return styles.collapsedBar;
    return styles.collapsedOverlay;
  })();

  return (
    <div
      className={clsx(
        containerClass,
        // pendingFrame only on the expanded container: collapsedOverlay already has
        // aspect-ratio + position:fixed, and pendingFrame's position:relative would
        // override the fixed positioning (rule order) and drop it into document flow.
        presentation === "expanded" && !isAudio && status !== "ready" && styles.pendingFrame,
      )}
      data-presentation={presentation}
      {...routeVoiceAttributes}
    >
      {modules !== null && (() => {
        const { MediaPlayer, MediaProvider } = modules.core;
        const { DefaultVideoLayout, DefaultAudioLayout, defaultLayoutIcons } = modules.layouts;
        return (
          <MediaPlayer
            key={`${media.id}:${retryKey}`}
            src={media.source as PlayerSrc}
            autoPlay={state.shouldAutoPlay || isLive}
            title={media.title}
            artist={media.artist}
            crossOrigin=""
            {...(media.posterUrl !== null && !isAudio ? { poster: media.posterUrl } : {})}
            {...(isLive ? { streamType: "live" as const, muted: true } : {})}
            {...(isAudio ? { viewType: "audio" as const } : { aspectRatio: "16/9" })}
            onCanPlay={() => setStatus("ready")}
            onError={() => setStatus("error")}
          >
            <MediaProvider />
            {isAudio ? (
              <DefaultAudioLayout icons={defaultLayoutIcons} />
            ) : (
              <DefaultVideoLayout
                icons={defaultLayoutIcons}
                {...(liveSlots !== null ? { slots: liveSlots } : {})}
              />
            )}
          </MediaPlayer>
        );
      })()}
      {!isAudio && status === "loading" && (
        <div className={styles.playerSkeleton} role="status" aria-label="Loading stream" />
      )}
      {!isAudio && status === "error" && (
        <div className={styles.playerError} role="alert">
          <p className={styles.playerErrorText}>
            The stream couldn&apos;t be loaded. It may have just ended, or the connection hiccuped.
          </p>
          <button
            type="button"
            className={styles.playerErrorRetry}
            onClick={() => {
              setRetryKey((k) => k + 1);
              setStatus("loading");
            }}
          >
            Try again
          </button>
        </div>
      )}
      {presentation === "collapsed" && (
        <div className={styles.collapsedActions}>
          <a
            href={media.contentUrl}
            className={styles.expandButton}
            aria-label="Go to content"
            title="Go to content"
            onClick={(event) => {
              // A plain left click stays in-app; a modified click or a new tab keeps the native link.
              if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              void navigate({ href: media.contentUrl });
            }}
          >
            {"↗"}
          </a>
          <CloseButton onClose={actions.clear} />
        </div>
      )}
      {/* Last, so the live page's portaled controls sit above Vidstack's own chrome. Only the
          expanded player has room for them; the collapsed mini player has none. */}
      {presentation === "expanded" && <div ref={setPlayerChrome} className={styles.chrome} />}
    </div>
  );
}

/** Close button for the collapsed player. */
function CloseButton({ onClose }: { readonly onClose: () => void }) {
  return (
    <button
      type="button"
      className={styles.closeButton}
      onClick={onClose}
      aria-label="Close player"
    >
      {"✕"}
    </button>
  );
}
