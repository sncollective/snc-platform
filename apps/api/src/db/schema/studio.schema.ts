import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import type {
  StudioBudgetRange,
  StudioContactMethod,
  StudioDemoInterest,
  StudioInquiryService,
  StudioInquiryStatus,
  StudioProjectType,
  StudioReferralSource,
} from "@snc/shared";

import { users } from "./user.schema.js";

export const studioInquiries = pgTable(
  "studio_inquiries",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    bandOrProjectName: text("band_or_project_name"),
    email: text("email").notNull(),
    phone: text("phone"),
    preferredContactMethod: text("preferred_contact_method")
      .$type<StudioContactMethod>()
      .notNull()
      .default("email"),
    musicLinks: text("music_links"),
    background: text("background"),
    services: jsonb("services").$type<StudioInquiryService[]>().notNull(),
    projectType: text("project_type").$type<StudioProjectType>(),
    projectDetails: text("project_details"),
    availability: text("availability"),
    budgetRange: text("budget_range").$type<StudioBudgetRange>(),
    demoInterest: text("demo_interest").$type<StudioDemoInterest>(),
    referralSource: text("referral_source").$type<StudioReferralSource>(),
    newsletterOptIn: boolean("newsletter_opt_in").notNull().default(false),
    newsletterConsentTextVersion: text("newsletter_consent_text_version"),
    newsletterPolicyVersion: text("newsletter_policy_version"),
    status: text("status").$type<StudioInquiryStatus>().notNull().default("new"),
    internalNotes: text("internal_notes").notNull().default(""),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("studio_inquiries_status_created_idx").on(table.status, table.createdAt, table.id),
    index("studio_inquiries_created_idx").on(table.createdAt, table.id),
    index("studio_inquiries_lower_email_created_idx").on(
      sql`lower(${table.email})`,
      table.createdAt,
    ),
    check(
      "studio_inquiries_contact_phone_check",
      sql`preferred_contact_method = 'email' OR (phone IS NOT NULL AND length(trim(phone)) > 0)`,
    ),
    check(
      "studio_inquiries_newsletter_consent_check",
      sql`(newsletter_opt_in = false AND newsletter_consent_text_version IS NULL AND newsletter_policy_version IS NULL) OR (newsletter_opt_in = true AND newsletter_consent_text_version IS NOT NULL AND newsletter_policy_version IS NOT NULL)`,
    ),
    check(
      "studio_inquiries_services_nonempty_check",
      sql`jsonb_typeof(services) = 'array' AND jsonb_array_length(services) >= 1`,
    ),
    check(
      "studio_inquiries_status_check",
      sql`status IN ('new', 'contacted', 'demo_scheduled', 'booked', 'archived')`,
    ),
  ],
);
