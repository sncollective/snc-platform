import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type React from "react";
import type {
  BroadcastFeaturedLiveCreatorResponse,
  ChannelListResponse,
  ChannelLiveState,
} from "@snc/shared";

import { RouteErrorBoundary } from "../../components/error/route-error-boundary.js";
import { EditorialSurface } from "../../components/playout/editorial-surface.js";
import { EditorialApiProvider, ADMIN_EDITORIAL_API } from "../../components/playout/editorial-api.js";
import { ConfirmDialog } from "../../components/ui/confirm-dialog.js";
import { toaster } from "../../components/ui/toast.js";
import { usePolling } from "../../hooks/use-polling.js";
import { fetchApiServer } from "../../lib/api-server.js";
import { ApiServerError } from "../../lib/errors.js";
import {
  createChannel,
  deleteChannel,
  fetchBroadcastFeaturedLiveCreator,
  fetchChannelQueue,
  fetchStreamingStatus,
  updateBroadcastFeaturedLiveCreator,
} from "../../lib/playout-channels.js";
import { SpineProvider, useSpineStatus, useSpineTopic } from "../../contexts/spine-context.js";
import errorStyles from "../../styles/error-alert.module.css";
import formStyles from "../../styles/form.module.css";
import pageHeadingStyles from "../../styles/page-heading.module.css";
import listingStyles from "../../styles/listing-page.module.css";
import styles from "./playout.module.css";

// ── Route ──

export const Route = createFileRoute("/admin/playout")({
  loader: async (): Promise<{
    allChannels: ChannelListResponse["channels"];
    playoutChannels: ChannelListResponse["channels"];
    featuredLiveCreator: BroadcastFeaturedLiveCreatorResponse | null;
  }> => {
    // Queue status remains client-side; banner and channel-list inputs fail soft independently.
    const [channels, playoutFallback, featuredLiveCreator] = await Promise.all([
      (fetchApiServer({ data: "/api/streaming/status" }) as Promise<ChannelListResponse>)
        .catch(() => null),
      (fetchApiServer({
        data: "/api/playout/channels",
      }) as Promise<Pick<ChannelListResponse, "channels">>).catch(() => null),
      (fetchApiServer({
        data: "/api/playout/broadcast/featured-live-creator",
      }) as Promise<BroadcastFeaturedLiveCreatorResponse>).catch(() => null),
    ]);
    const allChannels = channels?.channels ?? [];
    const statusPlayoutChannels = allChannels.filter((c) => c.role === "playout");
    const playoutChannels =
      statusPlayoutChannels.length > 0
        ? statusPlayoutChannels
        : (playoutFallback?.channels ?? []);
    return { allChannels, playoutChannels, featuredLiveCreator };
  },
  head: () => ({
    meta: [{ title: "Playout Admin — S/NC" }],
  }),
  errorComponent: RouteErrorBoundary,
  component: PlayoutPage,
});

// ── Constants ──

const BROADCAST_STATUS_POLL_MS = 15_000;

/** Channel airing-state labels shared with `/live` (`LIVE` / `SCHEDULED` / `OFFLINE`). */
const CHANNEL_STATUS_LABELS: Record<ChannelLiveState, string> = {
  "live-creator": "LIVE",
  "scheduled-playout": "SCHEDULED",
  offline: "OFFLINE",
};

function channelStatusClass(liveState: ChannelLiveState): string | undefined {
  switch (liveState) {
    case "live-creator":
      return styles.statusLive;
    case "scheduled-playout":
      return styles.statusScheduled;
    case "offline":
      return styles.statusOffline;
  }
}

// ── Broadcast Status Component ──

/** Show S/NC TV status and manage its opt-in creator carry selection. */
function BroadcastStatus({
  channels,
  playoutChannels,
  initialFeatured,
}: {
  readonly channels: ChannelListResponse["channels"];
  readonly playoutChannels: ChannelListResponse["channels"];
  readonly initialFeatured: BroadcastFeaturedLiveCreatorResponse | null;
}): React.ReactElement | null {
  const [featured, setFeatured] = useState(initialFeatured);
  const [isSaving, setIsSaving] = useState(false);
  const [showForceClear, setShowForceClear] = useState(false);
  const broadcast = channels.find((ch) => ch.role === "broadcast");
  const refreshFeaturedRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    let refreshing = false;
    const refresh = async (): Promise<void> => {
      if (refreshing) return;
      refreshing = true;
      try {
        const next = await fetchBroadcastFeaturedLiveCreator();
        if (!cancelled) setFeatured(next);
      } catch {
        // The loader and last successful refresh remain usable during an outage.
      } finally {
        refreshing = false;
      }
    };
    refreshFeaturedRef.current = () => { void refresh(); };
    const interval = setInterval(() => { void refresh(); }, BROADCAST_STATUS_POLL_MS);
    return () => {
      cancelled = true;
      refreshFeaturedRef.current = null;
      clearInterval(interval);
    };
  }, []);

  useSpineTopic("live", () => {
    refreshFeaturedRef.current?.();
  });

  if (!broadcast) return null;

  const fallbackPlayoutChannel = broadcast.defaultPlayoutChannelId
    ? (channels.find((ch) => ch.id === broadcast.defaultPlayoutChannelId) ??
      playoutChannels.find((ch) => ch.id === broadcast.defaultPlayoutChannelId) ??
      null)
    : null;

  const isLocked = featured?.isFeaturedCreatorLive ?? false;
  const carriedName = featured?.carriedCreator?.displayName ?? null;
  const selectedName = featured?.creators.find(
    (creator) => creator.id === featured.featuredLiveCreatorId,
  )?.displayName ?? null;
  const liveCreatorName = carriedName ?? selectedName ?? "Creator on air";

  const saveSelection = async (
    creatorId: string | null,
    force = false,
  ): Promise<void> => {
    setIsSaving(true);
    try {
      const next = await updateBroadcastFeaturedLiveCreator(
        creatorId,
        force ? { force: true } : undefined,
      );
      setFeatured(next);
      setShowForceClear(false);
      toaster.success({ title: force ? "S/NC TV carry cleared" : "S/NC TV carry updated" });
    } catch (error) {
      if (force) setShowForceClear(false);
      toaster.error({
        title: force ? "Failed to force clear carry" : "Failed to update S/NC TV carry",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className={styles.broadcastSection}>
      <h2 className={styles.sectionHeading}>S/NC TV</h2>
      <div className={styles.broadcastStatus}>
        <span className={channelStatusClass(broadcast.liveState)}>
          {CHANNEL_STATUS_LABELS[broadcast.liveState]}
        </span>
        {broadcast.viewerCount > 0 && (
          <span className={styles.viewerCount}>
            {broadcast.viewerCount} viewer{broadcast.viewerCount !== 1 ? "s" : ""}
          </span>
        )}
      </div>
      {broadcast.liveState === "live-creator" ? (
        <div className={styles.nowPlaying}>
          <strong>Live:</strong> {liveCreatorName}
        </div>
      ) : broadcast.nowPlaying ? (
        <div className={styles.nowPlaying}>
          <strong>Now Playing:</strong> {broadcast.nowPlaying.title ?? "Unknown"}
          {broadcast.nowPlaying.director != null && ` — ${broadcast.nowPlaying.director}`}
        </div>
      ) : null}
      {fallbackPlayoutChannel !== null && (
        <div className={styles.fallbackPlayout}>
          <strong>Fallback playout:</strong> {fallbackPlayoutChannel.name}
        </div>
      )}

      <div className={styles.featuredCreatorControl}>
        <label htmlFor="featured-live-creator" className={styles.featuredCreatorLabel}>
          Featured live creator (S/NC TV carry)
        </label>
        <select
          id="featured-live-creator"
          className={styles.featuredCreatorSelect}
          value={featured?.featuredLiveCreatorId ?? ""}
          disabled={isSaving || isLocked}
          onChange={(event) => {
            void saveSelection(event.target.value === "" ? null : event.target.value);
          }}
        >
          <option value="">None (own channel only)</option>
          {featured?.creators.map((creator) => (
            <option key={creator.id} value={creator.id}>
              {creator.displayName}{creator.handle ? ` (@${creator.handle})` : ""}
            </option>
          ))}
        </select>
        {isLocked ? (
          <div className={styles.featuredCreatorLocked}>
            <p className={styles.featuredCreatorHelp}>
              Carry selection is locked while {carriedName ?? "the carried creator"} is live on S/NC TV.
            </p>
            <button
              type="button"
              className={styles.forceClearButton}
              disabled={isSaving}
              onClick={() => setShowForceClear(true)}
            >
              Force clear carry
            </button>
          </div>
        ) : (
          <p className={styles.featuredCreatorHelp}>
            Selected creator&apos;s live stream is carried onto S/NC TV on their next connection.
            Unselected creators stream to their own channel only.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={showForceClear}
        tone="danger"
        title="Force clear S/NC TV carry?"
        confirmLabel="Force clear carry"
        isPending={isSaving}
        onConfirm={() => { void saveSelection(null, true); }}
        onCancel={() => setShowForceClear(false)}
      >
        This disconnects the active carried publisher from SRS and returns the selection to
        None. If SRS cannot confirm disconnection, the carry stays locked.
      </ConfirmDialog>
    </section>
  );
}

// ── Page Component ──

/**
 * Admin playout management page. Wrapped in a spine connection on the admin-access
 * `playout` topic so queue/now-playing/engine state are pushed (re-fetched on event),
 * not polled on a fixed 3s cycle. Route-scoped — only the admin playout page opens a
 * connection (respects the maxConnections cap for users elsewhere).
 */
function PlayoutPage(): React.ReactElement {
  return (
    <SpineProvider topics={PLAYOUT_TOPICS}>
      <PlayoutPageInner />
    </SpineProvider>
  );
}

const PLAYOUT_TOPICS = ["playout", "live"] as const;

/** Channel tabs, queue, and content pool. */
function PlayoutPageInner(): React.ReactElement {
  const { allChannels: initialAllChannels, playoutChannels, featuredLiveCreator } = Route.useLoaderData();
  const streamingUnconfiguredRef = useRef(false);

  const fetchStreamingStatusIfConfigured = async (): Promise<ChannelListResponse> => {
    if (streamingUnconfiguredRef.current) {
      throw new ApiServerError("SRS streaming is not configured", 503, "STREAMING_NOT_CONFIGURED");
    }
    try {
      return await fetchStreamingStatus();
    } catch (error) {
      if (
        error instanceof ApiServerError &&
        error.statusCode === 503 &&
        error.code === "STREAMING_NOT_CONFIGURED"
      ) {
        streamingUnconfiguredRef.current = true;
      }
      throw error;
    }
  };

  const { data: liveChannelList, refetch: refetchChannels } = usePolling<ChannelListResponse>(
    fetchStreamingStatusIfConfigured,
    BROADCAST_STATUS_POLL_MS,
    {
      initial: { channels: initialAllChannels, defaultChannelId: null },
    },
  );
  const liveAllChannels = liveChannelList?.channels ?? initialAllChannels;

  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(
    playoutChannels[0]?.id ?? null,
  );
  const selectedChannel =
    liveAllChannels.find((ch) => ch.id === selectedChannelId) ??
    playoutChannels.find((ch) => ch.id === selectedChannelId) ??
    null;
  const isSelectedChannelProtected =
    selectedChannel !== null &&
    (selectedChannel.isCoreProtected === true ||
      liveAllChannels.some(
        (ch) => ch.role === "broadcast" && ch.defaultPlayoutChannelId === selectedChannel.id,
      ));

  const [engineStatus, setEngineStatus] = useState<"ready" | "restarting" | null>(null);
  const engineHealthPollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopEngineHealthPoll = (): void => {
    if (engineHealthPollRef.current !== null) {
      clearInterval(engineHealthPollRef.current);
      engineHealthPollRef.current = null;
    }
  };

  useEffect(() => () => {
    if (engineHealthPollRef.current !== null) {
      clearInterval(engineHealthPollRef.current);
      engineHealthPollRef.current = null;
    }
  }, []);

  // Set when a channel create/delete restarts the engine: the page reload is
  // deferred until the engine is actually ready (no fixed 500ms race that reloads
  // mid-restart and never shows the pulsing tab).
  const [reloadWhenReady, setReloadWhenReady] = useState(false);

  // Resolve engine-restart honestly off the real event (not a 500ms race), and keep
  // the top S/NC TV broadcast summary synced whenever playout or live state changes.
  useSpineTopic("playout", (event) => {
    if (event.type === "playout.engine-restarted") {
      stopEngineHealthPoll();
      setEngineStatus("ready");
      refetchChannels();
    } else if (
      event.type === "playout.now-playing-changed" ||
      event.type === "playout.queue-changed"
    ) {
      refetchChannels();
    }
  });

  useSpineTopic("live", () => {
    refetchChannels();
  });

  const spineStatus = useSpineStatus().status;
  useEffect(() => {
    if (spineStatus === "open") refetchChannels();
  }, [spineStatus, refetchChannels]);

  useEffect(() => {
    if (reloadWhenReady && engineStatus === "ready") {
      window.location.reload();
    }
  }, [reloadWhenReady, engineStatus]);

  // Channel creation state
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState("");
  const [isCreatingChannel, setIsCreatingChannel] = useState(false);
  const [showCreateConfirm, setShowCreateConfirm] = useState(false);
  const newChannelTriggerRef = useRef<HTMLButtonElement>(null);
  const newChannelInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showCreateChannel) {
      newChannelInputRef.current?.focus();
    }
  }, [showCreateChannel]);

  const dismissCreateChannel = (): void => {
    setShowCreateChannel(false);
    setNewChannelName("");
    newChannelTriggerRef.current?.focus();
  };

  // Channel deletion state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeletingChannel, setIsDeletingChannel] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);

  // Poll Liquidsoap health until ready or timeout
  const pollEngineHealth = (channelId: string | null): void => {
    stopEngineHealthPoll();
    let attempts = 0;
    const interval = setInterval(() => {
      attempts++;
      if (attempts > 15) {
        stopEngineHealthPoll();
        setEngineStatus(null);
        toaster.warning({
          title: "Playout engine slow to restart",
          description: "The engine may still be starting up. Refresh the page in a moment.",
        });
        return;
      }
      if (channelId) {
        fetchChannelQueue(channelId)
          .then(() => {
            // Ignore a response from a poll that was replaced or torn down.
            if (engineHealthPollRef.current !== interval) return;
            stopEngineHealthPoll();
            setEngineStatus("ready");
            toaster.success({ title: "Playout engine ready" });
          })
          .catch(() => {
            // Still restarting — continue polling
          });
      }
    }, 2000);
    engineHealthPollRef.current = interval;
  };

  // Create a new playout channel (called after confirm dialog)
  const handleCreateChannel = async (): Promise<void> => {
    if (!newChannelName.trim()) return;
    setShowCreateConfirm(false);
    setIsCreatingChannel(true);
    try {
      const result = await createChannel(newChannelName.trim());
      setShowCreateChannel(false);
      setNewChannelName("");

      if (result.engineRestarting) {
        setEngineStatus("restarting");
        toaster.info({
          title: "Channel created",
          description: "Playout engine restarting with new configuration...",
        });

        if (result.engineReady) {
          setEngineStatus("ready");
          toaster.success({ title: "Playout engine ready" });
        } else {
          pollEngineHealth(result.channelId); // no-spine fallback; the spine engine-restarted event also resolves it
        }
        // Reload once the engine is actually ready (spine event or poll), not on a timer.
        setReloadWhenReady(true);
      } else {
        // No restart — just reload to pick up the new channel in the tabs.
        window.location.reload();
      }
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Failed to create channel");
    } finally {
      setIsCreatingChannel(false);
    }
  };

  // Delete (deactivate) the selected playout channel
  const handleDeleteChannel = async (): Promise<void> => {
    if (!selectedChannelId || isSelectedChannelProtected) return;
    setIsDeletingChannel(true);
    try {
      await deleteChannel(selectedChannelId);
      setShowDeleteConfirm(false);
      setEngineStatus("restarting");
      toaster.info({
        title: "Channel deleted",
        description: "Playout engine restarting with updated configuration...",
      });
      // The deleted channel can no longer answer the health probe. Use a remaining
      // channel; with none left, only the spine event can report readiness.
      const healthCheckChannelId =
        playoutChannels.find((channel) => channel.id !== selectedChannelId)?.id ?? null;
      pollEngineHealth(healthCheckChannelId); // no-spine fallback; the spine engine-restarted event also resolves it
      // Reload once the engine is ready (spine event or poll), not on a timer.
      setReloadWhenReady(true);
    } catch (e) {
      setShowDeleteConfirm(false);
      setActionError(e instanceof Error ? e.message : "Failed to delete channel");
    } finally {
      setIsDeletingChannel(false);
    }
  };

  const handleChannelTabKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ): void => {
    let targetIndex: number | null = null;
    if (event.key === "ArrowRight") targetIndex = (index + 1) % playoutChannels.length;
    if (event.key === "ArrowLeft") targetIndex = (index - 1 + playoutChannels.length) % playoutChannels.length;
    if (event.key === "Home") targetIndex = 0;
    if (event.key === "End") targetIndex = playoutChannels.length - 1;
    if (targetIndex === null) return;

    event.preventDefault();
    const targetChannel = playoutChannels[targetIndex];
    if (!targetChannel) return;
    setSelectedChannelId(targetChannel.id);
    document.getElementById(`playout-tab-${targetChannel.id}`)?.focus();
  };

  return (
    <div className={styles.page}>
      <h1 className={pageHeadingStyles.heading}>Playout</h1>

      <BroadcastStatus
        channels={liveAllChannels}
        playoutChannels={playoutChannels}
        initialFeatured={featuredLiveCreator ?? null}
      />

      {/* Channel Tabs */}
      <div>
        {playoutChannels.length > 0 ? (
          <div className={styles.channelTabs} role="tablist" aria-label="Playout channels">
            {playoutChannels.map((ch, index) => (
              <button
                key={ch.id}
                type="button"
                role="tab"
                id={`playout-tab-${ch.id}`}
                aria-selected={ch.id === selectedChannelId}
                // Single swap-in-place panel: every tab controls the one rendered
                // panel (stable id), not a per-channel panel that isn't in the DOM.
                aria-controls="playout-panel"
                tabIndex={ch.id === selectedChannelId ? 0 : -1}
                className={[
                  styles.channelTab,
                  ch.id === selectedChannelId ? styles.channelTabActive : null,
                  engineStatus === "restarting" ? styles.channelTabRestarting : null,
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => {
                  setSelectedChannelId(ch.id);
                }}
                onKeyDown={(event) => handleChannelTabKeyDown(event, index)}
              >
                {ch.name}
              </button>
            ))}
          </div>
        ) : (
          <p className={listingStyles.status}>No playout channels configured.</p>
        )}
        <div className={styles.newChannelRow}>
          <button
            ref={newChannelTriggerRef}
            type="button"
            className={styles.addButton}
            onClick={() => setShowCreateChannel(!showCreateChannel)}
          >
            + New Channel
          </button>
          {showCreateChannel && (
            <div
              className={styles.newChannelForm}
              onKeyDown={(e) => {
                if (e.key === "Escape" && !isCreatingChannel && !showCreateConfirm) {
                  e.preventDefault();
                  e.stopPropagation();
                  dismissCreateChannel();
                }
              }}
            >
              <input
                ref={newChannelInputRef}
                type="text"
                className={[formStyles.input, styles.newChannelInput].join(" ")}
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder="Channel name"
                aria-label="New channel name"
                disabled={isCreatingChannel}
              />
              <button
                type="button"
                className={formStyles.submitButton}
                onClick={() => setShowCreateConfirm(true)}
                disabled={isCreatingChannel || !newChannelName.trim()}
              >
                {isCreatingChannel ? "Creating…" : "Create"}
              </button>
              <button
                type="button"
                className={styles.cancelButton}
                onClick={dismissCreateChannel}
                disabled={isCreatingChannel}
              >
                Cancel
              </button>
            </div>
          )}
          {selectedChannelId !== null && (
            <div className={styles.deleteChannelGroup}>
              <button
                type="button"
                className={styles.deleteChannelButton}
                onClick={() => {
                  if (!isSelectedChannelProtected) setShowDeleteConfirm(true);
                }}
                disabled={isDeletingChannel || isSelectedChannelProtected}
                aria-describedby={
                  isSelectedChannelProtected ? "delete-channel-protected-reason" : undefined
                }
              >
                Delete channel
              </button>
              {isSelectedChannelProtected && (
                <span
                  id="delete-channel-protected-reason"
                  className={styles.deleteChannelReason}
                >
                  Core fallback channel cannot be deleted
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create channel confirm dialog */}
      <ConfirmDialog
        open={showCreateConfirm}
        tone="default"
        title="Create channel?"
        confirmLabel="Create channel"
        onConfirm={() => void handleCreateChannel()}
        onCancel={() => setShowCreateConfirm(false)}
      >
        Creating &ldquo;{newChannelName}&rdquo; briefly restarts the playout engine.
        Viewers may see a short interruption.
      </ConfirmDialog>

      {/* Delete channel confirm dialog */}
      {selectedChannelId !== null && !isSelectedChannelProtected && (
        <ConfirmDialog
          open={showDeleteConfirm}
          tone="danger"
          title="Delete channel?"
          confirmLabel="Delete channel"
          isPending={isDeletingChannel}
          onConfirm={() => void handleDeleteChannel()}
          onCancel={() => setShowDeleteConfirm(false)}
        >
          &ldquo;{playoutChannels.find((ch) => ch.id === selectedChannelId)?.name ?? "This channel"}&rdquo; goes
          offline and is removed from playout. The playout engine briefly restarts &mdash; viewers
          may see a short interruption.
        </ConfirmDialog>
      )}

      {/* Channel-scoped editorial body: a fresh surface per channel (keyed) so internal
          pool/queue state resets cleanly when the operator switches tabs. */}
      {selectedChannelId !== null && (
        <div
          role="tabpanel"
          id="playout-panel"
          aria-labelledby={`playout-tab-${selectedChannelId}`}
          tabIndex={0}
          className={styles.tabPanel}
        >
          {/* Channel CRUD error (create/delete) — the surface owns its own queue/pool
              action errors internally. */}
          {actionError !== null && (
            <div className={errorStyles.error} role="alert">
              {actionError}
            </div>
          )}

          <EditorialApiProvider api={ADMIN_EDITORIAL_API}>
            <EditorialSurface
              key={selectedChannelId}
              channelId={selectedChannelId}
              spineTopic="playout"
              capabilities={{ channelCrud: true, broadcastBanner: true, channelTabs: true, canCreateContent: true }}
              onPlayoutStateChange={refetchChannels}
            />
          </EditorialApiProvider>
        </div>
      )}
    </div>
  );
}
