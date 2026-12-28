// ── Public Constants ──

export const SOURCE_TYPES = ["upload", "stream-recording"] as const;

export const UPLOAD_PURPOSES = [
  "content-media",
  "content-thumbnail",
  "content-captions",
  "creator-avatar",
  "creator-banner",
  "playout-media",
] as const;

/** File size above which uploads switch to multipart (bytes). */
export const MULTIPART_THRESHOLD = 50 * 1024 * 1024;
/** Size of each part in a multipart upload (bytes). */
export const MULTIPART_CHUNK_SIZE = 50 * 1024 * 1024;

// ── Public Types ──

export type SourceType = (typeof SOURCE_TYPES)[number];
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];
