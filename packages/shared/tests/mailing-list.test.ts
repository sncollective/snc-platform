import { describe, expect, it } from "vitest";

import {
  AdminDeleteMailingListResponseSchema,
  AdminUnsubscribeMailingListResponseSchema,
  ConfirmMailingListResponseSchema,
  ConfirmMailingListSchema,
  MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS,
  MAILING_LIST_CONSENT_EVENT_TYPES,
  MAILING_LIST_CONSENT_SOURCES,
  MAILING_LIST_STATUSES,
  MailingListConsentEventTypeSchema,
  MailingListConsentSourceSchema,
  MailingListStatusSchema,
  ListMailingListQuerySchema,
  ListMailingListResponseSchema,
  SubscribeMailingListResponseSchema,
  SubscribeMailingListSchema,
  CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
  PRIVACY_POLICY_VERSION,
} from "../src/index.js";

// ── Fixtures ──

const VALID_SUBSCRIPTION = {
  name: "Jane Listener",
  email: "jane@example.com",
  consent: true,
  policyVersion: PRIVACY_POLICY_VERSION,
  consentTextVersion: CURRENT_MAILING_LIST_CONSENT_TEXT_VERSION,
} as const;

// ── Tests ──

describe("mailing-list registries", () => {
  it("names the three subscriber states and four consent transitions", () => {
    expect(MAILING_LIST_STATUSES).toStrictEqual(["pending", "active", "unsubscribed"]);
    expect(MAILING_LIST_CONSENT_EVENT_TYPES).toStrictEqual([
      "requested",
      "confirmed",
      "unsubscribed",
      "admin_unsubscribed",
    ]);
    expect(MAILING_LIST_CONSENT_SOURCES).toStrictEqual([
      "web_subscribe",
      "email_confirm",
      "one_click_unsubscribe",
      "web_unsubscribe",
      "admin",
    ]);
  });

  it("gives each registry a schema that admits its entries and nothing else", () => {
    for (const status of MAILING_LIST_STATUSES) {
      expect(MailingListStatusSchema.safeParse(status).success).toBe(true);
    }
    for (const eventType of MAILING_LIST_CONSENT_EVENT_TYPES) {
      expect(MailingListConsentEventTypeSchema.safeParse(eventType).success).toBe(true);
    }
    for (const source of MAILING_LIST_CONSENT_SOURCES) {
      expect(MailingListConsentSourceSchema.safeParse(source).success).toBe(true);
    }
    expect(MailingListStatusSchema.safeParse("subscribed").success).toBe(false);
    expect(MailingListConsentEventTypeSchema.safeParse("unsubscribed").success).toBe(true);
    expect(MailingListConsentEventTypeSchema.safeParse("deleted").success).toBe(false);
    expect(MailingListConsentSourceSchema.safeParse("import").success).toBe(false);
  });

  it("expires a confirmation link after 48 hours", () => {
    expect(MAILING_LIST_CONFIRM_TOKEN_TTL_HOURS).toBe(48);
  });
});

describe("SubscribeMailingListSchema", () => {
  it("accepts a complete submission and trims the name and email", () => {
    const parsed = SubscribeMailingListSchema.parse({
      ...VALID_SUBSCRIPTION,
      name: "  Jane Listener  ",
      email: "  jane@example.com ",
    });

    expect(parsed).toStrictEqual(VALID_SUBSCRIPTION);
  });

  it.each([
    ["consent is false", { consent: false }],
    ["consent is the string true", { consent: "true" }],
    ["consent is omitted", { consent: undefined }],
  ])("refuses a submission where %s: consent must be the literal true", (_name, patch) => {
    expect(SubscribeMailingListSchema.safeParse({ ...VALID_SUBSCRIPTION, ...patch }).success).toBe(
      false,
    );
  });

  it.each([
    ["a stale policy version", { policyVersion: "2026-12-20" }],
    ["a future policy version", { policyVersion: "2027-01-01" }],
    ["a policy version that is omitted", { policyVersion: undefined }],
    ["another surface's consent text version", { consentTextVersion: "join-email-contact-v1" }],
  ])("refuses %s: the recorded copy must be the copy this form shows", (_name, patch) => {
    expect(SubscribeMailingListSchema.safeParse({ ...VALID_SUBSCRIPTION, ...patch }).success).toBe(
      false,
    );
  });

  it.each([
    ["an empty name", { name: "" }],
    ["a whitespace-only name", { name: "   " }],
    ["a name over 200 characters", { name: "x".repeat(201) }],
    ["an email without an @", { email: "jane.example.com" }],
    ["an email over 254 characters", { email: `${"x".repeat(250)}@example.com` }],
    ["an empty email", { email: "" }],
  ])("refuses %s", (_name, patch) => {
    expect(SubscribeMailingListSchema.safeParse({ ...VALID_SUBSCRIPTION, ...patch }).success).toBe(
      false,
    );
  });
});

describe("ConfirmMailingListSchema", () => {
  it("accepts a non-empty token of at most 2048 characters", () => {
    expect(ConfirmMailingListSchema.parse({ token: "a".repeat(2048) })).toEqual({
      token: "a".repeat(2048),
    });
  });

  it.each([
    ["an empty token", { token: "" }],
    ["a missing token", {}],
    ["a token over 2048 characters", { token: "a".repeat(2049) }],
    ["a numeric token", { token: 123 }],
  ])("refuses %s", (_name, body) => {
    expect(ConfirmMailingListSchema.safeParse(body).success).toBe(false);
  });
});

describe("mailing-list response schemas", () => {
  it("admit only the literal success values, so a handler cannot leak a subscriber through them", () => {
    expect(SubscribeMailingListResponseSchema.safeParse({ submitted: true }).success).toBe(true);
    expect(SubscribeMailingListResponseSchema.safeParse({ submitted: true, email: "x@y.z" }).success).toBe(true);
    expect(SubscribeMailingListResponseSchema.parse({ submitted: true, email: "x@y.z" })).toStrictEqual({
      submitted: true,
    });
    expect(SubscribeMailingListResponseSchema.safeParse({ submitted: false }).success).toBe(false);
    expect(ConfirmMailingListResponseSchema.safeParse({ confirmed: true }).success).toBe(true);
    expect(ConfirmMailingListResponseSchema.safeParse({ confirmed: "yes" }).success).toBe(false);
    expect(AdminUnsubscribeMailingListResponseSchema.safeParse({ unsubscribed: true }).success).toBe(true);
    expect(AdminDeleteMailingListResponseSchema.safeParse({ deleted: true }).success).toBe(true);
    expect(AdminDeleteMailingListResponseSchema.safeParse({ deleted: false }).success).toBe(false);
  });

  it("shapes a list page: items, a nullable cursor, and the four counts", () => {
    const page = {
      items: [
        {
          id: "sub-1",
          email: "jane@example.com",
          name: "Jane Listener",
          status: "active",
          confirmedAt: "2026-12-21T00:00:00.000Z",
          unsubscribedAt: null,
          lastConfirmationSentAt: "2026-12-20T00:00:00.000Z",
          createdAt: "2026-12-20T00:00:00.000Z",
          updatedAt: "2026-12-21T00:00:00.000Z",
        },
      ],
      nextCursor: null,
      counts: { active: 1, pending: 0, unsubscribed: 0, total: 1 },
    };

    expect(ListMailingListResponseSchema.safeParse(page).success).toBe(true);
    expect(
      ListMailingListResponseSchema.safeParse({ ...page, counts: { active: 1 } }).success,
    ).toBe(false);
    expect(
      ListMailingListResponseSchema.safeParse({ ...page, items: [{ id: "sub-1" }] }).success,
    ).toBe(false);
  });
});

describe("ListMailingListQuerySchema", () => {
  it("defaults to active subscribers, 50 per page", () => {
    expect(ListMailingListQuerySchema.parse({})).toStrictEqual({
      status: "active",
      limit: 50,
    });
  });

  it("coerces a string limit and accepts every status plus all", () => {
    expect(ListMailingListQuerySchema.parse({ status: "all", limit: "10", cursor: "abc" })).toEqual({
      status: "all",
      limit: 10,
      cursor: "abc",
    });
    for (const status of ["active", "pending", "unsubscribed", "all"]) {
      expect(ListMailingListQuerySchema.safeParse({ status }).success).toBe(true);
    }
  });

  it.each([
    ["an unknown status", { status: "deleted" }],
    ["a limit of zero", { limit: "0" }],
    ["a limit over 100", { limit: "101" }],
    ["a fractional limit", { limit: "1.5" }],
    ["a non-numeric limit", { limit: "many" }],
  ])("refuses %s", (_name, patch) => {
    expect(ListMailingListQuerySchema.safeParse(patch).success).toBe(false);
  });
});
