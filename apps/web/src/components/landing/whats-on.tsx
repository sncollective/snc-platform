import type React from "react";
import type { ChannelListResponse } from "@snc/shared";

import { ChannelCard } from "./channel-card.js";
import sectionStyles from "../../styles/landing-section.module.css";
import styles from "./whats-on.module.css";

// ── Public API ──

export interface WhatsOnProps {
  readonly channels: ChannelListResponse;
}

/**
 * Render the "What's On" channel strip on the landing page, or nothing when no channel
 * exists: a landing section with nothing to show is omitted rather than left as an empty
 * box. The /live route keeps its own empty state.
 */
export function WhatsOn({ channels }: WhatsOnProps): React.ReactElement | null {
  if (channels.channels.length === 0) return null;

  return (
    <section className={sectionStyles.section}>
      <h2 className={sectionStyles.heading}>What's On</h2>
      <div
        className={styles.channelStrip}
        data-count={channels.channels.length}
        role="region"
        aria-label="Streaming channels"
        tabIndex={0}
      >
        {channels.channels.map((channel) => (
          <ChannelCard key={channel.id} channel={channel} />
        ))}
      </div>
    </section>
  );
}
