import type React from "react";
import { Component, Suspense, lazy, useEffect, useRef, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";

import { useNavigate } from "@tanstack/react-router";
import type { ChannelListResponse } from "@snc/shared/streaming";

import { clsx } from "clsx/lite";

import { useGlobalPlayer } from "../../contexts/global-player-context.js";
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

// ── Private: lazy player chunk ──

type InnerPlayerModule = typeof import("./global-player-inner.js");

/** Builds a lazy wrapper around the player chunk; each wrapper runs its import once. */
function lazyInnerPlayer(): React.LazyExoticComponent<InnerPlayerModule["GlobalPlayerInner"]> {
  return lazy(async () => {
    const module: InnerPlayerModule = await import("./global-player-inner.js");
    return { default: module.GlobalPlayerInner };
  });
}

/**
 * Confines a failed player chunk to the player box. Without it the rejection would climb to the
 * route's error boundary and replace the whole page; here it feeds the player's own error overlay,
 * whose "Try again" remounts this boundary and re-requests the chunk.
 */
class PlayerChunkBoundary extends Component<
  Readonly<{ onError: (error: Error) => void; children: ReactNode }>,
  { failed: boolean }
> {
  override state: { failed: boolean } = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, _info: ErrorInfo): void {
    this.props.onError(error);
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

// ── Public API ──

/**
 * Single persistent media player rendered in the root layout. CSS controls expanded/collapsed/hidden
 * presentation. The collapsed player's "Go to content" link is a router navigation, so following it
 * keeps the player (and playback) alive instead of reloading the document.
 *
 * This guard is free of Vidstack: it renders nothing while no media is loaded, and only then pulls
 * the player chunk (Vidstack JS plus its four stylesheets) through `React.lazy`. Everything the live
 * page depends on — the frame, the skeleton and the chrome layer it portals into — renders here,
 * synchronously, ahead of the chunk arriving.
 */
export function GlobalPlayer({ routeVoiceAttributes }: GlobalPlayerProps): React.ReactElement | null {
  const { state, presentation, actions, setPlayerChrome } = useGlobalPlayer();
  const navigate = useNavigate();

  // PlayerStatus drives the skeleton and error overlays (non-audio only). It belongs to the media
  // item that produced it: the previous id is stored beside it, and a different id resets the status
  // during this very render, so the first frame of a new item already reads "loading" and the
  // frame never collapses to zero height while an effect would have caught up.
  const mediaId = state.media?.id ?? null;
  const [statusFor, setStatusFor] = useState<string | null>(mediaId);
  const [status, setStatus] = useState<PlayerStatus>("loading");
  // The lazy wrapper over the player chunk. It lives here and not in the suspending child: a
  // component that suspends on its initial render never commits, so React discards its state, and
  // a wrapper created there is rebuilt uninitialized on every retry and suspends forever. This
  // guard never suspends itself, so its state commits while the chunk is still downloading, and
  // the retry reads the one wrapper that has settled.
  const [innerPlayer, setInnerPlayer] = useState(lazyInnerPlayer);
  // Whether the player chunk itself failed to load (the boundary's onError). A boundary that caught
  // a rejected import renders nothing until it is remounted, and `React.lazy` caches a rejection,
  // so a media switch after such a failure rebuilds the lazy wrapper and bumps the retry key
  // below; a normal switch never does (the settled wrapper stays, so nothing suspends again).
  const [chunkFailed, setChunkFailed] = useState(false);
  // Bumping retryKey remounts the player chunk without changing the media item.
  const [retryKey, setRetryKey] = useState(0);
  if (statusFor !== mediaId) {
    setStatusFor(mediaId);
    setStatus("loading");
    if (chunkFailed) {
      setChunkFailed(false);
      setInnerPlayer(lazyInnerPlayer());
      setRetryKey((k) => k + 1);
    }
  }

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

  if (!state.media) return null;

  const InnerPlayer = innerPlayer;
  const { media } = state;
  const isAudio = media.contentType === "audio";
  const isLive = media.streamType === "live";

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
      {/* No fallback element: while the chunk loads, pendingFrame holds the 16:9 frame and the
          skeleton below covers it, so the live layout's height never moves. Keyed on the retry
          count alone: a channel switch keeps the settled wrapper, and with it the mounted
          MediaPlayer (which re-keys on the new item), instead of suspending again; only a retry
          or a switch after a failed chunk bumps the key, so that boundary remounts. */}
      <PlayerChunkBoundary
        key={retryKey}
        onError={() => {
          setChunkFailed(true);
          setStatus("error");
        }}
      >
        <Suspense fallback={null}>
          <InnerPlayer
            media={media}
            autoPlay={state.shouldAutoPlay || isLive}
            hideLiveBadge={state.liveBadgeHidden}
            onCanPlay={() => setStatus("ready")}
            onError={() => setStatus("error")}
          />
        </Suspense>
      </PlayerChunkBoundary>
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
              setInnerPlayer(lazyInnerPlayer());
              setRetryKey((k) => k + 1);
              setChunkFailed(false);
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
