import { useState, useEffect } from "react";
import type React from "react";

import { clsx } from "clsx/lite";

import { apiGet, apiMutate } from "../../lib/fetch-utils.js";
import buttonStyles from "../../styles/button.module.css";
import styles from "./follow-button.module.css";

// ── Public Types ──

export interface FollowButtonProps {
  readonly creatorId: string;
  readonly isAuthenticated: boolean;
}

// ── Public API ──

/**
 * Follow/unfollow button for creator pages. Shows follower count. A signed-out visitor gets the
 * same control marked `aria-disabled` (the title says why) instead of a 401 on click.
 */
export function FollowButton({
  creatorId,
  isAuthenticated,
}: FollowButtonProps): React.ReactElement {
  const [isFollowing, setIsFollowing] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isToggling, setIsToggling] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) {
      setIsFollowing(false);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    const fetchStatus = async () => {
      try {
        const status = await apiGet<{
          isFollowing: boolean;
          followerCount: number;
        }>(`/api/creators/${creatorId}/follow`);
        if (cancelled) return;
        setIsFollowing(status.isFollowing);
        setFollowerCount(status.followerCount);
      } catch {
        // Degrade gracefully rather than emitting an unhandled rejection
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void fetchStatus();
    return () => {
      cancelled = true;
    };
  }, [creatorId, isAuthenticated]);

  const handleToggle = async () => {
    if (!isAuthenticated || isToggling) return;

    setIsToggling(true);
    try {
      if (isFollowing) {
        await apiMutate(`/api/creators/${creatorId}/follow`, { method: "DELETE" });
        setIsFollowing(false);
        setFollowerCount((c) => Math.max(0, c - 1));
      } else {
        await apiMutate(`/api/creators/${creatorId}/follow`, { method: "POST" });
        setIsFollowing(true);
        setFollowerCount((c) => c + 1);
      }
    } catch {
      // Keep previous follow state if the mutation fails
    } finally {
      setIsToggling(false);
    }
  };

  if (isLoading) return <span className={styles.placeholder} />;

  return (
    <div className={styles.container}>
      <button
        type="button"
        className={clsx(buttonStyles.outlineButton, styles.button, isFollowing && styles.following)}
        onClick={() => { void handleToggle(); }}
        disabled={isToggling}
        aria-disabled={!isAuthenticated || isToggling}
        title={isAuthenticated ? undefined : "Sign in to follow"}
      >
        {isFollowing ? "Following" : "Follow"}
      </button>
      {followerCount > 0 && (
        <span className={styles.count}>{followerCount}</span>
      )}
    </div>
  );
}
