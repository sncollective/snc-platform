import type React from "react";
import { useEffect } from "react";
import type { FeedItem, SubscriptionPlan } from "@snc/shared";

import { useGlobalPlayer } from "../../contexts/global-player-context.js";
import type { MediaMetadata } from "../../contexts/global-player-context.js";
import { getCurrentPathname } from "../../lib/url.js";
import { ContentMeta } from "./content-meta.js";
import { ContentFooter } from "./content-footer.js";
import { AudioLockedView } from "./audio-locked-view.js";

import styles from "./audio-detail-view.module.css";

// ── Public Types ──

export interface AudioDetailViewProps {
  readonly item: FeedItem;
  readonly locked?: boolean;
  readonly plans?: readonly SubscriptionPlan[] | undefined;
}

// ── Public API ──

/** Consumption-only audio detail. Shows cover art with play overlay and delegates playback to GlobalPlayer. */
export function AudioDetailView({ item, locked, plans }: AudioDetailViewProps): React.ReactElement {
  const { state, presentation, actions } = useGlobalPlayer();
  // Signal expanded mode only when this content is actually playing
  useEffect(() => {
    if (state.media?.id === item.id) {
      actions.setActiveDetail(item.id);
    }
    return () => actions.setActiveDetail(null);
  }, [item.id, state.media?.id, actions]);

  const coverArtSrc = item.thumbnail?.src ?? item.thumbnailUrl;
  const coverArtSrcSet = item.thumbnail?.srcSet ?? undefined;
  const mediaSrc = item.mediaUrl;
  const isPlaying = state.media?.id === item.id;
  const playerExpanded = isPlaying && presentation === "expanded";

  if (locked === true) {
    return (
      <div className={styles.audioDetail}>
        <AudioLockedView item={item} plans={plans} />
      </div>
    );
  }

  if (!mediaSrc) {
    return (
      <div className={styles.audioDetail}>
        <div className={styles.header}>
          {coverArtSrc ? (
            <img
              src={coverArtSrc}
              alt={`Thumbnail for ${item.title}`}
              className={styles.coverArt}
              width={280}
              height={280}
              {...(coverArtSrcSet ? { srcSet: coverArtSrcSet, sizes: "280px" } : {})}
            />
          ) : (
            <div className={styles.coverArtPlaceholder} />
          )}
          <div className={styles.trackInfo}>
            <ContentMeta
              title={item.title}
              creatorName={item.creatorName}
              publishedAt={item.publishedAt}
            />
            <p className={styles.mediaUnavailableText}>Media not yet available</p>
          </div>
        </div>
        <ContentFooter description={item.description} />
      </div>
    );
  }

  const contentUrl = getCurrentPathname();
  const audioMetadata: MediaMetadata = {
    id: item.id,
    contentType: "audio",
    title: item.title,
    artist: item.creatorName,
    posterUrl: item.thumbnail?.src ?? item.thumbnailUrl,
    source: { src: mediaSrc, type: "audio/mpeg" },
    streamType: "on-demand",
    contentUrl,
  };

  return (
    <div className={styles.audioDetail}>
      <div className={styles.header}>
        {!playerExpanded ? (
          <button
            type="button"
            className={styles.coverArtWrapper}
            onClick={() => actions.play(audioMetadata)}
            aria-label="Play audio"
          >
            {coverArtSrc ? (
              <img
                src={coverArtSrc}
                alt=""
                className={styles.coverArt}
                width={280}
                height={280}
              />
            ) : (
              <div className={styles.coverArtPlaceholder} />
            )}
            <div className={styles.playOverlayIcon}>
              <div className={styles.playIcon}>{"\u25B6"}</div>
            </div>
          </button>
        ) : (
          <div className={styles.coverArtWrapper}>
            {coverArtSrc ? (
              <img
                src={coverArtSrc}
                alt=""
                className={styles.coverArt}
                width={280}
                height={280}
              />
            ) : (
              <div className={styles.coverArtPlaceholder} />
            )}
          </div>
        )}
        <div className={styles.trackInfo}>
          <ContentMeta
            title={item.title}
            creatorName={item.creatorName}
            publishedAt={item.publishedAt}
          />
          {!playerExpanded && (
            <button
              type="button"
              className={styles.playButton}
              onClick={() => actions.play(audioMetadata)}
            >
              Play
            </button>
          )}
        </div>
      </div>
      <ContentFooter description={item.description} />
    </div>
  );
}
