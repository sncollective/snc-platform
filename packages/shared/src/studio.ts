import { z } from "zod";

import { CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION } from "./consent.js";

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

const optionalText = (max: number) => z.string().max(max).optional();

export const CreateStudioInquirySchema = z.object({
  name: z.string().trim().min(1).max(100),
  bandOrProjectName: optionalText(120),
  email: z.string().trim().email().max(254),
  phone: optionalText(40),
  preferredContactMethod: z.enum(STUDIO_CONTACT_METHODS).default("email"),
  musicLinks: optionalText(2000),
  background: optionalText(2000),
  services: z.array(z.enum(STUDIO_INQUIRY_SERVICES)).min(1).transform((services) => [
    ...new Set(services),
  ]),
  projectType: z.enum(STUDIO_PROJECT_TYPES).optional(),
  projectDetails: optionalText(3000),
  availability: optionalText(500),
  budgetRange: z.enum(STUDIO_BUDGET_RANGES).optional(),
  demoInterest: z.enum(STUDIO_DEMO_INTEREST_VALUES).optional(),
  referralSource: z.enum(STUDIO_REFERRAL_SOURCES).optional(),
  newsletterOptIn: z.boolean().default(false),
  newsletterConsentTextVersion: z.string().optional(),
  /** Honeypot: real visitors leave this empty; its name avoids browser autofill heuristics. */
  contactRef: optionalText(200),
}).superRefine((inquiry, ctx) => {
  if (
    (inquiry.preferredContactMethod === "phone" || inquiry.preferredContactMethod === "sms")
    && (inquiry.phone?.trim().length ?? 0) < 7
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["phone"],
      message: "A phone number with at least 7 characters is required for phone or SMS contact",
    });
  }

  if (inquiry.newsletterOptIn) {
    if (inquiry.newsletterConsentTextVersion !== CURRENT_STUDIO_NEWSLETTER_CONSENT_TEXT_VERSION) {
      ctx.addIssue({
        code: "custom",
        path: ["newsletterConsentTextVersion"],
        message: "The current newsletter consent text version is required",
      });
    }
  } else if (inquiry.newsletterConsentTextVersion !== undefined) {
    ctx.addIssue({
      code: "custom",
      path: ["newsletterConsentTextVersion"],
      message: "Consent text version is only accepted with newsletter opt-in",
    });
  }
});

export type CreateStudioInquiry = z.infer<typeof CreateStudioInquirySchema>;

export const StudioConfigResponseSchema = z.object({
  freeDemoEnabled: z.boolean(),
});
export type StudioConfigResponse = z.infer<typeof StudioConfigResponseSchema>;

export const CreateStudioInquiryResponseSchema = z.object({
  success: z.literal(true),
});

export const StudioInquiryRecordSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  bandOrProjectName: z.string().nullable(),
  email: z.string().email(),
  phone: z.string().nullable(),
  preferredContactMethod: z.enum(STUDIO_CONTACT_METHODS),
  musicLinks: z.string().nullable(),
  background: z.string().nullable(),
  services: z.array(z.enum(STUDIO_INQUIRY_SERVICES)).min(1),
  projectType: z.enum(STUDIO_PROJECT_TYPES).nullable(),
  projectDetails: z.string().nullable(),
  availability: z.string().nullable(),
  budgetRange: z.enum(STUDIO_BUDGET_RANGES).nullable(),
  demoInterest: z.enum(STUDIO_DEMO_INTEREST_VALUES).nullable(),
  referralSource: z.enum(STUDIO_REFERRAL_SOURCES).nullable(),
  newsletterOptIn: z.boolean(),
  newsletterConsentTextVersion: z.string().nullable(),
  newsletterPolicyVersion: z.string().nullable(),
  status: z.enum(STUDIO_INQUIRY_STATUSES),
  internalNotes: z.string(),
  notifiedAt: z.iso.datetime().nullable(),
  updatedBy: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type StudioInquiryRecord = z.infer<typeof StudioInquiryRecordSchema>;

export const StudioInquiryResponseEnvelopeSchema = z.object({
  inquiry: StudioInquiryRecordSchema,
});

export const ListStudioInquiriesQuerySchema = z.object({
  status: z.enum(STUDIO_INQUIRY_STATUSES).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().optional(),
});
export type ListStudioInquiriesQuery = z.infer<typeof ListStudioInquiriesQuerySchema>;

export const ListStudioInquiriesResponseSchema = z.object({
  items: z.array(StudioInquiryRecordSchema),
  nextCursor: z.string().nullable(),
});
export type ListStudioInquiriesResponse = z.infer<typeof ListStudioInquiriesResponseSchema>;

export const UpdateStudioInquirySchema = z.object({
  status: z.enum(STUDIO_INQUIRY_STATUSES).optional(),
  internalNotes: z.string().max(5000).optional(),
}).refine((patch) => patch.status !== undefined || patch.internalNotes !== undefined, {
  message: "At least one triage field is required",
});
export type UpdateStudioInquiry = z.infer<typeof UpdateStudioInquirySchema>;

export type MusicLinkSegment =
  | { readonly type: "url"; readonly value: string; readonly href: string }
  | { readonly type: "text"; readonly value: string };

/**
 * Split free-form music/project links into render-safe tokens. Only absolute HTTP(S)
 * URLs become links; whitespace and every other token remain plain text.
 */
export function parseMusicLinks(raw: string): readonly MusicLinkSegment[] {
  return raw.split(/(\s+)/u).filter((token) => token.length > 0).map((token) => {
    if (!/\s/u.test(token)) {
      try {
        const url = new URL(token);
        if (url.protocol === "http:" || url.protocol === "https:") {
          return { type: "url", value: token, href: url.toString() };
        }
      } catch {
        // Plain text is the safe fallback for malformed or non-URL input.
      }
    }
    return { type: "text", value: token };
  });
}
