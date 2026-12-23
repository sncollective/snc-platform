export const STUDIO_SERVICES = [
  "recording",
  "podcast",
  "live-field",
] as const;

/** A bookable studio service category used by the studio marketing placeholder. */
export type StudioService = (typeof STUDIO_SERVICES)[number];

/** Human-readable labels for the studio marketing placeholder's service types. */
export const STUDIO_SERVICE_LABELS: Readonly<Record<StudioService, string>> = {
  recording: "Recording, Mixing & Mastering",
  podcast: "Audio & Podcast Production",
  "live-field": "Live & Field Recording",
};

export const STUDIO_INQUIRY_SERVICES = [
  "recording",
  "mixing",
  "mastering",
  "audio-podcast-production",
  "live-field-recording",
  "video-photography",
  "live-show-production",
  "not-sure-yet",
] as const;

export type StudioInquiryService = (typeof STUDIO_INQUIRY_SERVICES)[number];

export const STUDIO_INQUIRY_SERVICE_LABELS: Readonly<Record<StudioInquiryService, string>> = {
  recording: "Recording",
  mixing: "Mixing",
  mastering: "Mastering",
  "audio-podcast-production": "Audio & podcast production",
  "live-field-recording": "Live / field recording (audio & video)",
  "video-photography": "Video & photography",
  "live-show-production": "Live show production",
  "not-sure-yet": "Not sure yet",
};

export const STUDIO_CONTACT_METHODS = ["email", "phone", "sms"] as const;
export type StudioContactMethod = (typeof STUDIO_CONTACT_METHODS)[number];

export const STUDIO_PROJECT_TYPES = [
  "single",
  "ep",
  "album",
  "live-field",
  "podcast",
  "demo",
  "other",
] as const;
export type StudioProjectType = (typeof STUDIO_PROJECT_TYPES)[number];

export const STUDIO_PROJECT_TYPE_LABELS: Readonly<Record<StudioProjectType, string>> = {
  single: "Single",
  ep: "EP",
  album: "Album",
  "live-field": "Live / field project",
  podcast: "Podcast",
  demo: "Demo",
  other: "Other",
};

export const STUDIO_BUDGET_RANGES = [
  "under-500",
  "500-1500",
  "1500-3000",
  "3000-plus",
  "discuss-sliding-scale",
] as const;
export type StudioBudgetRange = (typeof STUDIO_BUDGET_RANGES)[number];

export const STUDIO_BUDGET_RANGE_LABELS: Readonly<Record<StudioBudgetRange, string>> = {
  "under-500": "Under $500",
  "500-1500": "$500–$1,500",
  "1500-3000": "$1,500–$3,000",
  "3000-plus": "$3,000+",
  "discuss-sliding-scale": "Not sure yet / discuss sliding scale",
};

export const STUDIO_DEMO_INTEREST_VALUES = ["yes", "maybe", "no"] as const;
export type StudioDemoInterest = (typeof STUDIO_DEMO_INTEREST_VALUES)[number];

export const STUDIO_REFERRAL_SOURCES = [
  "word-of-mouth",
  "live-show",
  "social-media",
  "streaming-bandcamp",
  "local-flyer-venue",
  "web-search",
  "other",
] as const;
export type StudioReferralSource = (typeof STUDIO_REFERRAL_SOURCES)[number];

export const STUDIO_REFERRAL_SOURCE_LABELS: Readonly<Record<StudioReferralSource, string>> = {
  "word-of-mouth": "Word of mouth",
  "live-show": "Live show",
  "social-media": "Social media",
  "streaming-bandcamp": "Streaming / Bandcamp",
  "local-flyer-venue": "Local flyer or venue",
  "web-search": "Web search",
  other: "Other",
};

export const STUDIO_INQUIRY_STATUSES = [
  "new",
  "contacted",
  "demo_scheduled",
  "booked",
  "archived",
] as const;
export type StudioInquiryStatus = (typeof STUDIO_INQUIRY_STATUSES)[number];

export const STUDIO_INQUIRY_STATUS_LABELS: Readonly<Record<StudioInquiryStatus, string>> = {
  new: "New",
  contacted: "Contacted",
  demo_scheduled: "Demo scheduled",
  booked: "Booked",
  archived: "Archived",
};
