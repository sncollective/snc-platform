import { z } from "zod";

import { BandsintownHttpsUrlSchema, SafeHttpUrlSchema } from "./bandsintown.js";
import { createPaginationQuery } from "./pagination.js";

// ── Public Constants ──

export const DEFAULT_EVENT_TYPES = [
  "recording-session",
  "show",
  "meeting",
  "task",
  "other",
] as const;

/** Human-readable labels for built-in calendar event types. */
export const DEFAULT_EVENT_TYPE_LABELS: Readonly<Record<(typeof DEFAULT_EVENT_TYPES)[number], string>> = {
  "recording-session": "Recording Session",
  "show": "Show",
  "meeting": "Meeting",
  "task": "Task",
  "other": "Other",
};

/** Allowed visibility values for calendar events. */
export const EVENT_VISIBILITY = ["public", "internal"] as const;
export type EventVisibility = (typeof EVENT_VISIBILITY)[number];
export const EventVisibilitySchema = z.enum(EVENT_VISIBILITY);

/** Maximum calendar event title length. */
export const MAX_EVENT_TITLE_LENGTH = 200;
/** Maximum calendar event description length. */
export const MAX_EVENT_DESCRIPTION_LENGTH = 5000;
/** Maximum calendar event location length. */
export const MAX_EVENT_LOCATION_LENGTH = 500;

// ── Public Schemas ──

export const EventTypeSchema = z.string().min(1).max(100);

export const CalendarEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime().nullable(),
  allDay: z.boolean(),
  eventType: EventTypeSchema,
  location: z.string(),
  visibility: EventVisibilitySchema,
  createdBy: z.string(),
  creatorId: z.string().nullable(),
  creatorName: z.string().nullable(),
  projectId: z.string().nullable(),
  projectName: z.string().nullable(),
  completedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const CreateCalendarEventSchema = z.object({
  title: z.string().min(1).max(MAX_EVENT_TITLE_LENGTH),
  description: z.string().max(MAX_EVENT_DESCRIPTION_LENGTH).default(""),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime().nullable().default(null),
  allDay: z.boolean().default(false),
  eventType: EventTypeSchema,
  location: z.string().max(MAX_EVENT_LOCATION_LENGTH).default(""),
  visibility: EventVisibilitySchema.default("internal"),
  projectId: z.string().nullable().default(null),
});

export const UpdateCalendarEventSchema = z.object({
  title: z.string().min(1).max(MAX_EVENT_TITLE_LENGTH).optional(),
  description: z.string().max(MAX_EVENT_DESCRIPTION_LENGTH).optional(),
  startAt: z.iso.datetime().optional(),
  endAt: z.iso.datetime().nullable().optional(),
  allDay: z.boolean().optional(),
  eventType: EventTypeSchema.optional(),
  location: z.string().max(MAX_EVENT_LOCATION_LENGTH).optional(),
  visibility: EventVisibilitySchema.optional(),
  projectId: z.string().nullable().optional(),
});

export const CalendarEventsQuerySchema = createPaginationQuery({ max: 100, default: 50 }).extend({
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  eventType: z.string().optional(),
  projectId: z.string().optional(),
  creatorId: z.string().optional(),
});

export const CalendarEventResponseSchema = z.object({
  event: CalendarEventSchema,
});

export const CalendarEventsResponseSchema = z.object({
  items: z.array(CalendarEventSchema),
  nextCursor: z.string().nullable(),
});

export const FeedTokenResponseSchema = z.object({
  token: z.string(),
  url: z.string(),
});

/** Public-safe upcoming event shape — excludes internal fields like createdBy, projectId, deletedAt. */
export const UpcomingEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime().nullable(),
  allDay: z.boolean(),
  eventType: z.string(),
  location: z.string(),
  creatorId: z.string().nullable(),
  creatorName: z.string().nullable(),
  reminded: z.boolean(),
  /**
   * Where the row came from. Absent means a platform `calendar_events` row, so fixtures
   * and clients that predate the merge keep parsing unchanged.
   */
  source: z.enum(["calendar", "bandsintown"]).optional(),
  /**
   * Venue-local `YYYY-MM-DDTHH:MM:SS`, set for Bandsintown rows. When `source` is
   * `"bandsintown"`, `startAt` is only this local time read as if it were UTC: a
   * chronological sort key that can sit up to ±14h from the true instant. Display code MUST
   * format the date from `localDatetime` (via `extractLocalDateParts`), never from `startAt`.
   */
  localDatetime: z.string().nullable().optional(),
  /** Safe `http:`/`https:` ticket offer, for Bandsintown rows. */
  ticketUrl: SafeHttpUrlSchema.nullable().optional(),
  /** `https:` Bandsintown event page, for Bandsintown rows. */
  externalUrl: BandsintownHttpsUrlSchema.nullable().optional(),
});

/** Response shape for the public upcoming events endpoint. */
export const UpcomingEventsResponseSchema = z.object({
  items: z.array(UpcomingEventSchema),
});

// ── Public Types ──

export type CalendarEvent = z.infer<typeof CalendarEventSchema>;
export type CreateCalendarEvent = z.infer<typeof CreateCalendarEventSchema>;
export type UpdateCalendarEvent = z.infer<typeof UpdateCalendarEventSchema>;
export type CalendarEventsQuery = z.infer<typeof CalendarEventsQuerySchema>;
export type CalendarEventResponse = z.infer<typeof CalendarEventResponseSchema>;
export type CalendarEventsResponse = z.infer<typeof CalendarEventsResponseSchema>;
export type FeedTokenResponse = z.infer<typeof FeedTokenResponseSchema>;
export type UpcomingEvent = z.infer<typeof UpcomingEventSchema>;
export type UpcomingEventsResponse = z.infer<typeof UpcomingEventsResponseSchema>;
