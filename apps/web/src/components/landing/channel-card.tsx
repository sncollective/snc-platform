import type React from "react";
import { Link } from "@tanstack/react-router";
import type { Channel } from "@snc/shared";

import { itemUnitStyle } from "../../lib/showcase-item-voice.js";
import styles from "./channel-card.module.css";

export interface ChannelCardProps {
  readonly channel: Channel;
}

/* A channel is a broadcast unit: it wears the TV voice on whichever page it is shown. */
const CHANNEL_ITEM_STYLE = itemUnitStyle("tv");

/** Render a single streaming channel as a mini "TV screen" card. */
export function ChannelCard({ channel }: ChannelCardProps): React.ReactElement {
  const isLive = channel.liveState === "live-creator";
  const nowPlayingText = channel.nowPlaying?.title ?? null;
  const creatorName = channel.creator?.displayName ?? null;

  return (
    <Link
      to="/live"
      search={{ channel: channel.id }}
      className={isLive ? styles.cardLive : styles.card}
      data-item-voice="tv"
      style={CHANNEL_ITEM_STYLE}
    >
      <div className={styles.header}>
        {isLive ? (
          <span className={styles.liveBadge}>
            <span className={styles.liveDot} />
            LIVE
          </span>
        ) : (
          <span className={styles.nowPlayingBadge}>NOW PLAYING</span>
        )}
        {isLive && channel.viewerCount > 0 && (
          <span className={styles.viewerCount}>
            {channel.viewerCount} watching
          </span>
        )}
      </div>
      <div className={styles.info}>
        <span className={styles.channelName}>{channel.name}</span>
        {isLive && creatorName && (
          <span className={styles.creatorName}>{creatorName}</span>
        )}
        {!isLive && nowPlayingText && (
          <span className={styles.trackTitle}>{nowPlayingText}</span>
        )}
      </div>
    </Link>
  );
}
