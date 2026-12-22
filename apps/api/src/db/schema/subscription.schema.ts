import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

import type { FounderCadence, FounderContributionStatus } from "@snc/shared";

import { creatorProfiles } from "./creator.schema.js";
import { users } from "./user.schema.js";

// ── Subscription Plans ──

export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    type: text("type").notNull(), // "platform" | "creator"
    creatorId: text("creator_id").references(() => creatorProfiles.id, {
      onDelete: "set null",
    }),
    stripePriceId: text("stripe_price_id").notNull().unique(),
    price: integer("price").notNull(), // cents
    interval: text("interval").notNull(), // "month" | "year"
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("subscription_plans_type_active_idx").on(table.type, table.active),
    index("subscription_plans_creator_active_idx").on(
      table.creatorId,
      table.active,
    ),
  ],
);

// ── User Subscriptions ──

/**
 * One recurring subscription per row. A monthly Founder Supporter subscription points at the
 * canonical inactive `plan_founder_monthly` plan and carries the supporter's own
 * pay-what-you-want amount in `custom_price_cents`; a null value means the plan's fixed
 * `price` applies.
 */
export const userSubscriptions = pgTable(
  "user_subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: text("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "restrict" }),
    stripeSubscriptionId: text("stripe_subscription_id").notNull().unique(),
    stripeCustomerId: text("stripe_customer_id").notNull(),
    status: text("status").notNull(), // "active" | "canceled" | "past_due" | "incomplete"
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    customPriceCents: integer("custom_price_cents"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("user_subscriptions_user_status_idx").on(table.userId, table.status),
    check(
      "user_subscriptions_custom_price_cents_check",
      sql`custom_price_cents IS NULL OR custom_price_cents >= 100`,
    ),
  ],
);

// ── Payment Events (Stripe webhook dedup) ──

export const paymentEvents = pgTable("payment_events", {
  id: text("id").primaryKey(), // Stripe event ID for idempotency
  type: text("type").notNull(), // Stripe event type string
  processedAt: timestamp("processed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── Founder Supporters ──

/**
 * Permanent Founder Supporter identity: one row per supporter, written by the first settled
 * Founder payment and never removed by a cancellation. `founder_since` is the original join
 * date and is preserved across every later payment. The preference option is a free string on
 * purpose — the option list lives in `@snc/shared` and changes there need no migration — with
 * one structural rule: free text may only accompany the `other` option.
 */
export const founderSupporters = pgTable(
  "founder_supporters",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    stripeCustomerId: text("stripe_customer_id"),
    founderSince: timestamp("founder_since", { withTimezone: true })
      .notNull()
      .defaultNow(),
    preferenceOption: text("preference_option"),
    preferenceOther: text("preference_other"),
    preferenceUpdatedAt: timestamp("preference_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("founder_supporters_since_user_idx").on(table.founderSince, table.userId),
    check(
      "founder_supporters_preference_other_check",
      sql`preference_other IS NULL OR preference_option = 'other'`,
    ),
  ],
);

// ── Founder Contributions ──

/**
 * Payment ledger for every settled Founder Supporter payment: the first monthly checkout, each
 * month-2+ renewal invoice, and each one-time contribution. A row is keyed by exactly one
 * Stripe source — the checkout session that started it, or the invoice that renewed it — and
 * survives account deletion with its user reference nulled, so the financial record is kept.
 */
export const founderContributions = pgTable(
  "founder_contributions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").unique(),
    stripeInvoiceId: text("stripe_invoice_id").unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    cadence: text("cadence").$type<FounderCadence>().notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("usd"),
    status: text("status").$type<FounderContributionStatus>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("founder_contributions_user_created_idx").on(table.userId, table.createdAt),
    index("founder_contributions_stripe_sub_idx").on(table.stripeSubscriptionId),
    check("founder_contributions_cadence_check", sql`cadence IN ('monthly', 'one_time')`),
    check("founder_contributions_amount_cents_check", sql`amount_cents >= 100`),
    check(
      "founder_contributions_status_check",
      sql`status IN ('completed', 'active', 'past_due', 'canceled')`,
    ),
    check(
      "founder_contributions_stripe_source_check",
      sql`stripe_checkout_session_id IS NOT NULL OR stripe_invoice_id IS NOT NULL`,
    ),
  ],
);

// ── Row Types ──

export type FounderSupporterRow = typeof founderSupporters.$inferSelect;
export type FounderContributionRow = typeof founderContributions.$inferSelect;
