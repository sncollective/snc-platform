/**
 * Canonical pg-boss queue names for media, playout, notification, and maintenance jobs.
 *
 * This file is intentionally dependency-free so services and job handlers can
 * import `JOB_QUEUES` without pulling in the full worker-registration chain
 * (handlers, orchestrator init, Liquidsoap config). Keep it that way —
 * do not add imports here. A handler must not import `JOB_QUEUES` from
 * `register-workers.ts` instead: that module imports every handler, so the
 * import would close a cycle.
 */
export const JOB_QUEUES = {
  PROBE_CODEC: "media/probe-codec",
  TRANSCODE: "media/transcode",
  EXTRACT_THUMBNAIL: "media/extract-thumbnail",
  VOD_REMUX: "media/vod-remux",
  PLAYOUT_INGEST: "playout/ingest",
  NOTIFICATION_SEND: "notification/send",
  CLEANUP_INCOMPLETE_UPLOADS: "storage/cleanup-incomplete-uploads",
  PRIVACY_MAINTENANCE: "privacy/cleanup-expired-records",
  PHOTO_SEGMENT: "photo/segment",
  PHOTO_TREAT: "photo/treat",
  PHOTO_DEAD_LETTER: "photo/dead-letter",
} as const;
