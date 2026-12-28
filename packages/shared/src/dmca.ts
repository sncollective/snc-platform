import { z } from "zod";

import {
  ALLOWED_DMCA_NOTICE_TRANSITIONS,
  DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS,
  DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS,
  DMCA_FALLBACK_AGENT_EMAIL,
  DMCA_NOTICE_STATUSES,
  DMCA_REPEAT_INFRINGER_THRESHOLD,
  DMCA_REPEAT_INFRINGER_WINDOW_DAYS,
  DMCA_RESTORE_BASES,
  DMCA_STRIKE_STATUSES,
} from "./dmca-constants.js";
import type { DmcaNoticeStatus } from "./dmca-constants.js";
import { createPaginationQuery } from "./pagination.js";

export * from "./dmca-constants.js";

const EASTERN_TIME_ZONE = "America/New_York";
const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

interface ZonedParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

const easternFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: EASTERN_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const zonedParts = (date: Date): ZonedParts => {
  const values: Record<string, number> = {};
  for (const part of easternFormatter.formatToParts(date)) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  return {
    year: values.year!,
    month: values.month!,
    day: values.day!,
    hour: values.hour!,
    minute: values.minute!,
    second: values.second!,
  };
};

const dateKey = (year: number, month: number, day: number): string =>
  `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const civilDate = (key: string): Date => {
  const match = DATE_KEY.exec(key);
  if (!match) throw new RangeError(`Invalid ISO calendar date: ${key}`);
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
};

const addCivilDays = (key: string, amount: number): string => {
  const date = civilDate(key);
  date.setUTCDate(date.getUTCDate() + amount);
  return dateKey(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
};

const weekday = (key: string): number => civilDate(key).getUTCDay();

const nthWeekdayOfMonth = (year: number, month: number, dayOfWeek: number, occurrence: number): string => {
  const first = dateKey(year, month, 1);
  const offset = (dayOfWeek - weekday(first) + 7) % 7;
  return addCivilDays(first, offset + (occurrence - 1) * 7);
};

const lastWeekdayOfMonth = (year: number, month: number, dayOfWeek: number): string => {
  const last = addCivilDays(dateKey(year, month + 1, 1), -1);
  return addCivilDays(last, -((weekday(last) - dayOfWeek + 7) % 7));
};

const withWeekendObservance = (key: string): readonly string[] => {
  const day = weekday(key);
  if (day === 6) return [key, addCivilDays(key, -1)];
  if (day === 0) return [key, addCivilDays(key, 1)];
  return [key];
};

const federalHolidayCache = new Map<number, ReadonlySet<string>>();

const federalHolidaysForYear = (year: number): ReadonlySet<string> => {
  const cached = federalHolidayCache.get(year);
  if (cached) return cached;

  const dates = new Set<string>();
  const addObserved = (key: string): void => {
    for (const observed of withWeekendObservance(key)) dates.add(observed);
  };

  addObserved(dateKey(year, 1, 1));
  dates.add(nthWeekdayOfMonth(year, 1, 1, 3));
  dates.add(nthWeekdayOfMonth(year, 2, 1, 3));
  dates.add(lastWeekdayOfMonth(year, 5, 1));
  addObserved(dateKey(year, 6, 19));
  addObserved(dateKey(year, 7, 4));
  dates.add(nthWeekdayOfMonth(year, 9, 1, 1));
  dates.add(nthWeekdayOfMonth(year, 10, 1, 2));
  addObserved(dateKey(year, 11, 11));
  dates.add(nthWeekdayOfMonth(year, 11, 4, 4));
  addObserved(dateKey(year, 12, 25));

  if ((year - 1) % 4 === 0) {
    const inauguration = dateKey(year, 1, 20);
    dates.add(weekday(inauguration) === 0 ? addCivilDays(inauguration, 1) : inauguration);
  }

  federalHolidayCache.set(year, dates);
  return dates;
};

const isHolidayKey = (key: string): boolean => {
  // Surrounding years cover Dec 31 observing the next New Year's Day.
  const keyYear = Number(key.slice(0, 4));
  return federalHolidaysForYear(keyYear).has(key)
    || federalHolidaysForYear(keyYear - 1).has(key)
    || federalHolidaysForYear(keyYear + 1).has(key);
};

const zonedWallTimeToUtc = (
  key: string,
  time: Pick<ZonedParts, "hour" | "minute" | "second">,
  milliseconds: number,
): Date => {
  const desired = Date.UTC(
    Number(key.slice(0, 4)),
    Number(key.slice(5, 7)) - 1,
    Number(key.slice(8, 10)),
    time.hour,
    time.minute,
    time.second,
    milliseconds,
  );
  let guess = desired;
  for (let iteration = 0; iteration < 4; iteration += 1) {
    const actual = zonedParts(new Date(guess));
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      milliseconds,
    );
    const correction = desired - actualAsUtc;
    if (correction === 0) return new Date(guess);
    guess += correction;
  }
  // A nonexistent DST wall time has no exact instant. Four settled iterations otherwise cover
  // every offset transition; this final value deterministically resolves the gap.
  return new Date(guess);
};

/** Return whether an instant falls on a U.S. federal holiday in America/New_York. */
export const isUsFederalHolidayDate = (date: Date): boolean => {
  const parts = zonedParts(date);
  return isHolidayKey(dateKey(parts.year, parts.month, parts.day));
};

/**
 * Add N federal business days while preserving the receipt's Eastern wall-clock time.
 * The receipt date is day zero; weekends, nationwide §6103(a) holidays and Inauguration Day
 * are skipped. The returned instant is converted deterministically through Intl time-zone data.
 */
export const addUsFederalBusinessDays = (from: Date, businessDays: number): Date => {
  if (!Number.isInteger(businessDays) || businessDays < 0) {
    throw new RangeError("businessDays must be a non-negative integer");
  }
  const start = zonedParts(from);
  let current = dateKey(start.year, start.month, start.day);
  let remaining = businessDays;
  while (remaining > 0) {
    current = addCivilDays(current, 1);
    const day = weekday(current);
    if (day !== 0 && day !== 6 && !isHolidayKey(current)) remaining -= 1;
  }
  return zonedWallTimeToUtc(current, start, from.getUTCMilliseconds());
};

/** Return whether the notice lifecycle permits a requested status transition. */
export const isAllowedDmcaNoticeTransition = (
  current: DmcaNoticeStatus,
  next: DmcaNoticeStatus,
): boolean =>
  (ALLOWED_DMCA_NOTICE_TRANSITIONS[current] as readonly DmcaNoticeStatus[]).includes(next);

export const DmcaNoticeStatusSchema = z.enum(DMCA_NOTICE_STATUSES);
export const DmcaStrikeStatusSchema = z.enum(DMCA_STRIKE_STATUSES);
export const DmcaRestoreBasisSchema = z.enum(DMCA_RESTORE_BASES);

export const DmcaAgentConfigResponseSchema = z.object({
  registrationPending: z.boolean(),
  agent: z.object({
    name: z.string(),
    email: z.string().email(),
    address: z.string(),
    phone: z.string().nullable(),
  }).nullable(),
  fallbackEmail: z.literal(DMCA_FALLBACK_AGENT_EMAIL),
  repeatInfringerThreshold: z.literal(DMCA_REPEAT_INFRINGER_THRESHOLD),
  repeatInfringerWindowDays: z.literal(DMCA_REPEAT_INFRINGER_WINDOW_DAYS),
  counterNoticeMinBusinessDays: z.literal(DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS),
  counterNoticeMaxBusinessDays: z.literal(DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS),
});
export type DmcaAgentConfigResponse = z.infer<typeof DmcaAgentConfigResponseSchema>;

export const DmcaNoticeSchema = z.object({
  id: z.string().uuid(),
  status: DmcaNoticeStatusSchema,
  contentId: z.string().nullable(),
  targetCreatorId: z.string().nullable(),
  targetUserId: z.string().nullable(),
  targetSubjectHash: z.string().nullable(),
  targetSubjectHashVersion: z.number().int().nullable(),
  reportedUrl: z.string(),
  workDescription: z.string(),
  claimantName: z.string(),
  claimantEmail: z.string().email(),
  claimantReference: z.string().nullable(),
  receivedAt: z.iso.datetime(),
  previousPublishedAt: z.iso.datetime().nullable(),
  alreadyRemovedByCreator: z.boolean(),
  takedownExecutedAt: z.iso.datetime().nullable(),
  subjectNotifiedAt: z.iso.datetime().nullable(),
  counterNoticeReceivedAt: z.iso.datetime().nullable(),
  counterNoticeReference: z.string().nullable(),
  claimantForwardedAt: z.iso.datetime().nullable(),
  putBackEarliestAt: z.iso.datetime().nullable(),
  putBackLatestAt: z.iso.datetime().nullable(),
  litigationHoldAt: z.iso.datetime().nullable(),
  litigationReference: z.string().nullable(),
  restoredAt: z.iso.datetime().nullable(),
  restoreBasis: DmcaRestoreBasisSchema.nullable(),
  resolutionNotes: z.string().nullable(),
  handledByUserId: z.string().nullable(),
  overduePutBack: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type DmcaNotice = z.infer<typeof DmcaNoticeSchema>;

export const DmcaStrikeSchema = z.object({
  id: z.string().uuid(),
  noticeId: z.string().uuid(),
  creatorId: z.string().nullable(),
  userId: z.string().nullable(),
  subjectHash: z.string().nullable(),
  subjectHashVersion: z.number().int().nullable(),
  status: DmcaStrikeStatusSchema,
  issuedAt: z.iso.datetime(),
  issuedByUserId: z.string().nullable(),
  retractedAt: z.iso.datetime().nullable(),
  retractedByUserId: z.string().nullable(),
  retractionReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type DmcaStrike = z.infer<typeof DmcaStrikeSchema>;

const inputDate = z.iso.datetime({ offset: true }).transform((value) => new Date(value));
const optionalNotes = z.string().trim().min(1).max(5_000).optional();

export const CreateDmcaNoticeSchema = z.object({
  contentId: z.string().min(1).optional(),
  targetCreatorId: z.string().min(1).optional(),
  targetUserId: z.string().min(1).optional(),
  reportedUrl: z.string().trim().url().max(2_048),
  workDescription: z.string().trim().min(1).max(10_000),
  claimantName: z.string().trim().min(1).max(300),
  claimantEmail: z.string().trim().email().max(254),
  claimantReference: z.string().trim().min(1).max(500).optional(),
  receivedAt: inputDate.optional(),
});
export type CreateDmcaNotice = z.infer<typeof CreateDmcaNoticeSchema>;

export const DmcaNoticeResponseSchema = z.object({ notice: DmcaNoticeSchema });
export type DmcaNoticeResponse = z.infer<typeof DmcaNoticeResponseSchema>;

export const ListDmcaNoticesQuerySchema = createPaginationQuery({ max: 100, default: 20 }).extend({
  status: DmcaNoticeStatusSchema.optional(),
  contentId: z.string().min(1).optional(),
  creatorId: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
  overduePutBack: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
  sort: z.enum(["created_desc", "put_back_due"]).default("created_desc"),
});
export type ListDmcaNoticesQuery = z.infer<typeof ListDmcaNoticesQuerySchema>;

export const ListDmcaNoticesResponseSchema = z.object({
  items: z.array(DmcaNoticeSchema),
  nextCursor: z.string().nullable(),
});
export type ListDmcaNoticesResponse = z.infer<typeof ListDmcaNoticesResponseSchema>;

export const ExecuteDmcaTakedownSchema = z.object({
  subjectNotifiedAt: inputDate.optional(),
  resolutionNotes: optionalNotes,
  issueStrike: z.boolean().default(true),
});
export type ExecuteDmcaTakedown = z.infer<typeof ExecuteDmcaTakedownSchema>;

export const DmcaTakedownResponseSchema = z.object({
  notice: DmcaNoticeSchema,
  strike: DmcaStrikeSchema.nullable(),
  activeStrikeCount: z.number().int().nonnegative(),
  repeatInfringerThresholdReached: z.boolean(),
  userRepeatInfringerThresholdReached: z.boolean(),
  creatorDeactivated: z.boolean(),
  alreadyRemovedByCreator: z.boolean(),
  sharedAssetContentIds: z.array(z.string()),
});
export type DmcaTakedownResponse = z.infer<typeof DmcaTakedownResponseSchema>;

export const RecordDmcaCounterNoticeSchema = z.object({
  receivedAt: inputDate.optional(),
  counterNoticeReference: z.string().trim().min(1).max(500).optional(),
  claimantForwardedAt: inputDate.optional(),
});
export type RecordDmcaCounterNotice = z.infer<typeof RecordDmcaCounterNoticeSchema>;

export const RecordDmcaLitigationHoldSchema = z.object({
  litigationReference: z.string().trim().min(1).max(500),
  resolutionNotes: optionalNotes,
});
export type RecordDmcaLitigationHold = z.infer<typeof RecordDmcaLitigationHoldSchema>;

export const RestoreDmcaNoticeSchema = z.object({
  restoreBasis: DmcaRestoreBasisSchema,
  resolutionNotes: optionalNotes,
});
export type RestoreDmcaNotice = z.infer<typeof RestoreDmcaNoticeSchema>;

export const DmcaRestoreResponseSchema = z.object({
  notice: DmcaNoticeSchema,
  strikeRetracted: z.boolean(),
  contentRestored: z.boolean(),
  contentRestoreReason: z.enum([
    "no_content_linked",
    "already_removed_by_creator",
    "overlapping_hold",
  ]).nullable(),
  claimantForwardUnrecorded: z.boolean(),
});
export type DmcaRestoreResponse = z.infer<typeof DmcaRestoreResponseSchema>;

export const ResolveDmcaNoticeSchema = z.object({ resolutionNotes: optionalNotes });
export type ResolveDmcaNotice = z.infer<typeof ResolveDmcaNoticeSchema>;

export const RejectDmcaNoticeSchema = z.object({
  resolutionNotes: z.string().trim().min(1).max(5_000),
});
export type RejectDmcaNotice = z.infer<typeof RejectDmcaNoticeSchema>;

export const RecordDmcaNotificationsSchema = z.object({
  subjectNotifiedAt: inputDate.optional(),
  claimantForwardedAt: inputDate.optional(),
}).refine((value) => value.subjectNotifiedAt !== undefined || value.claimantForwardedAt !== undefined, {
  message: "At least one notification timestamp is required",
});
export type RecordDmcaNotifications = z.infer<typeof RecordDmcaNotificationsSchema>;

export const ListDmcaStrikesQuerySchema = createPaginationQuery({ max: 100, default: 20 }).extend({
  creatorId: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
  status: DmcaStrikeStatusSchema.optional(),
});
export type ListDmcaStrikesQuery = z.infer<typeof ListDmcaStrikesQuerySchema>;

export const ListDmcaStrikesResponseSchema = z.object({
  items: z.array(DmcaStrikeSchema),
  nextCursor: z.string().nullable(),
  activeRollingCount: z.number().int().nonnegative().nullable(),
});
export type ListDmcaStrikesResponse = z.infer<typeof ListDmcaStrikesResponseSchema>;

export const DmcaStrikeResponseSchema = z.object({ strike: DmcaStrikeSchema });
export type DmcaStrikeResponse = z.infer<typeof DmcaStrikeResponseSchema>;

export const RetractDmcaStrikeSchema = z.object({
  reason: z.string().trim().min(1).max(5_000),
});
export type RetractDmcaStrike = z.infer<typeof RetractDmcaStrikeSchema>;
