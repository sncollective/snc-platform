import { z } from "zod";

import { createPaginationQuery } from "./pagination.js";
import { SOURCE_TYPES, SourceTypeSchema } from "./uploads.js";

// ── Public Constants ──

export const CONTENT_TYPES = ["video", "audio", "written"] as const;
export const VISIBILITY = ["public", "subscribers"] as const;
export const CONTENT_STATUSES = ["draft", "published"] as const;
/** Media-processing lifecycle: uploaded → processing → ready (or failed). */
export const PROCESSING_STATUSES = ["uploaded", "processing", "ready", "failed"] as const;

/** Maximum content title length. */
export const MAX_TITLE_LENGTH = 200;
/** Maximum content description length. */
export const MAX_DESCRIPTION_LENGTH = 2000;
/**
 * Maximum written-content body length, in UTF-16 code units — the unit a JS
 * string and a textarea's `maxLength` both count.
 *
 * Sized for long-form writing (roughly 7,500 words) against a column that has
 * no limit of its own. A body is stored whole on write and embedded in every
 * feed item on read, so this one bound is also the bound on a feed response.
 *
 * Rejected: leaving writes unbounded and capping feed payload size elsewhere —
 * the unbounded write is what has to be refused.
 */
export const MAX_BODY_LENGTH = 50_000;

/** Short BCP-47 language tags accepted for a video's caption track. */
export const CAPTIONS_LANGUAGE_REGEX = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;

// ── Public Schemas ──

export const CaptionsLanguageSchema = z
  .string()
  .max(16)
  .regex(CAPTIONS_LANGUAGE_REGEX);

export const ContentTypeSchema = z.enum(CONTENT_TYPES);
export const VisibilitySchema = z.enum(VISIBILITY);
export const ContentStatusSchema = z.enum(CONTENT_STATUSES);
export const ProcessingStatusSchema = z.enum(PROCESSING_STATUSES);
export const CreateContentSchema = z.object({
  creatorId: z.string(),
  title: z.string().min(1).max(MAX_TITLE_LENGTH),
  type: ContentTypeSchema,
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  visibility: VisibilitySchema.default("public"),
  body: z.string().max(MAX_BODY_LENGTH).optional(),
  sourceType: SourceTypeSchema.default("upload"),
});

export const UpdateContentSchema = z.object({
  title: z.string().min(1).max(MAX_TITLE_LENGTH).optional(),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  visibility: VisibilitySchema.optional(),
  body: z.string().max(MAX_BODY_LENGTH).optional(),
  clearThumbnail: z.boolean().optional(),
  clearMedia: z.boolean().optional(),
  clearCaptions: z.boolean().optional(),
  captionsLanguage: CaptionsLanguageSchema.nullable().optional(),
});

// ── Responsive Image Schemas ──

export const ResponsiveImageSchema = z.object({
  /** Primary image URL (fallback src). */
  src: z.string(),
  /** Width-descriptor srcSet string (e.g. "url 320w, url 640w"). */
  srcSet: z.string().nullable(),
  /** Suggested sizes attribute (e.g. "(max-width: 768px) 100vw, 33vw"). */
  sizes: z.string().nullable(),
});

export type ResponsiveImage = z.infer<typeof ResponsiveImageSchema>;

export const DprImageSchema = z.object({
  /** Primary image URL (1x fallback). */
  src: z.string(),
  /** DPR-descriptor srcSet string (e.g. "url 1x, url 2x, url 3x"). */
  srcSet: z.string().nullable(),
});

export type DprImage = z.infer<typeof DprImageSchema>;

export const ContentResponseSchema = z.object({
  id: z.string(),
  creatorId: z.string(),
  slug: z.string().nullable(),
  type: ContentTypeSchema,
  title: z.string(),
  body: z.string().nullable(),
  description: z.string().nullable(),
  visibility: VisibilitySchema,
  sourceType: z.enum(SOURCE_TYPES),
  thumbnailUrl: z.string().nullable(),
  thumbnail: ResponsiveImageSchema.nullable(),
  mediaUrl: z.string().nullable(),
  captionsUrl: z.string().nullable(),
  captionsLanguage: z.string().nullable(),
  publishedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  processingStatus: ProcessingStatusSchema.nullable(),
  videoCodec: z.string().nullable(),
  audioCodec: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  duration: z.number().nullable(),
  bitrate: z.number().int().nullable(),
});

// ── Public Types ──

export type ContentType = z.infer<typeof ContentTypeSchema>;
export type Visibility = z.infer<typeof VisibilitySchema>;
export type ContentStatus = z.infer<typeof ContentStatusSchema>;
export type ProcessingStatus = z.infer<typeof ProcessingStatusSchema>;
export type CreateContent = z.infer<typeof CreateContentSchema>;
export type UpdateContent = z.infer<typeof UpdateContentSchema>;
export type ContentResponse = z.infer<typeof ContentResponseSchema>;

/**
 * Check for WebVTT's exact magic header, optionally after a UTF-8 BOM. The
 * magic must be followed by EOF or ASCII whitespace, which rejects HTML,
 * scripts, arbitrary text, and lookalike prefixes before a track is served.
 */
export const isValidWebVtt = (bytes: Uint8Array | string): boolean => {
  const data = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  const offset = data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf ? 3 : 0;
  const magic = new TextEncoder().encode("WEBVTT");
  if (data.length < offset + magic.length) return false;
  if (!magic.every((byte, index) => data[offset + index] === byte)) return false;
  const next = data[offset + magic.length];
  return next === undefined || next === 0x20 || next === 0x09 || next === 0x0d || next === 0x0a;
};

/**
 * Derive a content item's display status from its publication timestamp:
 * `published` when it has one, `draft` otherwise. Takes only the field it
 * reads, so the signature cannot suggest that type or media matter.
 */
export const getContentStatus = (item: {
  readonly publishedAt: string | null;
}): ContentStatus => {
  if (item.publishedAt) return "published";
  return "draft";
};

/** Query parameters for listing a creator's draft content. */
export const DraftQuerySchema = createPaginationQuery({ max: 50, default: 12 }).extend({
  creatorId: z.string().min(1),
  type: ContentTypeSchema.optional(),
});
export type DraftQuery = z.infer<typeof DraftQuerySchema>;

// ── Feed Schemas ──

export const FeedQuerySchema = createPaginationQuery({ max: 50, default: 12 }).extend({
  type: ContentTypeSchema.optional(),
  creatorId: z.string().optional(),
});

export const FeedItemSchema = ContentResponseSchema.extend({
  creatorName: z.string(),
  creatorHandle: z.string().nullable(),
});

export const FeedResponseSchema = z.object({
  items: z.array(FeedItemSchema),
  nextCursor: z.string().nullable(),
});

// ── Feed Types ──

export type FeedQuery = z.infer<typeof FeedQuerySchema>;
export type FeedItem = z.infer<typeof FeedItemSchema>;
export type FeedResponse = z.infer<typeof FeedResponseSchema>;
