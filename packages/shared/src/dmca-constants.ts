export const DMCA_NOTICE_STATUSES = [
  "received",
  "rejected",
  "takedown_executed",
  "counter_notice_received",
  "restored",
  "litigation_hold",
  "closed",
] as const;
export type DmcaNoticeStatus = (typeof DMCA_NOTICE_STATUSES)[number];

export const DMCA_STRIKE_STATUSES = ["active", "retracted"] as const;
export type DmcaStrikeStatus = (typeof DMCA_STRIKE_STATUSES)[number];

export const DMCA_RESTORE_BASES = [
  "no_action_filed",
  "claimant_withdrawn",
  "court_resolved",
] as const;
export type DmcaRestoreBasis = (typeof DMCA_RESTORE_BASES)[number];

export const DMCA_ACTIVE_TAKEDOWN_STATUSES = [
  "takedown_executed",
  "counter_notice_received",
  "litigation_hold",
] as const;

export const DMCA_REPEAT_INFRINGER_THRESHOLD = 3;
export const DMCA_REPEAT_INFRINGER_WINDOW_DAYS = 365;
export const DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS = 10;
export const DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS = 14;
export const DMCA_FALLBACK_AGENT_EMAIL = "admin@s-nc.org";

export const ALLOWED_DMCA_NOTICE_TRANSITIONS = {
  received: ["takedown_executed", "rejected", "closed"],
  takedown_executed: ["counter_notice_received", "restored", "closed"],
  counter_notice_received: ["restored", "litigation_hold"],
  litigation_hold: ["restored", "closed"],
  rejected: [],
  restored: [],
  closed: [],
} as const satisfies Readonly<Record<DmcaNoticeStatus, readonly DmcaNoticeStatus[]>>;

export const DMCA_PENDING_AGENT_CONFIG = {
  registrationPending: true,
  agent: null,
  fallbackEmail: DMCA_FALLBACK_AGENT_EMAIL,
  repeatInfringerThreshold: DMCA_REPEAT_INFRINGER_THRESHOLD,
  repeatInfringerWindowDays: DMCA_REPEAT_INFRINGER_WINDOW_DAYS,
  counterNoticeMinBusinessDays: DMCA_COUNTER_NOTICE_MIN_BUSINESS_DAYS,
  counterNoticeMaxBusinessDays: DMCA_COUNTER_NOTICE_MAX_BUSINESS_DAYS,
} as const;
