import { Link } from "@tanstack/react-router";
import type React from "react";
import type { CreatorListItem } from "@snc/shared";

import { OptionalImage } from "../ui/optional-image.js";
import { RelativeTime } from "../ui/relative-time.js";
import styles from "./creator-card.module.css";

// ── Public Types ──

export interface CreatorCardProps {
  readonly creator: CreatorListItem;
  readonly viewMode?: "grid" | "list";
}

// ── Private Helpers ──

const MAX_CARD_BIO_LENGTH = 105;

function getCreatorInitials(displayName: string): string {
  const words = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[words.length - 1]![0] ?? ""}`.toUpperCase();
}

function truncateBioOnWord(bio: string, maxLength = MAX_CARD_BIO_LENGTH): string {
  const normalized = bio.trim().replace(/\s+/g, " ");
  if (normalized.length <= maxLength) return normalized;

  const sliced = normalized.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(" ");
  const boundary = lastSpace > Math.floor(maxLength * 0.5) ? sliced.slice(0, lastSpace) : sliced;
  return `${boundary.replace(/[\s,.;:–-]+$/, "")}…`;
}

// ── Public API ──

/** Render a creator in grid card or list row format with avatar, display name, bio, and content count. */
export function CreatorCard({ creator, viewMode = "grid" }: CreatorCardProps): React.ReactElement {
  const avatarSrc = creator.avatar?.src ?? creator.avatarUrl;
  const avatarSrcSet = creator.avatar?.srcSet ?? null;
  const creatorSlug = creator.handle ?? creator.id;
  const initials = getCreatorInitials(creator.displayName);

  const postLabel =
    creator.contentCount === 0
      ? "No posts yet"
      : `${creator.contentCount} ${creator.contentCount === 1 ? "post" : "posts"}`;

  const subscribedBadge = creator.isSubscribed ? (
    <span className={styles.subscribedStar} aria-label="Subscribed">
      ★
    </span>
  ) : null;

  if (viewMode === "list") {
    return (
      <div className={styles.listItem}>
        <Link
          to="/creators/$creatorId"
          params={{ creatorId: creatorSlug }}
          className={styles.listItemLink}
        >
          <div className={styles.listAvatarWrapper}>
            <OptionalImage
              src={avatarSrc}
              alt={`${creator.displayName} avatar`}
              className={styles.listAvatar!}
              placeholderClassName={styles.listAvatarPlaceholder!}
              placeholderContent={initials}
              loading="lazy"
              width={40}
              height={40}
              srcSet={avatarSrcSet}
            />
          </div>
          <span className={styles.listDisplayName}>
            {creator.displayName}
            {subscribedBadge}
          </span>
          <span className={styles.listContentCount}>
            {postLabel}
          </span>
          {creator.subscriberCount !== undefined && (
            <span className={styles.listMeta}>
              {creator.subscriberCount} {creator.subscriberCount === 1 ? "subscriber" : "subscribers"}
            </span>
          )}
          {creator.lastPublishedAt !== undefined && creator.lastPublishedAt !== null && (
            <RelativeTime dateTime={creator.lastPublishedAt} className={styles.listMeta} prefix="Last post " />
          )}
        </Link>
        {creator.canManage && (
          <Link
            to="/creators/$creatorId/manage"
            params={{ creatorId: creatorSlug }}
            className={styles.manageLink}
          >
            Manage
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <Link
        to="/creators/$creatorId"
        params={{ creatorId: creatorSlug }}
        className={styles.cardLink}
      >
        <div className={styles.avatarWrapper}>
          <OptionalImage
            src={avatarSrc}
            alt={`${creator.displayName} avatar`}
            className={styles.avatar!}
            placeholderClassName={styles.avatarPlaceholder!}
            placeholderContent={initials}
            loading="lazy"
            width={80}
            height={80}
            srcSet={avatarSrcSet}
          />
        </div>
        <div className={styles.info}>
          <h3 className={styles.displayName}>
            {creator.displayName}
            {subscribedBadge}
          </h3>
          {creator.bio && (
            <p className={styles.bio}>{truncateBioOnWord(creator.bio)}</p>
          )}
          <span className={styles.contentCount}>
            {postLabel}
          </span>
        </div>
      </Link>
      {creator.canManage && (
        <Link
          to="/creators/$creatorId/manage"
          params={{ creatorId: creatorSlug }}
          className={styles.manageLink}
        >
          Manage
        </Link>
      )}
    </div>
  );
}
