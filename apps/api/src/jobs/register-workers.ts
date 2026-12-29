import { PgBoss } from "pg-boss";
import type { Job, JobWithMetadata } from "pg-boss";

import { config } from "../config.js";
import { rootLogger } from "../logging/logger.js";
import { handleProbeCodec, PROBE_CODEC_RETRY_LIMIT } from "./handlers/probe-codec.js";
import { handleTranscode } from "./handlers/transcode.js";
import { handleExtractThumbnail } from "./handlers/extract-thumbnail.js";
import { handlePlayoutIngest, PLAYOUT_INGEST_RETRY_LIMIT } from "./handlers/playout-ingest.js";
import { handleNotificationSend } from "./handlers/notification-send.js";
import { handleEventReminderDispatch } from "./handlers/event-reminder.js";
import { handlePlayoutQueueCleanup } from "./handlers/playout-queue-cleanup.js";
import { handleCleanupIncompleteUploads } from "./handlers/cleanup-incomplete-uploads.js";
import { handlePrivacyMaintenance } from "./handlers/privacy-maintenance.js";
import { handleBandsintownRefresh } from "./handlers/bandsintown-sync.js";
import type { ProbeJobData } from "./handlers/probe-codec.js";
import type { TranscodeJobData } from "./handlers/transcode.js";
import type { ThumbnailJobData } from "./handlers/extract-thumbnail.js";
import type { PlayoutIngestJobData } from "./handlers/playout-ingest.js";
import type { NotificationSendJobData } from "./handlers/notification-send.js";
import type { CleanupIncompleteUploadsJobData } from "./handlers/cleanup-incomplete-uploads.js";
import { orchestrator } from "../routes/playout-channels.init.js";
import { writeConfigOnly, waitForHealth } from "../services/liquidsoap-config.js";
import { ensureBroadcastEditorialConfig } from "../services/editorial-config.js";
import { JOB_QUEUES } from "./queue-names.js";
import {
  handlePhotoDeadLetter,
  handlePhotoSegment,
  handlePhotoTreat,
} from "./handlers/photo-treatment.js";
import { photoQueueOptions } from "../services/photo-treatment.js";
import { probePhotoWorker } from "../services/photo-treatment-bridge.js";

// ── Public API ──

/**
 * Create queues and register background workers and scheduled maintenance with pg-boss.
 * Called after boss.start() during server initialization.
 */
export const registerWorkers = async (boss: PgBoss): Promise<void> => {
  const concurrency = config.MEDIA_FFMPEG_CONCURRENCY;

  // The dead-letter queue must exist before either photo queue references it.
  await boss.createQueue(JOB_QUEUES.PHOTO_DEAD_LETTER, {
    retryLimit: 0,
    expireInSeconds: 60,
    deleteAfterSeconds: 60 * 60 * 24 * 30,
  });
  const photoOptions = photoQueueOptions();
  for (const queue of [JOB_QUEUES.PHOTO_SEGMENT, JOB_QUEUES.PHOTO_TREAT] as const) {
    await boss.createQueue(queue, {
      ...photoOptions,
      deleteAfterSeconds: 60 * 60 * 24 * 7,
    });
    // createQueue is ON CONFLICT DO NOTHING; updateQueue makes env timing
    // changes effective on existing deployments as well.
    await boss.updateQueue(queue, {
      ...photoOptions,
      deleteAfterSeconds: 60 * 60 * 24 * 7,
    });
  }
  await boss.work(JOB_QUEUES.PHOTO_SEGMENT, { localConcurrency: 1 }, (jobs) =>
    handlePhotoSegment(jobs as [Parameters<typeof handlePhotoSegment>[0][0]], boss));
  await boss.work(JOB_QUEUES.PHOTO_TREAT, { localConcurrency: 1 }, (jobs) =>
    handlePhotoTreat(jobs as [Parameters<typeof handlePhotoTreat>[0][0]], boss));
  await boss.work(JOB_QUEUES.PHOTO_DEAD_LETTER, { localConcurrency: 1 }, (jobs) =>
    handlePhotoDeadLetter(jobs as [Parameters<typeof handlePhotoDeadLetter>[0][0]]));
  if (config.PHOTO_WORKER_URL) {
    try {
      await probePhotoWorker(config);
    } catch (error) {
      rootLogger.warn(
        { error: error instanceof Error ? error.message : String(error) },
        "Photo worker is configured but its initial health probe failed",
      );
    }
  }

  // Create queues with per-queue options
  await boss.createQueue(JOB_QUEUES.PROBE_CODEC, {
    retryLimit: PROBE_CODEC_RETRY_LIMIT,
    expireInSeconds: 300,
    deleteAfterSeconds: 60 * 60 * 24 * 7,
  });

  await boss.createQueue(JOB_QUEUES.TRANSCODE, {
    retryLimit: 1,
    expireInSeconds: 7200,
    heartbeatSeconds: 60,
    deleteAfterSeconds: 60 * 60 * 24 * 7,
  });

  await boss.createQueue(JOB_QUEUES.EXTRACT_THUMBNAIL, {
    retryLimit: 2,
    expireInSeconds: 300,
    deleteAfterSeconds: 60 * 60 * 24 * 7,
  });

  // Register workers
  await boss.work<ProbeJobData>(
    JOB_QUEUES.PROBE_CODEC,
    { localConcurrency: concurrency, includeMetadata: true },
    (jobs) => handleProbeCodec(jobs as [JobWithMetadata<ProbeJobData>], boss),
  );

  await boss.work<TranscodeJobData>(
    JOB_QUEUES.TRANSCODE,
    { localConcurrency: concurrency },
    (jobs) => handleTranscode(jobs as [Job<TranscodeJobData>]),
  );

  await boss.work<ThumbnailJobData>(
    JOB_QUEUES.EXTRACT_THUMBNAIL,
    { localConcurrency: concurrency },
    (jobs) => handleExtractThumbnail(jobs as [Job<ThumbnailJobData>]),
  );

  await boss.createQueue(JOB_QUEUES.PLAYOUT_INGEST, {
    retryLimit: PLAYOUT_INGEST_RETRY_LIMIT,
    expireInSeconds: 21600, // 6 hours — downloads source + transcodes all renditions sequentially
    heartbeatSeconds: 120,
    deleteAfterSeconds: 60 * 60 * 24 * 7,
  });

  await boss.work<PlayoutIngestJobData>(
    JOB_QUEUES.PLAYOUT_INGEST,
    { localConcurrency: 1, includeMetadata: true },
    (jobs) => handlePlayoutIngest(jobs as [JobWithMetadata<PlayoutIngestJobData>]),
  );

  await boss.createQueue(JOB_QUEUES.NOTIFICATION_SEND, {
    retryLimit: 3,
    retryDelay: 60, // 1 min between retries
    expireInSeconds: 120,
    deleteAfterSeconds: 60 * 60 * 24 * 30, // Keep 30 days for audit
  });

  await boss.work<NotificationSendJobData>(
    JOB_QUEUES.NOTIFICATION_SEND,
    { localConcurrency: 3 },
    (jobs) => handleNotificationSend(jobs as [Job<NotificationSendJobData>]),
  );

  await boss.createQueue(JOB_QUEUES.CLEANUP_INCOMPLETE_UPLOADS, {
    retryLimit: 2,
    expireInSeconds: 300,
    deleteAfterSeconds: 60 * 60 * 24 * 7,
  });

  await boss.work<CleanupIncompleteUploadsJobData>(
    JOB_QUEUES.CLEANUP_INCOMPLETE_UPLOADS,
    { localConcurrency: 1 },
    (jobs) => handleCleanupIncompleteUploads(jobs as [Job<CleanupIncompleteUploadsJobData>]),
  );

  await boss.schedule(
    JOB_QUEUES.CLEANUP_INCOMPLETE_UPLOADS,
    "0 3 * * *",
    { olderThanSecs: 86400 },
  );

  await boss.createQueue(JOB_QUEUES.PRIVACY_MAINTENANCE, {
    retryLimit: 2,
    expireInSeconds: 300,
    deleteAfterSeconds: 60 * 60 * 24 * 7,
  });
  await boss.work(JOB_QUEUES.PRIVACY_MAINTENANCE, { localConcurrency: 1 }, (jobs) =>
    handlePrivacyMaintenance(jobs as [Job]));
  await boss.schedule(JOB_QUEUES.PRIVACY_MAINTENANCE, "0 4 * * *", {});

  rootLogger.info(
    { concurrency, queues: Object.values(JOB_QUEUES) },
    "Media processing workers registered",
  );

  // Event reminder cron — dispatch notifications every 5 minutes
  const REMINDER_INTERVAL_MS = 5 * 60 * 1000;
  setInterval(() => {
    handleEventReminderDispatch().catch((err) =>
      rootLogger.error(
        { error: err instanceof Error ? err.message : String(err) },
        "Event reminder dispatch failed",
      ),
    );
  }, REMINDER_INTERVAL_MS);
  rootLogger.info("Event reminder cron registered (every 5 minutes)");

  // Playout queue cleanup cron — trim `played` rows to per-channel cap every hour
  const PLAYOUT_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
  setInterval(() => {
    handlePlayoutQueueCleanup().catch((err) =>
      rootLogger.error(
        { error: err instanceof Error ? err.message : String(err) },
        "Playout queue cleanup failed",
      ),
    );
  }, PLAYOUT_CLEANUP_INTERVAL_MS);
  rootLogger.info("Playout queue cleanup cron registered (every hour)");

  // Bandsintown show refresh — resync connected creators whose last attempt is an hour old.
  // The handler is non-reentrant, so a slow run cannot overlap itself on the next tick.
  const BANDSINTOWN_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
  setInterval(() => {
    handleBandsintownRefresh().catch((err) =>
      rootLogger.error(
        { error: err instanceof Error ? err.message : String(err) },
        "Bandsintown show refresh failed",
      ),
    );
  }, BANDSINTOWN_REFRESH_INTERVAL_MS);
  rootLogger.info("Bandsintown show refresh cron registered (every 15 minutes)");

  // Ensure S/NC TV's editorial config exists BEFORE generating the .liq. The config is
  // otherwise only seeded by the manual seed-channels script; without this boot-time ensure,
  // an existing deployment whose broadcast channel predates the editorial model would
  // regenerate config-less (queue-only) on restart, silently dropping the live takeover +
  // Classics carry. Idempotent + degraded-safe (never blocks boot).
  const broadcastConfig = await ensureBroadcastEditorialConfig();
  if (!broadcastConfig.ok) {
    rootLogger.error(
      { error: broadcastConfig.error.message },
      "Failed to ensure S/NC TV editorial config — S/NC TV may render queue-only this boot",
    );
  }

  // Write Liquidsoap config from DB state before orchestrator starts
  // No restart signal — Liquidsoap reads the file on its own startup
  await writeConfigOnly();

  // Wait for Liquidsoap to be healthy before pushing tracks
  const healthy = await waitForHealth(15, 2000);
  if (!healthy) {
    rootLogger.warn("Liquidsoap not healthy after 30s — orchestrator will initialize without prefetch");
  }

  await orchestrator.initialize();
  rootLogger.info("Playout orchestrator initialized");
};
