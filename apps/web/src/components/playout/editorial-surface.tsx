import { useEffect, useRef, useState } from "react";
import type React from "react";
import type {
  ChannelContent,
  ChannelQueueStatus,
  PoolCandidate,
  SseTopic,
} from "@snc/shared";

import { AddContentForm } from "../admin/add-content-form.js";
import { ContentPoolTable } from "../admin/content-pool-table.js";
import { ContentSearchPicker } from "../admin/content-search-picker.js";
import { PoolItemPicker } from "../admin/pool-item-picker.js";
import { QueueItemRow } from "../admin/queue-item-row.js";
import { useEditorialApi } from "./editorial-api.js";
import type { EditorialApi } from "./editorial-api.js";
import { retryPlayoutIngest } from "../../lib/playout.js";
import { formatSeconds } from "../../lib/format-duration.js";
import { usePolling } from "../../hooks/use-polling.js";
import { useSpineStatus, useSpineTopic } from "../../contexts/spine-context.js";
import type { SpineStatus } from "../../contexts/spine-store.js";
import errorStyles from "../../styles/error-alert.module.css";
import listingStyles from "../../styles/listing-page.module.css";
import styles from "../../routes/admin/playout.module.css";

// ── Constants ──

const QUEUE_POLL_INTERVAL_MS = 3_000;
const POOL_INGEST_POLL_INTERVAL_MS = 2_000;
const POOL_INGEST_POLL_MAX_DURATION_MS = 10 * 60 * 1_000;
const POOL_INGEST_MAX_CONSECUTIVE_FAILURES = 3;

type SearchPickerKind = "queue" | "pool";

type PoolState =
  | { readonly status: "loading"; readonly channelId: string }
  | { readonly status: "loaded"; readonly channelId: string; readonly items: ChannelContent[] }
  | { readonly status: "error"; readonly channelId: string; readonly message: string };

/** Default staleness threshold: ~2× the spine's 25s heartbeat — a missed window. */
const STALE_THRESHOLD_MS = 50_000;

// ── Channel Queue Hook ──

interface ChannelQueueState {
  /** Latest queue status, or null while loading / no channel selected. */
  readonly data: ChannelQueueStatus | null;
  /** Epoch ms of the last successful (non-error) fetch — the freshness stamp. */
  readonly lastUpdatedAt: number | null;
  /** Trigger an immediate out-of-cycle re-fetch (e.g. on a spine event). */
  readonly refetch: () => void;
}

/**
 * Channel queue status: spine-driven re-fetch with a 3s poll as the degraded
 * fallback. `lastUpdatedAt` stamps every successful fetch so staleness is measured by
 * data age, not socket state (the spine can be open while a re-fetch fails).
 *
 * @param fetchQueue - The injected queue fetcher (admin or creator scope).
 */
function useChannelQueue(
  channelId: string | null,
  fetchQueue: EditorialApi["fetchChannelQueue"],
): ChannelQueueState {
  // The fetcher resolves null when no channel is selected, so no request fires;
  // re-subscribing on `channelId` resets status to null between channels.
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  const { data, refetch } = usePolling<ChannelQueueStatus | null>(
    () =>
      channelId
        ? fetchQueue(channelId).then((d) => {
            setLastUpdatedAt(Date.now());
            return d;
          })
        : Promise.resolve(null),
    QUEUE_POLL_INTERVAL_MS,
    { key: channelId },
  );

  return { data, lastUpdatedAt, refetch };
}

// ── Playout Status Bar ──

/** Relative "updated Ns ago" label from a freshness stamp. */
function relativeAge(lastUpdatedAt: number | null): string {
  if (lastUpdatedAt === null) return "not yet updated";
  const secs = Math.max(0, Math.round((Date.now() - lastUpdatedAt) / 1000));
  if (secs < 60) return `updated ${secs}s ago`;
  return `updated ${Math.round(secs / 60)}m ago`;
}

/**
 * Connection-state indicator + stale banner. A persistent subtle "Connected"/"Reconnecting"
 * pill (distinct from channel airing states LIVE/SCHEDULED/OFFLINE), plus a prominent banner
 * when the spine isn't open OR the data has aged past the threshold — killing the silent-stale
 * failure mode. Designed as a single status slot that the future drift/restart banner
 * (bold-channel-topology-drift-detection) can share.
 */
function PlayoutStatusBar({
  spineStatus,
  lastUpdatedAt,
  staleThresholdMs = STALE_THRESHOLD_MS,
}: {
  readonly spineStatus: SpineStatus;
  readonly lastUpdatedAt: number | null;
  readonly staleThresholdMs?: number;
}): React.ReactElement {
  const dataStale =
    lastUpdatedAt !== null && Date.now() - lastUpdatedAt > staleThresholdMs;
  const isStale = spineStatus !== "open" || dataStale;

  return (
    <div className={styles.statusBar}>
      <span
        className={spineStatus === "open" ? styles.connLive : styles.connReconnecting}
        aria-live="polite"
      >
        <span className={styles.connDot} aria-hidden="true" />
        {spineStatus === "open" ? "Connected" : "Reconnecting…"}
      </span>
      {isStale && (
        <div className={styles.staleBanner} role="status">
          Data may be out of date — {relativeAge(lastUpdatedAt)}.
        </div>
      )}
    </div>
  );
}

// ── Editorial Surface ──

export interface EditorialSurfaceProps {
  readonly channelId: string;
  /**
   * Spine topic this surface subscribes to for queue-refetch. The admin mount passes
   * `"playout"`; the creator mount passes `"content"`. Kept a prop (not hardcoded) so
   * the `<SpineProvider topics={…}>` and topic choice live at the mount level.
   */
  readonly spineTopic: SseTopic;
  /** Capabilities the mount grants; creator mount omits CRUD/broadcast/tabs/create. */
  readonly capabilities: {
    readonly channelCrud: boolean; // admin only
    readonly broadcastBanner: boolean; // admin only
    readonly channelTabs: boolean; // admin only (creator = single channel)
    /**
     * Whether to render the "+ Create New" pool affordance. Admin only — it calls
     * the admin-scoped `createPlayoutItem` (`POST /api/playout/items`) and assigns
     * the returned playout-item id, which the creator content path rejects (creator
     * pools are content-only). Creators add to their pool via the search picker over
     * their own existing content instead.
     */
    readonly canCreateContent: boolean;
  };
  /**
   * Optional callback invoked when the surface observes a now-playing transition or
   * completes a skip, so mount-level summaries (such as the S/NC TV broadcast banner)
   * stay synced even when SSE is unavailable.
   */
  readonly onPlayoutStateChange?: () => void;
}

/**
 * Channel-scoped editorial body: connection/stale status bar, Now Playing + Skip, the
 * editable Queue, and the Content Pool. Presentational over the channel-scoped playout
 * APIs — the mount owns multi-channel context (tabs, CRUD, engine-restart) and the
 * `<SpineProvider>`. Refetch is spine-driven on `spineTopic` with a 3s poll fallback.
 */
export function EditorialSurface({
  channelId,
  spineTopic,
  capabilities,
  onPlayoutStateChange,
}: EditorialSurfaceProps): React.ReactElement {
  const api = useEditorialApi();
  const {
    fetchChannelQueue,
    fetchChannelContent,
    skipChannelTrack,
    insertQueueItem,
    removeQueueItem,
    assignChannelContent,
    removeChannelContent,
  } = api;

  const { data: queueStatus, lastUpdatedAt, refetch: refetchQueue } =
    useChannelQueue(channelId, fetchChannelQueue);

  // Spine-driven freshness: re-fetch the queue on a topic event instead of waiting up to
  // 3s. The poll inside useChannelQueue stays as the degraded fallback.
  useSpineTopic(spineTopic, () => {
    refetchQueue();
  });
  const spineStatus = useSpineStatus().status;

  // Nothing-playing tri-state: a null queue is only "loading" before the first fetch.
  // Once we've fetched at least once but the data is stale or the spine is down, the
  // honest read is "Liquidsoap not responding", not a perpetual "Loading…".
  const queueNotResponding =
    queueStatus === null &&
    lastUpdatedAt !== null &&
    (spineStatus !== "open" || Date.now() - lastUpdatedAt > STALE_THRESHOLD_MS);

  const [poolState, setPoolState] = useState<PoolState>({
    status: "loading",
    channelId,
  });
  const currentPool: PoolState =
    poolState.channelId === channelId
      ? poolState
      : { status: "loading", channelId };
  const poolItems = currentPool.status === "loaded" ? currentPool.items : [];
  const poolError = currentPool.status === "error" ? currentPool.message : null;
  const [poolPollRevision, setPoolPollRevision] = useState(0);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showSearchPicker, setShowSearchPicker] = useState<SearchPickerKind | null>(null);
  const queuePickerTriggerRef = useRef<HTMLButtonElement>(null);
  const poolPickerTriggerRef = useRef<HTMLButtonElement>(null);
  const createNewTriggerRef = useRef<HTMLButtonElement>(null);
  const focusRestoreFrameRef = useRef<number | null>(null);
  const observedNowPlayingRef = useRef<{
    initialized: boolean;
    key: string | null;
  }>({ initialized: false, key: null });

  const onPlayoutStateChangeRef = useRef(onPlayoutStateChange);
  onPlayoutStateChangeRef.current = onPlayoutStateChange;

  useEffect(() => {
    if (queueStatus === null) return;
    const nextKey = queueStatus.nowPlaying
      ? `${queueStatus.nowPlaying.id}:${queueStatus.nowPlaying.title ?? ""}`
      : null;
    if (!observedNowPlayingRef.current.initialized) {
      observedNowPlayingRef.current = { initialized: true, key: nextKey };
      return;
    }
    if (observedNowPlayingRef.current.key !== nextKey) {
      observedNowPlayingRef.current.key = nextKey;
      onPlayoutStateChangeRef.current?.();
    }
  }, [queueStatus]);

  useEffect(() => () => {
    if (focusRestoreFrameRef.current !== null) {
      window.cancelAnimationFrame(focusRestoreFrameRef.current);
    }
  }, []);

  const openSearchPicker = (picker: SearchPickerKind): void => {
    if (focusRestoreFrameRef.current !== null) {
      window.cancelAnimationFrame(focusRestoreFrameRef.current);
      focusRestoreFrameRef.current = null;
    }
    setShowSearchPicker(picker);
  };

  const closeSearchPicker = (): void => {
    if (showSearchPicker === null) return;
    const trigger = showSearchPicker === "queue"
      ? queuePickerTriggerRef.current
      : poolPickerTriggerRef.current;
    setShowSearchPicker(null);

    // Defer past an outside pointer's native focus change so it cannot overwrite
    // the trigger focus. Opening another picker cancels the stale restoration.
    focusRestoreFrameRef.current = window.requestAnimationFrame(() => {
      focusRestoreFrameRef.current = null;
      trigger?.focus();
    });
  };

  const toggleSearchPicker = (picker: SearchPickerKind): void => {
    if (showSearchPicker === picker) {
      closeSearchPicker();
      return;
    }
    openSearchPicker(picker);
  };

  const [skipError, setSkipError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Fetch content pool when the channel changes. A slower response or failure
  // from the previous channel must not replace the newly selected channel's pool.
  useEffect(() => {
    let active = true;
    const loadPool = async (): Promise<void> => {
      try {
        const data = await fetchChannelContent(channelId);
        if (!active) return;
        setPoolState({ status: "loaded", channelId, items: data.items });
      } catch (e) {
        if (!active) return;
        setPoolState({
          status: "error",
          channelId,
          message: e instanceof Error ? e.message : "Failed to load content pool",
        });
      }
    };
    void loadPool();
    return () => {
      active = false;
    };
  }, [channelId, fetchChannelContent]);

  // After an upload, check until every ingest reaches a terminal state, ten minutes
  // elapse, or three consecutive requests fail. The effect owns teardown so switching
  // channels or unmounting cancels the next poll and ignores an in-flight response.
  useEffect(() => {
    if (poolPollRevision === 0) return;

    let active = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let consecutiveFailures = 0;
    const startedAt = Date.now();
    const scheduleNextPoll = (): void => {
      if (!active || Date.now() - startedAt >= POOL_INGEST_POLL_MAX_DURATION_MS) return;
      timeoutId = setTimeout(() => void poll(), POOL_INGEST_POLL_INTERVAL_MS);
    };
    const poll = async (): Promise<void> => {
      try {
        const data = await fetchChannelContent(channelId);
        if (!active) return;
        consecutiveFailures = 0;
        setPoolState({ status: "loaded", channelId, items: data.items });
        const ingestInProgress = data.items.some(
          (item) =>
            item.processingStatus === "pending" ||
            item.processingStatus === "uploading" ||
            item.processingStatus === "processing",
        );
        if (ingestInProgress) scheduleNextPoll();
      } catch {
        // Keep the last fetched pool visible; repeated failures stop this poll silently.
        if (!active) return;
        consecutiveFailures += 1;
        if (consecutiveFailures < POOL_INGEST_MAX_CONSECUTIVE_FAILURES) {
          scheduleNextPoll();
        }
      }
    };

    scheduleNextPoll();
    return () => {
      active = false;
      if (timeoutId !== null) clearTimeout(timeoutId);
    };
  }, [channelId, fetchChannelContent, poolPollRevision]);

  const handleSkip = async (): Promise<void> => {
    setSkipError(null);
    try {
      await skipChannelTrack(channelId);
      refetchQueue();
      onPlayoutStateChangeRef.current?.();
    } catch (e) {
      setSkipError(e instanceof Error ? e.message : "Failed to skip track");
    }
  };

  const handleRemoveQueueItem = async (entryId: string): Promise<void> => {
    setActionError(null);
    try {
      await removeQueueItem(channelId, entryId);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to remove queue item");
    }
  };

  const handlePlayNext = async (item: ChannelContent): Promise<void> => {
    // Both source types are queueable: a playout row carries `playoutItemId`, a
    // creator-content row carries `contentId` (exactly one is set per the pool's
    // CHECK). Send the matching discriminated source so the backend writes the
    // right column. A pool row with neither set is malformed — skip it.
    const source =
      item.playoutItemId !== null
        ? { playoutItemId: item.playoutItemId }
        : item.contentId !== null
          ? { contentId: item.contentId }
          : null;
    if (source === null) return;
    setActionError(null);
    try {
      await insertQueueItem(channelId, source, 1);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to queue item");
    }
  };

  const handleAssignContent = async (item: PoolCandidate): Promise<void> => {
    setActionError(null);
    try {
      if (item.sourceType === "playout") {
        await assignChannelContent(channelId, [item.id]);
      } else {
        await assignChannelContent(channelId, undefined, [item.id]);
      }
      // Refresh pool
      const data = await fetchChannelContent(channelId);
      setPoolState({ status: "loaded", channelId, items: data.items });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to assign content");
    }
  };

  const handleRemovePoolItem = async (item: ChannelContent): Promise<void> => {
    setActionError(null);
    try {
      if (item.playoutItemId !== null) {
        await removeChannelContent(channelId, [item.playoutItemId]);
      } else if (item.contentId !== null) {
        await removeChannelContent(channelId, undefined, [item.contentId]);
      }
      setPoolState((prev) =>
        prev.channelId === channelId && prev.status === "loaded"
          ? {
              status: "loaded",
              channelId,
              items: prev.items.filter((p) => p.id !== item.id),
            }
          : prev,
      );
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to remove content");
    }
  };

  const handleRetryPoolItem = async (item: ChannelContent): Promise<void> => {
    if (!item.playoutItemId) return;
    setActionError(null);
    try {
      await retryPlayoutIngest(item.playoutItemId);
      // Refresh the pool to reflect the new processingStatus
      const data = await fetchChannelContent(channelId);
      setPoolState({ status: "loaded", channelId, items: data.items });
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to retry ingest");
    }
  };

  const handleUploadComplete = (): void => {
    setPoolPollRevision((revision) => revision + 1);
  };

  // Compute cumulative estimated start times for each upcoming queue entry
  const upcomingWithEstimates = (queueStatus?.upcoming ?? []).map((entry, index, arr) => {
    const cumulativeSecs = arr.slice(0, index).reduce<number | null>((acc, e) => {
      if (acc === null || e.duration === null) return null;
      return acc + e.duration;
    }, 0);
    return { entry, estimatedStart: cumulativeSecs };
  });

  return (
    <>
      <PlayoutStatusBar spineStatus={spineStatus} lastUpdatedAt={lastUpdatedAt} />

      {/* Global action error */}
      {actionError !== null && (
        <div className={errorStyles.error} role="alert">
          {actionError}
        </div>
      )}

      {/* Now Playing */}
      <section className={styles.section}>
        <h2 className={styles.sectionHeading}>Now Playing</h2>

        {skipError !== null && (
          <div className={errorStyles.error} role="alert">
            {skipError}
          </div>
        )}

        {queueStatus === null ? (
          <p className={listingStyles.status}>
            {queueNotResponding
              ? "Playout engine not responding — data may be out of date."
              : "Loading…"}
          </p>
        ) : queueStatus.nowPlaying != null ? (
          <div className={styles.nowPlayingCard}>
            <div className={styles.nowPlayingInfo}>
              <span className={styles.nowPlayingTitle}>
                {queueStatus.nowPlaying.title ?? "—"}
              </span>
              {queueStatus.nowPlaying.duration !== null && (
                <span className={styles.nowPlayingTime}>
                  {formatSeconds(queueStatus.nowPlaying.duration)}
                </span>
              )}
            </div>
            <button
              type="button"
              className={styles.skipButton}
              onClick={() => void handleSkip()}
            >
              Skip
            </button>
          </div>
        ) : (
          <div className={styles.nowPlayingCard}>
            <p className={listingStyles.status} style={{ margin: 0 }}>Nothing playing</p>
            <div className={styles.skipDisabledGroup}>
              <button
                type="button"
                className={styles.skipButton}
                disabled
                aria-disabled="true"
              >
                Skip
              </button>
              <span className={styles.skipDisabledReason}>No active track</span>
            </div>
          </div>
        )}
      </section>

      {/* Queue */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionHeading}>Queue</h2>
          <div style={{ position: "relative" }}>
            <button
              ref={queuePickerTriggerRef}
              type="button"
              className={styles.addButton}
              onClick={() => toggleSearchPicker("queue")}
            >
              + Add to Queue
            </button>
            {showSearchPicker === "queue" && (
              <PoolItemPicker
                poolItems={poolItems}
                error={poolError}
                onSelect={(item) => void handlePlayNext(item)}
                onClose={closeSearchPicker}
              />
            )}
          </div>
        </div>

        {upcomingWithEstimates.length > 0 ? (
          <ul className={styles.queueList} aria-label="Upcoming queue">
            {upcomingWithEstimates.map(({ entry, estimatedStart }, index) => (
              <QueueItemRow
                key={entry.id}
                entry={entry}
                position={index + 1}
                estimatedStart={estimatedStart}
                onRemove={() => void handleRemoveQueueItem(entry.id)}
              />
            ))}
          </ul>
        ) : (
          <p className={styles.queueEmpty}>
            {queueStatus === null ? "Loading…" : "Queue empty — content pool will auto-play."}
          </p>
        )}
      </section>

      {/* Content Pool */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionHeading}>
            Content Pool
            {queueStatus !== null && ` (${queueStatus.poolSize} items)`}
          </h2>
          <div style={{ display: "flex", gap: "var(--space-sm)", alignItems: "center", position: "relative" }}>
            <div style={{ position: "relative" }}>
              <button
                ref={poolPickerTriggerRef}
                type="button"
                className={styles.addButton}
                onClick={() => toggleSearchPicker("pool")}
              >
                + Add Content
              </button>
              {showSearchPicker === "pool" && (
                <ContentSearchPicker
                  channelId={channelId}
                  onSelect={(item) => void handleAssignContent(item)}
                  onClose={closeSearchPicker}
                />
              )}
            </div>
            {/* Admin-only: "Create New" calls the admin-scoped createPlayoutItem +
                playout-item assignment, which the creator content path rejects. */}
            {capabilities.canCreateContent && (
              <button
                ref={createNewTriggerRef}
                type="button"
                className={styles.addButton}
                onClick={() => setShowAddForm(!showAddForm)}
              >
                + Create New
              </button>
            )}
          </div>
        </div>

        {capabilities.canCreateContent && showAddForm && (
          <AddContentForm
            channelId={channelId}
            onAdded={() => {
              setShowAddForm(false);
              void (async () => {
                try {
                  const data = await fetchChannelContent(channelId);
                  setPoolState((prev) =>
                    prev.channelId === channelId
                      ? { status: "loaded", channelId, items: data.items }
                      : prev,
                  );
                } catch {
                  // Retain the last fetched pool (or existing error) on a transient post-add refresh failure.
                }
              })();
            }}
            onUploadComplete={handleUploadComplete}
            onCancel={() => {
              setShowAddForm(false);
              createNewTriggerRef.current?.focus();
            }}
          />
        )}

        {currentPool.status === "error" ? (
          <div className={errorStyles.error} role="alert">
            {currentPool.message}
          </div>
        ) : currentPool.status === "loading" ? (
          <p className={listingStyles.status}>Loading…</p>
        ) : (
          <ContentPoolTable
            items={currentPool.items}
            onRemove={(item) => void handleRemovePoolItem(item)}
            onRetry={(item) => void handleRetryPoolItem(item)}
          />
        )}
      </section>
    </>
  );
}
